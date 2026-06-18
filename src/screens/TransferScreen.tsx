import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import type { PrivacyBalanceResult, PrivacyNote, PrivacyStateResult } from "../api/jsonRpcClient";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { deriveWalletAccount } from "../domain/wallet";
import type { AutoTransferParams } from "../hooks/usePosWallet";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { parseProtocolAddress } from "../utils/addressProtocol";
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import { privacyNoteAmountToBigInt, selectSpendablePrivacyNoteForAmount, sumSpendablePrivacyNoteLamports } from "../utils/privacyNote";
import { parseLamports } from "../utils/validation";

type TransferScreenProps = {
  readonly initialDestination?: string;
  readonly accountAddress: string;
  readonly busyScope: string;
  readonly privacyBalance: PrivacyBalanceResult | null;
  readonly privacyState: PrivacyStateResult | null;
  readonly routeInspectionMessage: string;
  readonly onInspectRoute: (params: AutoTransferParams) => Promise<void>;
  readonly onRefreshPrivacyState: (stateAddress: string, silent?: boolean) => Promise<void>;
  readonly onSubmit: (params: AutoTransferParams) => Promise<void>;
};

type SendSource = "transparent" | "privacy";

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function TransferScreen({
  initialDestination = "",
  accountAddress,
  busyScope,
  privacyBalance,
  privacyState,
  routeInspectionMessage,
  onInspectRoute,
  onRefreshPrivacyState,
  onSubmit
}: TransferScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(() => defaultPrivacyStateSeed(accountAddress), [accountAddress]);
  const [source, setSource] = useState<SendSource>("transparent");
  const [stateSeed, setStateSeed] = useState("");
  const [stateAddress, setStateAddress] = useState("");
  const [destination, setDestination] = useState(initialDestination);
  const [lamports, setLamports] = useState("1");
  const [sourceCommitment, setSourceCommitment] = useState("");
  const [nullifier, setNullifier] = useState("");
  const isInspectingRoute = busyScope === "route_inspect";
  const isSendingTransfer = busyScope === "privacy_transfer";
  const isRefreshingState = busyScope === "privacy_refresh";
  const hasNetworkAction = busyScope.length > 0;
  const derivedStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(stateSeed).address;
    } catch {
      return "";
    }
  }, [stateSeed]);
  const activeStateAddress = stateAddress.trim() || derivedStateAddress;
  const visibleNotes = useMemo(() => {
    if (!privacyState || !accountAddress) {
      return [];
    }
    return privacyState.notes.filter((note) => note.spend_authority === accountAddress && !note.spent);
  }, [accountAddress, privacyState]);
  const autoSelectedCommitment = useMemo(() => {
    if (source !== "privacy") {
      return "";
    }

    const lamportsValue = parseOptionalLamports(lamports);
    const manualCommitment = sourceCommitment.trim();
    const manualNote = visibleNotes.find((note) => note.commitment === manualCommitment) || null;
    if (manualNote && (!lamportsValue || privacyNoteAmountToBigInt(manualNote.amount) >= lamportsValue)) {
      return manualNote.commitment;
    }

    if (!lamportsValue) {
      return manualNote?.commitment || visibleNotes[0]?.commitment || "";
    }
    return selectSpendablePrivacyNoteForAmount(
      privacyState,
      activeStateAddress,
      accountAddress,
      lamportsValue
    )?.commitment || manualNote?.commitment || visibleNotes[0]?.commitment || "";
  }, [accountAddress, activeStateAddress, lamports, privacyState, source, sourceCommitment, visibleNotes]);
  const selectedPrivacyNote = useMemo(() => (
    visibleNotes.find((note) => note.commitment === autoSelectedCommitment) || null
  ), [autoSelectedCommitment, visibleNotes]);
  const selectedPrivacyNoteAmount = useMemo(() => {
    if (!selectedPrivacyNote) {
      return "";
    }
    try {
      return privacyNoteAmountToBigInt(selectedPrivacyNote.amount).toString();
    } catch {
      return "";
    }
  }, [selectedPrivacyNote]);

  useEffect(() => {
    if (!initialDestination.trim()) {
      return;
    }
    setDestination(initialDestination);
  }, [initialDestination]);

  useEffect(() => {
    if (stateSeed.trim().length > 0) {
      return;
    }
    setStateSeed(defaultStateSeed);
  }, [defaultStateSeed, stateSeed]);

  useEffect(() => {
    if (!activeStateAddress) {
      return;
    }
    void onRefreshPrivacyState(activeStateAddress, true);
    const timer = setInterval(() => {
      void onRefreshPrivacyState(activeStateAddress, true);
    }, AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [activeStateAddress, onRefreshPrivacyState]);

  function buildTransferParams(): AutoTransferParams {
    return {
      privacyStateSeed: stateSeed,
      privacyStateAddress: activeStateAddress,
      sourceCommitment: autoSelectedCommitment,
      destinationAddress: destination,
      lamports,
      nullifier: source === "privacy" ? nullifier : "",
      auditor: "",
      auditSecret: "",
      expiresAtSlot: "0"
    };
  }

  function inspectRoute(): void {
    const validationMessage = validateScreenInputs();
    if (validationMessage) {
      Alert.alert("无法识别路线", validationMessage);
      return;
    }
    void onInspectRoute(buildTransferParams());
  }

  function confirmTransfer(): void {
    const validationMessage = validateScreenInputs();
    if (validationMessage) {
      Alert.alert("无法发送", validationMessage);
      return;
    }
    Alert.alert("确认发送", `${sourceLabel(source)} 发送 ${lamports.trim()} lamports 到 ${destination.trim()}`, [
      { text: "取消", style: "cancel" },
      { text: "确认", onPress: () => void onSubmit(buildTransferParams()) }
    ]);
  }

  function validateScreenInputs(): string {
    if (source === "privacy" && autoSelectedCommitment.length === 0) {
      return "当前没有可花费 note。请先刷新隐私状态，或先从透明余额转入隐私。";
    }
    if (source === "privacy" && selectedPrivacyNoteAmount.length === 0) {
      return "所选隐私 note 金额无效，请刷新隐私状态后重试。";
    }
    if (source === "privacy") {
      const lamportsValue = parseOptionalLamports(lamports);
      if (lamportsValue && selectedPrivacyNoteAmount && BigInt(selectedPrivacyNoteAmount) < lamportsValue) {
        const totalLamports = sumSpendablePrivacyNoteLamports(privacyState, activeStateAddress, accountAddress);
        if (totalLamports >= lamportsValue) {
          return "当前隐私协议暂不支持一笔交易输入多个 note；请拆分发送或先整理成单个足额 note。";
        }
        return `隐私余额不足：当前可用 ${totalLamports.toString()} lamports，发送需要 ${lamportsValue.toString()} lamports。`;
      }
    }
    return "";
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroIcon}>
          <Feather color={appTheme.colors.textOnDark} name="send" size={22} />
        </View>
        <View style={styles.heroTextGroup}>
          <Text style={styles.heroTitle}>发送资产</Text>
          <Text style={styles.heroSubtitle}>选择透明余额或隐私 note 作为资金来源，目标地址由前缀自动识别。</Text>
        </View>
      </View>

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>资金来源</Text>
        <View style={styles.sourceRow}>
          <SourceOption
            active={source === "transparent"}
            description="扣减公开余额"
            icon="sun"
            label="透明余额"
            onPress={() => setSource("transparent")}
          />
          <SourceOption
            active={source === "privacy"}
            description="自动选币找零"
            icon="shield-lock-outline"
            label="隐私 note"
            onPress={() => setSource("privacy")}
          />
        </View>
      </View>

      {source === "privacy" ? (
        <View style={styles.formCard}>
          <Text style={styles.sectionTitle}>隐私来源</Text>
          <FormField label="隐私状态 seed" onChangeText={setStateSeed} placeholder={defaultStateSeed} value={stateSeed} />
          <FormField label="隐私状态地址" onChangeText={setStateAddress} placeholder={derivedStateAddress || "输入状态地址"} value={stateAddress} />
          <View style={styles.privacySummaryRow}>
            <Metric label="可用余额" value={formatGroupedInteger(privacyBalance?.available_lamports)} />
            <Metric label="可花费 note" value={formatGroupedInteger(privacyBalance?.spendable_note_count)} />
          </View>
          <PrimaryButton
            disabled={!activeStateAddress || (hasNetworkAction && !isRefreshingState)}
            loading={isRefreshingState}
            onPress={() => void onRefreshPrivacyState(activeStateAddress)}
            title="刷新隐私状态"
            tone="outline"
          />
          {visibleNotes.length ? (
            <View style={styles.noteList}>
              {visibleNotes.map((note) => (
                <NoteOption
                  active={note.commitment === autoSelectedCommitment}
                  key={note.commitment}
                  note={note}
                  onPress={() => setSourceCommitment(note.commitment)}
                />
              ))}
            </View>
          ) : (
            <Text style={styles.helperText}>当前没有可花费 note。先从透明余额转入隐私，或刷新隐私状态。</Text>
          )}
          <FormField label="nullifier" onChangeText={setNullifier} placeholder="可空；发送时自动生成" value={nullifier} />
        </View>
      ) : null}

      <View style={styles.formCard}>
        <Text style={styles.sectionTitle}>收款信息</Text>
        <Text style={styles.helperText}>{routeHint(source, destination)}</Text>
        <FormField label="收款地址" onChangeText={setDestination} placeholder="t 透明地址或完整 z 隐私收款地址" value={destination} />
        <FormField
          keyboardType="number-pad"
          label="转账数量"
          onChangeText={setLamports}
          placeholder={selectedPrivacyNoteAmount || "lamports"}
          value={lamports}
        />
        {source === "privacy" ? (
          <Text style={styles.helperText}>系统会自动选择单个足额 note；剩余金额由链端生成找零 note。</Text>
        ) : null}
        {routeInspectionMessage ? (
          <View style={styles.routeCard}>
            <Text style={styles.routeText}>{routeInspectionMessage}</Text>
          </View>
        ) : null}
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <PrimaryButton
              disabled={hasNetworkAction && !isInspectingRoute}
              loading={isInspectingRoute}
              onPress={inspectRoute}
              title="识别路线"
              tone="outline"
            />
          </View>
          <View style={styles.buttonCell}>
            <PrimaryButton
              disabled={hasNetworkAction && !isSendingTransfer}
              loading={isSendingTransfer}
              onPress={confirmTransfer}
              title="确认发送"
            />
          </View>
        </View>
      </View>

      <View style={styles.noteCard}>
        <Text style={styles.noteTitle}>支持路线</Text>
        <Text style={styles.noteText}>透明余额可以发送到透明地址或完整隐私收款地址；隐私 note 也可以发送到透明地址或完整隐私收款地址。</Text>
      </View>
    </ScrollView>
  );
}

