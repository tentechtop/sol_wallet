import React, { useMemo } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import type { ContractProgramResult } from "../api/jsonRpcClient";
import { PrimaryButton } from "../components/PrimaryButton";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { copyText } from "../utils/clipboard";
import { formatGroupedInteger, formatShortValue } from "../utils/format";

type ContractsScreenProps = {
  readonly contractPrograms: readonly ContractProgramResult[];
  readonly isBusy: boolean;
  readonly onRefresh: () => Promise<void>;
};

export function ContractsScreen(props: ContractsScreenProps): React.JSX.Element {
  const contractSummary = useMemo(() => summarizeContracts(props.contractPrograms), [props.contractPrograms]);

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
            <MaterialCommunityIcons color={appTheme.colors.textOnDark} name="code-braces" size={26} />
          </View>
          <View style={styles.heroTextGroup}>
            <Text style={styles.heroTitle}>链上合约</Text>
            <Text style={styles.heroSubtitle}>查看已部署的 VM 字节码程序、代币合约和 NFT 合约。</Text>
          </View>
        </View>

        <View style={styles.metricRow}>
          <MetricItem label="合约数量" value={formatGroupedInteger(contractSummary.totalCount)} />
          <MetricItem label="可执行" value={formatGroupedInteger(contractSummary.executableCount)} />
          <MetricItem label="字节码" value={`${formatGroupedInteger(contractSummary.totalCodeBytes)} B`} />
        </View>
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>部署入口</Text>
            <Text style={styles.helperText}>
              IDE 插件生成部署请求二维码后，使用首页扫码并在钱包本地确认签名。部署成功后，合约会出现在下方列表。
            </Text>
          </View>
        </View>
        <PrimaryButton loading={props.isBusy} onPress={() => void props.onRefresh()} title="刷新合约" tone="neutral" />
      </View>

      <View style={styles.contractCard}>
        {props.contractPrograms.length ? (
          props.contractPrograms.map((program, index) => (
            <ContractProgramRow
              isLast={index === props.contractPrograms.length - 1}
              key={program.address}
              onCopyAddress={() => void handleCopyValue(program.address, "合约地址已复制到剪贴板")}
              onCopyHash={() => void handleCopyValue(program.code_hash, "合约 Hash 已复制到剪贴板")}
              program={program}
            />
          ))
        ) : (
          <Text style={styles.emptyText}>暂无可执行合约</Text>
        )}
      </View>
    </ScrollView>
  );
}

function ContractProgramRow(props: {
  readonly program: ContractProgramResult;
  readonly isLast: boolean;
  readonly onCopyAddress: () => void;
  readonly onCopyHash: () => void;
}): React.JSX.Element {
  return (
    <View style={[styles.contractRow, !props.isLast && styles.contractRowBorder]}>
      <View style={styles.contractIconCircle}>
        <MaterialCommunityIcons color={appTheme.colors.blueText} name="code-braces" size={24} />
      </View>
      <View style={styles.contractCenter}>
        <View style={styles.contractTitleRow}>
          <Text numberOfLines={1} selectable style={styles.contractTitle}>
            {formatShortValue(props.program.address, 10, 10)}
          </Text>
          <View style={styles.contractStatusBadge}>
            <Text style={styles.contractStatusText}>{props.program.executable ? "可执行" : "未冻结"}</Text>
          </View>
        </View>
        <Text numberOfLines={1} style={styles.contractMeta}>
          字节码 {formatGroupedInteger(props.program.data_length)} B · 保证金 {formatGroupedInteger(props.program.lamports)}
        </Text>
        <Text numberOfLines={1} selectable style={styles.contractHash}>
          Hash {formatShortValue(props.program.code_hash, 12, 12)}
        </Text>
        <View style={styles.contractActionRow}>
          <CopyButton label="复制地址" onPress={props.onCopyAddress} />
          <CopyButton label="复制 Hash" onPress={props.onCopyHash} />
        </View>
      </View>
    </View>
  );
}

function CopyButton(props: {
  readonly label: string;
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [styles.copyButton, pressed && styles.pressed]}>
      <Feather color={appTheme.colors.textPrimary} name="copy" size={14} />
      <Text style={styles.copyButtonText}>{props.label}</Text>
    </Pressable>
  );
}

function MetricItem(props: {
  readonly label: string;
  readonly value: string;
}): React.JSX.Element {
  return (
    <View style={styles.metricItem}>
      <Text style={styles.metricLabel}>{props.label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{props.value}</Text>
    </View>
  );
}

function summarizeContracts(programs: readonly ContractProgramResult[]): {
  readonly totalCount: number;
  readonly executableCount: number;
  readonly totalCodeBytes: bigint;
} {
  let executableCount = 0;
  let totalCodeBytes = 0n;

  for (const program of programs) {
    if (program.executable) {
      executableCount += 1;
    }
    totalCodeBytes += parseNonNegativeInteger(program.data_length);
  }

  return {
    totalCount: programs.length,
    executableCount,
    totalCodeBytes
  };
}

function parseNonNegativeInteger(value: number | string | null | undefined): bigint {
  if (value === null || value === undefined) {
    return 0n;
  }
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? BigInt(value) : 0n;
  }
  const normalizedValue = value.trim();
  return /^\d+$/.test(normalizedValue) ? BigInt(normalizedValue) : 0n;
}

const styles = StyleSheet.create({
  content: {
    gap: appTheme.spacing.section,
    padding: appTheme.spacing.page,
    paddingBottom: 40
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
  contractCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    overflow: "hidden"
  },
  contractRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 11,
    minHeight: 96,
    paddingHorizontal: 13,
    paddingVertical: 14
  },
  contractRowBorder: {
    borderBottomColor: appTheme.colors.border,
    borderBottomWidth: 1
  },
  contractIconCircle: {
    alignItems: "center",
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: appTheme.radius.pill,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  contractCenter: {
    flex: 1,
    gap: 6,
    minWidth: 0
  },
  contractTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  contractTitle: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 16,
    fontWeight: "800"
  },
  contractStatusBadge: {
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  contractStatusText: {
    color: appTheme.colors.blueText,
    fontSize: 11,
    fontWeight: "800"
  },
  contractMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  contractHash: {
    color: appTheme.colors.textMuted,
    fontSize: 12
  },
  contractActionRow: {
    flexDirection: "row",
    gap: 8
  },
  copyButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    flexDirection: "row",
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7
  },
  copyButtonText: {
    color: appTheme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "700"
  },
  emptyText: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    padding: 28,
    textAlign: "center"
  },
  pressed: {
    opacity: 0.82
  }
});
