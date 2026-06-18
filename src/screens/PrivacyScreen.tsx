import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import type { PrivacyBalanceResult, PrivacyStateResult } from "../api/jsonRpcClient";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { deriveWalletAccount } from "../domain/wallet";
import type { AutoTransferParams } from "../hooks/usePosWallet";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { copyText } from "../utils/clipboard";
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import { toPrivacyReceiveAddress, toTransparentAddress } from "../utils/addressProtocol";

type PrivacyScreenProps = {
  readonly accountAddress: string;
  readonly busyScope: string;
  readonly privacyState: PrivacyStateResult | null;
  readonly privacyBalance: PrivacyBalanceResult | null;
  readonly routeInspectionMessage: string;
  readonly onRefreshState: (stateAddress: string, silent?: boolean) => Promise<void>;
  readonly onInspectRoute: (params: AutoTransferParams) => Promise<void>;
  readonly onAutoTransfer: (params: AutoTransferParams) => Promise<void>;
  readonly onOpenAudit: () => void;
  readonly onAuthorizeAudit: (
    stateAddress: string,
    commitment: string,
    auditor: string,
    auditSecret: string,
    scope: string,
    expiresAtSlot: string
  ) => Promise<void>;
};

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function PrivacyScreen(props: PrivacyScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(() => {
    return props.accountAddress ? `privacy-state-${props.accountAddress}` : "privacy-state";
  }, [props.accountAddress]);
  const [stateSeed, setStateSeed] = useState("");
  const [stateAddress, setStateAddress] = useState("");
  const [lamports, setLamports] = useState("1");
  const [destinationAddress, setDestinationAddress] = useState("");
  const [sourceCommitment, setSourceCommitment] = useState("");
  const [nullifier, setNullifier] = useState("");
  const [auditor, setAuditor] = useState("");
  const [auditSecret, setAuditSecret] = useState("");
  const [expiresAtSlot, setExpiresAtSlot] = useState("0");
  const [scope, setScope] = useState("3");
  const isRefreshingState = props.busyScope === "privacy_refresh";
  const isInspectingRoute = props.busyScope === "route_inspect";
  const isSendingTransfer = props.busyScope === "privacy_transfer";
  const isAuthorizingAudit = props.busyScope === "audit";
  const hasNetworkAction = props.busyScope.length > 0;

  const derivedStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(stateSeed).address;
    } catch {
      return "";
    }
  }, [stateSeed]);

  const activeStateAddress = stateAddress.trim() || derivedStateAddress;
  const displaySpendAuthority = useMemo(() => {
    if (!props.accountAddress) {
      return "--";
    }
    try {
      return toTransparentAddress(props.accountAddress);
    } catch {
      return props.accountAddress;
    }
  }, [props.accountAddress]);
  const visibleNotes = useMemo(() => {
    if (!props.privacyState || !props.accountAddress) {
      return [];
    }
    return props.privacyState.notes.filter((note) => note.spend_authority === props.accountAddress);
  }, [props.accountAddress, props.privacyState]);
  const receiveAddress = useMemo(() => {
    if (!activeStateAddress || !props.accountAddress) {
      return "";
    }
    try {
      return toPrivacyReceiveAddress(activeStateAddress, props.accountAddress);
    } catch {
      return "";
    }
  }, [activeStateAddress, props.accountAddress]);

  useEffect(() => {
    if (stateSeed.trim() !== "" && stateSeed !== "alice-privacy") {
      return;
    }
    setStateSeed(defaultStateSeed);
  }, [defaultStateSeed, stateSeed]);

  useEffect(() => {
    if (!activeStateAddress) {
      return;
    }

    void props.onRefreshState(activeStateAddress, true);
    const timer = setInterval(() => {
      void props.onRefreshState(activeStateAddress, true);
    }, AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [activeStateAddress, props.onRefreshState]);

  function buildAutoTransferParams(): AutoTransferParams {
    return {
      privacyStateSeed: stateSeed,
      privacyStateAddress: activeStateAddress,
      sourceCommitment,
      destinationAddress,
      lamports,
      nullifier,
      auditor,
      auditSecret,
      expiresAtSlot
    };
  }

  async function handleCopyValue(value: string, successMessage: string): Promise<void> {
    try {
      await copyText(value, successMessage);
    } catch (error) {
      Alert.alert("复制失败", error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroHeader}>
          <View style={styles.heroIconWrap}>
            <MaterialCommunityIcons color={appTheme.colors.textOnDark} name="shield-lock-outline" size={24} />
          </View>
          <View style={styles.heroTextGroup}>
            <Text style={styles.heroTitle}>隐私账户</Text>
            <Text style={styles.heroSubtitle}>基于 note 聚合的可花费隐私余额与审计授权。</Text>
          </View>
        </View>

        <Text style={styles.balanceTitle}>可用隐私余额</Text>
        <Text style={styles.balanceValue}>{formatGroupedInteger(props.privacyBalance?.available_lamports)}</Text>
        <Text style={styles.balanceUnit}>lamports</Text>

        <View style={styles.metricRow}>
          <MetricItem label="托管余额" value={formatGroupedInteger(props.privacyBalance?.escrow_lamports)} />
          <MetricItem label="可花费 note" value={formatGroupedInteger(props.privacyBalance?.spendable_note_count)} />
          <MetricItem label="已花费 note" value={formatGroupedInteger(props.privacyBalance?.spent_note_count)} />
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>收款地址</Text>
        <FormField label="隐私状态 seed" onChangeText={setStateSeed} placeholder={defaultStateSeed} value={stateSeed} />
        <FormField label="隐私状态地址" onChangeText={setStateAddress} placeholder={derivedStateAddress || "输入状态地址"} value={stateAddress} />
        <Text style={styles.helperText}>当前状态地址：{activeStateAddress || "未生成"}</Text>
        <Text style={styles.helperText}>当前 Spend Authority：{displaySpendAuthority}</Text>
        <Text style={styles.helperText}>完整隐私收款地址：{receiveAddress ? formatShortValue(receiveAddress, 18, 14) : "未生成"}</Text>
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <PrimaryButton
              disabled={!activeStateAddress || (hasNetworkAction && !isRefreshingState)}
              loading={isRefreshingState}
              onPress={() => void props.onRefreshState(activeStateAddress)}
              title="刷新状态"
            />
          </View>
          <View style={styles.buttonCell}>
            <PrimaryButton disabled={!receiveAddress} onPress={() => void handleCopyValue(receiveAddress, "隐私收款地址已复制到剪贴板")} title="复制收款地址" tone="outline" />
          </View>
        </View>
        <PrimaryButton disabled={!activeStateAddress} onPress={() => void handleCopyValue(activeStateAddress, "隐私状态账户已复制到剪贴板")} title="复制状态账户" tone="neutral" />
      </View>

      <View style={styles.noticeCard}>
        <Text style={styles.noticeText}>隐私收款地址包含状态账户和 Spend Authority；单独状态账户只用于查询和高级排障。</Text>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>四路由发送</Text>
        <Text style={styles.helperText}>来源 commitment 可留空，钱包会自动选择单个足额 note 并由链端生成找零。目标地址由前缀自动判断透明或隐私。</Text>
        <FormField label="收款地址" onChangeText={setDestinationAddress} placeholder="t 透明地址或完整 z 隐私收款地址" value={destinationAddress} />
        <FormField keyboardType="number-pad" label="发送数量" onChangeText={setLamports} placeholder="lamports" value={lamports} />
        <FormField label="来源 commitment" onChangeText={setSourceCommitment} placeholder="可空；自动选择单个足额 note" value={sourceCommitment} />
        <FormField label="nullifier" onChangeText={setNullifier} placeholder="可空；隐私花费时自动生成" value={nullifier} />
        {props.routeInspectionMessage ? (
          <View style={styles.routeCard}>
            <Text style={styles.routeText}>{props.routeInspectionMessage}</Text>
          </View>
        ) : null}
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <PrimaryButton
              disabled={hasNetworkAction && !isInspectingRoute}
              loading={isInspectingRoute}
              onPress={() => void props.onInspectRoute(buildAutoTransferParams())}
              title="识别地址"
              tone="outline"
            />
          </View>
          <View style={styles.buttonCell}>
            <PrimaryButton
              disabled={hasNetworkAction && !isSendingTransfer}
              loading={isSendingTransfer}
              onPress={() => void props.onAutoTransfer(buildAutoTransferParams())}
              title="自动发送"
            />
          </View>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>审计授权</Text>
        <FormField label="审计方地址" onChangeText={setAuditor} placeholder="填写后生成授权审计密文" value={auditor} />
        <FormField label="审计密钥" onChangeText={setAuditSecret} placeholder="审计方线下共享密钥" value={auditSecret} />
        <FormField keyboardType="number-pad" label="过期 slot" onChangeText={setExpiresAtSlot} placeholder="0 表示不过期" value={expiresAtSlot} />
        <FormField label="授权 commitment" onChangeText={setSourceCommitment} placeholder="未花费 note commitment" value={sourceCommitment} />
        <FormField keyboardType="number-pad" label="范围" onChangeText={setScope} placeholder="1 owner / 2 business / 3 regulatory" value={scope} />
        <PrimaryButton
          loading={isAuthorizingAudit}
          disabled={hasNetworkAction && !isAuthorizingAudit}
          onPress={() => void props.onAuthorizeAudit(activeStateAddress, sourceCommitment, auditor, auditSecret, scope, expiresAtSlot)}
          title="追加审计授权"
          tone="neutral"
        />
        <PrimaryButton onPress={props.onOpenAudit} title="打开审计工作台" tone="outline" />
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>当前持有 Notes</Text>
        {visibleNotes.length ? visibleNotes.map((note) => (
          <Pressable key={note.commitment} onPress={() => !note.spent && setSourceCommitment(note.commitment)} style={({ pressed }) => [styles.noteCard, pressed && !note.spent && styles.noteCardPressed]}>
            <View style={styles.noteHeader}>
              <View style={styles.noteIconWrap}>
                <Feather color={note.spent ? appTheme.colors.textMuted : appTheme.colors.greenText} name={note.spent ? "archive" : "check-circle"} size={18} />
              </View>
              <View style={styles.noteTextGroup}>
                <Text style={styles.noteTitle}>{formatGroupedInteger(note.amount)} lamports</Text>
                <Text style={styles.noteSubtitle}>{formatShortValue(note.commitment, 12, 10)}</Text>
              </View>
            </View>
            <View style={styles.noteMetaRow}>
              <MetaPill label={note.spent ? "已花费" : "可花费"} tone={note.spent ? "muted" : "success"} />
              <MetaPill label={`审计 ${note.audit_records.length}`} tone="info" />
            </View>
          </Pressable>
        )) : <Text style={styles.helperText}>当前持有者暂无可见 note</Text>}
      </View>
    </ScrollView>
  );
}

function MetricItem(props: { readonly label: string; readonly value: string }): React.JSX.Element {
  return (
    <View style={styles.metricItem}>
      <Text style={styles.metricLabel}>{props.label}</Text>
      <Text style={styles.metricValue}>{props.value}</Text>
    </View>
  );
}

function MetaPill(props: {
  readonly label: string;
  readonly tone: "success" | "info" | "muted";
}): React.JSX.Element {
  const pillStyle = props.tone === "success"
    ? styles.metaPillSuccess
    : props.tone === "info"
      ? styles.metaPillInfo
      : styles.metaPillMuted;
  const textStyle = props.tone === "success"
    ? styles.metaPillSuccessText
    : props.tone === "info"
      ? styles.metaPillInfoText
      : styles.metaPillMutedText;
  return (
    <View style={[styles.metaPill, pillStyle]}>
      <Text style={[styles.metaPillText, textStyle]}>{props.label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: appTheme.spacing.section,
    padding: appTheme.spacing.page,
    paddingBottom: 44
  },
  heroCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 16,
    padding: 18
  },
  heroHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 14
  },
  heroIconWrap: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderWidth: 1,
    borderRadius: appTheme.radius.tile,
    height: 58,
    justifyContent: "center",
    width: 58
  },
  heroTextGroup: {
    flex: 1,
    gap: 4
  },
  heroTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 24,
    fontWeight: "800"
  },
  heroSubtitle: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 14,
    lineHeight: 20
  },
  balanceTitle: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 15,
    fontWeight: "600"
  },
  balanceValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 38,
    fontWeight: "800"
  },
  balanceUnit: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 13
  },
  metricRow: {
    flexDirection: "row",
    gap: 10
  },
  metricItem: {
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flex: 1,
    gap: 6,
    padding: 14
  },
  metricLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12
  },
  metricValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 16,
    fontWeight: "700"
  },
  sectionCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  sectionTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "800"
  },
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
  },
  buttonRow: {
    flexDirection: "row",
    gap: 10
  },
  buttonCell: {
    flex: 1
  },
  noticeCard: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    padding: 16
  },
  noticeText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
  },
  routeCard: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#d8e4ff",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    padding: 14
  },
  routeText: {
    color: appTheme.colors.blueText,
    fontSize: 13,
    lineHeight: 19
  },
  noteCard: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 10,
    padding: 14
  },
  noteCardPressed: {
    opacity: 0.82
  },
  noteHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  noteIconWrap: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.pill,
    height: 40,
    justifyContent: "center",
    width: 40
  },
  noteTextGroup: {
    flex: 1,
    gap: 4
  },
  noteTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700"
  },
  noteSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
  },
  noteMetaRow: {
    flexDirection: "row",
    gap: 8
  },
  metaPill: {
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  metaPillText: {
    fontSize: 12,
    fontWeight: "700"
  },
  metaPillSuccess: {
    backgroundColor: appTheme.colors.greenSoft
  },
  metaPillSuccessText: {
    color: appTheme.colors.greenText
  },
  metaPillInfo: {
    backgroundColor: appTheme.colors.blueSoft
  },
  metaPillInfoText: {
    color: appTheme.colors.blueText
  },
  metaPillMuted: {
    backgroundColor: appTheme.colors.surface
  },
  metaPillMutedText: {
    color: appTheme.colors.textSecondary
  }
});