function SourceOption(props: {
  readonly active: boolean;
  readonly description: string;
  readonly icon: "sun" | "shield-lock-outline";
  readonly label: string;
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [
      styles.sourceOption,
      props.active && styles.sourceOptionActive,
      pressed && styles.pressed
    ]}>
      {props.icon === "sun" ? (
        <Feather color={props.active ? appTheme.colors.greenText : appTheme.colors.iconMuted} name="sun" size={20} />
      ) : (
        <MaterialCommunityIcons color={props.active ? appTheme.colors.purpleText : appTheme.colors.iconMuted} name="shield-lock-outline" size={21} />
      )}
      <View style={styles.sourceTextGroup}>
        <Text style={styles.sourceLabel}>{props.label}</Text>
        <Text style={styles.sourceDescription}>{props.description}</Text>
      </View>
    </Pressable>
  );
}

function Metric(props: { readonly label: string; readonly value: string }): React.JSX.Element {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{props.label}</Text>
      <Text style={styles.metricValue}>{props.value}</Text>
    </View>
  );
}

function NoteOption(props: {
  readonly active: boolean;
  readonly note: PrivacyNote;
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [
      styles.privacyNote,
      props.active && styles.privacyNoteActive,
      pressed && styles.pressed
    ]}>
      <View style={styles.noteHeaderRow}>
        <Text style={styles.privacyNoteAmount}>{formatGroupedInteger(props.note.amount)} lamports</Text>
        <Text style={[styles.noteStatus, props.active && styles.noteStatusActive]}>{props.active ? "已选择" : "可花费"}</Text>
      </View>
      <Text style={styles.noteCommitment}>{formatShortValue(props.note.commitment, 12, 10)}</Text>
    </Pressable>
  );
}

