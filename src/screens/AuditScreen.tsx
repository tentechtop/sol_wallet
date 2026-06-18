import React, { useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type { PrivacyAuditPayloadResult, PrivacyAuditResult } from "../api/jsonRpcClient";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { deriveWalletAccount } from "../domain/wallet";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import { toTransparentAddress } from "../utils/addressProtocol";

type AuditScreenProps = {
  readonly accountAddress: string;
  readonly onAuditPrivacyState: (
    stateAddress: string,
    auditSecret: string,
    scope: string,
    commitment: string
  ) => Promise<PrivacyAuditResult>;
};

export function AuditScreen(props: AuditScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(() => {
    return props.accountAddress ? `privacy-state-${props.accountAddress}` : "privacy-state";
  }, [props.accountAddress]);
  const defaultStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(defaultStateSeed).address;
    } catch {
      return "";
    }
  }, [defaultStateSeed]);
  const auditorAddress = useMemo(() => {
    try {
      return toTransparentAddress(props.accountAddress);
    } catch {
      return props.accountAddress;
    }
  }, [props.accountAddress]);

  const [stateAddress, setStateAddress] = useState("");
  const [auditSecret, setAuditSecret] = useState("");
  const [scope, setScope] = useState("3");
  const [commitment, setCommitment] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<PrivacyAuditResult | null>(null);

  const activeStateAddress = stateAddress.trim() || defaultStateAddress;
  const resultRecordCount = auditResult?.records.length ?? 0;

  async function handleAudit(): Promise<void> {
    setIsLoading(true);
    try {
      const result = await props.onAuditPrivacyState(activeStateAddress, auditSecret, scope, commitment);
      setAuditResult(result);
    } catch (error) {
      Alert.alert("审计失败", error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroAccentRow}>
          <View style={styles.heroAccentBlue} />
          <View style={styles.heroAccentPurple} />
        </View>
        <View style={styles.heroHeader}>
          <View style={styles.heroIconWrap}>
            <MaterialCommunityIcons color={appTheme.colors.textOnDark} name="file-search-outline" size={24} />
          </View>
          <View style={styles.heroTextGroup}>
            <Text style={styles.heroTitle}>隐私审计</Text>
            <Text style={styles.heroSubtitle}>本地解密授权记录，RPC 只提供链上状态。</Text>
          </View>
        </View>
        <View style={styles.heroMetaGrid}>
          <HeroMeta label="审计方" value={formatShortValue(auditorAddress, 10, 10)} />
          <HeroMeta label="默认状态" value={formatShortValue(defaultStateAddress, 10, 10)} />
        </View>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>查询授权记录</Text>
            <Text style={styles.helperText}>审计密钥不上传节点，只在钱包本机用于解密。</Text>
          </View>
          <View style={styles.modePill}>
            <Text style={styles.modePillText}>只读</Text>
          </View>
        </View>

        <FormField label="隐私状态地址" onChangeText={setStateAddress} placeholder={defaultStateAddress || "输入隐私状态地址"} value={stateAddress} />
        <FormField label="审计密钥" onChangeText={setAuditSecret} placeholder="用户线下共享的审计密钥" secureTextEntry value={auditSecret} />
        <View style={styles.scopeGroup}>
          <Text style={styles.fieldLabel}>审计范围</Text>
          <View style={styles.scopeRow}>
            <ScopeChip active={scope === "1"} label="Owner" onPress={() => setScope("1")} />
            <ScopeChip active={scope === "2"} label="Business" onPress={() => setScope("2")} />
            <ScopeChip active={scope === "3"} label="Regulatory" onPress={() => setScope("3")} />
          </View>
        </View>
        <FormField label="commitment" onChangeText={setCommitment} placeholder="可空；指定后只审计单个 note" value={commitment} />
        <PrimaryButton
          disabled={!activeStateAddress || isLoading}
          loading={isLoading}
          onPress={() => void handleAudit()}
          title="开始审计"
        />
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>审计结果</Text>
            <Text style={styles.helperText}>
              {auditResult ? `状态账户 ${formatShortValue(auditResult.state_address, 10, 10)}` : "提交查询后在这里查看可解密记录。"}
            </Text>
          </View>
          <View style={styles.resultPill}>
            <Text style={styles.resultPillText}>{formatGroupedInteger(resultRecordCount)} 条</Text>
          </View>
        </View>
        {!auditResult ? (
          <View style={styles.emptyState}>
            <MaterialCommunityIcons color={appTheme.colors.textMuted} name="file-search-outline" size={28} />
            <Text style={styles.emptyText}>暂无审计结果</Text>
          </View>
        ) : null}
        {auditResult?.records.map((record, index) => (
          <AuditRecordCard key={`${record.note_commitment}-${record.slot}-${index}`} record={record} />
        ))}
      </View>
    </ScrollView>
  );
}

function HeroMeta(props: {
  readonly label: string;
  readonly value: string;
}): React.JSX.Element {
  return (
    <View style={styles.heroMetaItem}>
      <Text style={styles.heroMetaLabel}>{props.label}</Text>
      <Text numberOfLines={1} style={styles.heroMetaValue}>{props.value || "--"}</Text>
    </View>
  );
}

function ScopeChip(props: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [styles.scopeChip, props.active && styles.scopeChipActive, pressed && styles.pressed]}>
      <Text style={[styles.scopeChipText, props.active && styles.scopeChipTextActive]}>{props.label}</Text>
    </Pressable>
  );
}

function AuditRecordCard(props: { readonly record: PrivacyAuditPayloadResult }): React.JSX.Element {
  return (
    <View style={styles.recordCard}>
      <View style={styles.recordAccent} />
      <View style={styles.recordHeader}>
        <Text style={styles.recordTitle}>{auditTypeText(props.record.transaction_type)}</Text>
        <Text style={styles.recordAmount}>{formatGroupedInteger(props.record.amount_lamports)} lamports</Text>
      </View>
      <Text style={styles.recordText}>note：{formatShortValue(props.record.note_commitment, 12, 10)}</Text>
      <Text style={styles.recordText}>commitment：{formatShortValue(props.record.commitment, 12, 10)}</Text>
      {props.record.nullifier ? <Text style={styles.recordText}>nullifier：{formatShortValue(props.record.nullifier, 12, 10)}</Text> : null}
      {props.record.output_commitment ? <Text style={styles.recordText}>output：{formatShortValue(props.record.output_commitment, 12, 10)}</Text> : null}
      <Text style={styles.recordText}>slot：{props.record.slot}</Text>
      <Text style={styles.recordText}>过期 slot：{props.record.expires_at_slot || "不过期"}</Text>
    </View>
  );
}

function auditTypeText(value: string): string {
  if (value === "deposit") {
    return "隐私转入";
  }
  if (value === "withdraw") {
    return "隐私转出";
  }
  if (value === "transfer") {
    return "隐私转账";
  }
  return value;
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
    gap: 14,
    overflow: "hidden",
    padding: 18
  },
  heroAccentRow: {
    flexDirection: "row",
    height: 4,
    marginHorizontal: -18,
    marginTop: -18
  },
  heroAccentBlue: {
    backgroundColor: appTheme.colors.blueText,
    flex: 1
  },
  heroAccentPurple: {
    backgroundColor: appTheme.colors.neonPurple,
    flex: 1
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
    borderRadius: appTheme.radius.tile,
    borderWidth: 1,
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
  heroMetaGrid: {
    flexDirection: "row",
    gap: 10
  },
  heroMetaItem: {
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flex: 1,
    gap: 5,
    padding: 12
  },
  heroMetaLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12,
    fontWeight: "700"
  },
  heroMetaValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 14,
    fontWeight: "800"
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
  sectionHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  sectionHeaderText: {
    flex: 1,
    gap: 6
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
  modePill: {
    backgroundColor: appTheme.colors.purpleSoft,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  modePillText: {
    color: appTheme.colors.purpleText,
    fontSize: 12,
    fontWeight: "800"
  },
  scopeGroup: {
    gap: 8
  },
  fieldLabel: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    fontWeight: "700"
  },
  scopeRow: {
    flexDirection: "row",
    gap: 8
  },
  scopeChip: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 46,
    paddingHorizontal: 10
  },
  scopeChipActive: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#cfe0ff"
  },
  scopeChipText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "800"
  },
  scopeChipTextActive: {
    color: appTheme.colors.blueText
  },
  resultPill: {
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  resultPillText: {
    color: appTheme.colors.blueText,
    fontSize: 12,
    fontWeight: "800"
  },
  emptyState: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 22
  },
  emptyText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "700"
  },
  recordCard: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    overflow: "hidden",
    padding: 14
  },
  recordAccent: {
    backgroundColor: appTheme.colors.purpleText,
    bottom: 0,
    left: 0,
    position: "absolute",
    top: 0,
    width: 4
  },
  recordHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  recordTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800"
  },
  recordAmount: {
    color: appTheme.colors.purpleText,
    fontSize: 14,
    fontWeight: "800"
  },
  recordText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 18
  },
  pressed: {
    opacity: 0.82
  }
});