function defaultPrivacyStateSeed(accountAddress: string): string {
  return accountAddress ? `privacy-state-${accountAddress}` : "privacy-state";
}

function sourceLabel(source: SendSource): string {
  return source === "transparent" ? "透明余额" : "隐私 note";
}

function routeHint(source: SendSource, destination: string): string {
  if (destination.trim().length === 0) {
    return "输入 t 透明地址或完整 z 隐私收款地址后，系统会自动选择路线。";
  }
  try {
    const protocol = parseProtocolAddress(destination).protocol;
    if (protocol === "transparent" || protocol === "raw") {
      return source === "transparent" ? "路线：透明到透明" : "路线：隐私到透明";
    }
    if (protocol === "privacy_receive") {
      return source === "transparent" ? "路线：透明到隐私" : "路线：隐私到隐私";
    }
    return "这是隐私状态账户，不是完整收款地址。请粘贴完整隐私收款地址。";
  } catch {
    return "地址格式未识别，请检查前缀和 Base58 内容。";
  }
}

function parseOptionalLamports(value: string): bigint | null {
  try {
    return parseLamports(value);
  } catch {
    return null;
  }
}

const styles = StyleSheet.create({
  content: {
    gap: appTheme.spacing.section,
    padding: appTheme.spacing.page,
    paddingBottom: 40
  },
  heroCard: {
    ...surfaceShadow,
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    flexDirection: "row",
    gap: 14,
    padding: 18
  },
  heroIcon: {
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
  formCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  sourceRow: {
    flexDirection: "row",
    gap: 10
  },
  sourceOption: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    gap: 10,
    minHeight: 78,
    padding: 12
  },
  sourceOptionActive: {
    backgroundColor: appTheme.colors.greenSoft,
    borderColor: appTheme.colors.green
  },
  sourceTextGroup: {
    flex: 1,
    gap: 4
  },
  sourceLabel: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800"
  },
  sourceDescription: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 16
  },
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
  },
  privacySummaryRow: {
    flexDirection: "row",
    gap: 10
  },
  metric: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flex: 1,
    gap: 6,
    padding: 12
  },
  metricLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "600"
  },
  metricValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 17,
    fontWeight: "800"
  },
  noteList: {
    gap: 10
  },
  privacyNote: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 14
  },
  privacyNoteActive: {
    backgroundColor: appTheme.colors.purpleSoft,
    borderColor: appTheme.colors.neonPurple
  },
  noteHeaderRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  privacyNoteAmount: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 16,
    fontWeight: "800"
  },
  noteStatus: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700"
  },
  noteStatusActive: {
    color: appTheme.colors.purpleText
  },
  noteCommitment: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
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
  buttonRow: {
    flexDirection: "row",
    gap: 10
  },
  buttonCell: {
    flex: 1
  },
  sectionTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "800"
  },
  noteCard: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 16
  },
  noteTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "700"
  },
  noteText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
  },
  pressed: {
    opacity: 0.82
  }
});
