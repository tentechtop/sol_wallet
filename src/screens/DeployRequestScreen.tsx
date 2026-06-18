import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import type { LoadedDeployRequest } from "../domain/deployRequest";
import {
  loadDeployRequestFromQRCode,
  postDeployRequestResult
} from "../domain/deployRequest";
import type { SignedDeployContractTransaction } from "../domain/deployTransaction";
import { minimumBalanceForRentExemption, DEPLOY_CONTRACT_ESTIMATED_FEE_LAMPORTS } from "../domain/deployTransaction";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { formatGroupedInteger, formatShortValue } from "../utils/format";

export type SubmitDeployRequestResult = Pick<
  SignedDeployContractTransaction,
  "programAddress" | "programLamports" | "rentLamports" | "depositLamports" | "estimatedFeeLamports"
> & {
  readonly signature: string;
};

type DeployRequestScreenProps = {
  readonly accountAddress: string;
  readonly payload: string;
  readonly busyScope: string;
  readonly onCancel: () => void;
  readonly onSubmit: (request: LoadedDeployRequest) => Promise<SubmitDeployRequestResult>;
};

export function DeployRequestScreen(props: DeployRequestScreenProps): React.JSX.Element {
  const [request, setRequest] = useState<LoadedDeployRequest | null>(null);
  const [loadError, setLoadError] = useState("");
  const [loading, setLoading] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const previewCost = useMemo(() => {
    if (!request) {
      return null;
    }
    return {
      rentLamports: minimumBalanceForRentExemption(request.bytecodeLength),
      feeLamports: DEPLOY_CONTRACT_ESTIMATED_FEE_LAMPORTS,
      depositLamports: request.depositLamports
    };
  }, [request]);

  useEffect(() => {
    let cancelled = false;

    async function loadRequest(): Promise<void> {
      setLoading(true);
      setLoadError("");
      try {
        const loadedRequest = await loadDeployRequestFromQRCode(props.payload);
        if (!cancelled) {
          setRequest(loadedRequest);
        }
      } catch (error) {
        if (!cancelled) {
          setLoadError(error instanceof Error ? error.message : String(error));
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void loadRequest();
    return () => {
      cancelled = true;
    };
  }, [props.payload]);

  async function handleReject(): Promise<void> {
    if (!request) {
      props.onCancel();
      return;
    }
    setRejecting(true);
    try {
      await postDeployRequestResult(request, {
        status: "rejected",
        walletAddress: props.accountAddress,
        reason: "user rejected",
        submittedAtUnixMillis: Date.now()
      });
    } catch {
      // 功能目的 + 实现原因：拒绝回传失败不影响本地拒绝，避免 IDE 离线时卡住用户。
    } finally {
      setRejecting(false);
      props.onCancel();
    }
  }

  async function handleApprove(): Promise<void> {
    if (!request) {
      return;
    }
    try {
      const result = await props.onSubmit(request);
      Alert.alert(
        "合约部署已提交",
        [
          `程序地址: ${formatShortValue(result.programAddress, 8, 8)}`,
          `签名: ${formatShortValue(result.signature, 8, 8)}`,
          `锁定租金: ${result.rentLamports.toString()} lamports`
        ].join("\n"),
        [{ text: "确定", onPress: props.onCancel }]
      );
    } catch (error) {
      Alert.alert("部署失败", error instanceof Error ? error.message : String(error));
    }
  }

  const submitting = props.busyScope === "deploy";

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.headerRow}>
        <Pressable onPress={props.onCancel} style={styles.iconButton}>
          <Feather color={appTheme.colors.textPrimary} name="chevron-left" size={22} />
        </Pressable>
        <View style={styles.headerTextGroup}>
          <Text style={styles.title}>部署合约</Text>
          <Text style={styles.subtitle}>钱包校验字节码后本地签名广播</Text>
        </View>
      </View>

      {loading ? (
        <View style={styles.stateCard}>
          <ActivityIndicator color={appTheme.colors.green} />
          <Text style={styles.helperText}>正在从 IDE 拉取部署请求</Text>
        </View>
      ) : null}

      {loadError ? (
        <View style={styles.errorCard}>
          <MaterialCommunityIcons color={appTheme.colors.redText} name="alert-circle-outline" size={26} />
          <Text style={styles.errorTitle}>部署请求无效</Text>
          <Text style={styles.errorText}>{loadError}</Text>
        </View>
      ) : null}

      {request ? (
        <>
          <View style={styles.summaryCard}>
            <View style={styles.summaryHeader}>
              <MaterialCommunityIcons color={appTheme.colors.greenText} name="file-code-outline" size={28} />
              <View style={styles.summaryTitleGroup}>
                <Text style={styles.summaryTitle}>{request.contractName || "未命名合约"}</Text>
                <Text style={styles.summarySubtitle}>{request.chainId || "当前网络"} · {request.bytecodeLength} bytes</Text>
              </View>
            </View>

            <DetailRow label="RPC" value={request.rpcUrl} />
            <DetailRow label="请求 ID" value={request.id} />
            <DetailRow label="字节码哈希" value={request.bytecodeHash} />
            <DetailRow label="过期时间" value={formatUnixMillis(request.expiresAtUnixMillis)} />
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.sectionTitle}>Manifest</Text>
            <DetailRow label="名称" value={request.manifest.name || "--"} />
            <DetailRow label="版本" value={request.manifest.version || "--"} />
            <DetailRow label="Compute 上限" value={request.manifest.computeUnitLimit || "--"} />
            <DetailRow label="系统调用" value={request.manifest.requiredSyscalls.length ? request.manifest.requiredSyscalls.join(", ") : "--"} />
            <DetailRow label="升级权限" value={request.manifest.upgradeAuthority || "不可升级"} />
          </View>

          <View style={styles.summaryCard}>
            <Text style={styles.sectionTitle}>费用预估</Text>
            <CostRow label="租金锁定" value={previewCost?.rentLamports ?? 0n} />
            <CostRow label="部署押金" value={previewCost?.depositLamports ?? 0n} />
            <CostRow label="交易手续费" value={previewCost?.feeLamports ?? 0n} />
            <View style={styles.costDivider} />
            <CostRow
              emphasized
              label="预计占用"
              value={(previewCost?.rentLamports ?? 0n) + (previewCost?.depositLamports ?? 0n) + (previewCost?.feeLamports ?? 0n)}
            />
          </View>

          <View style={styles.actionRow}>
            <Pressable
              disabled={submitting || rejecting}
              onPress={() => void handleReject()}
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed, (submitting || rejecting) && styles.disabledButton]}
            >
              <Text style={styles.secondaryButtonText}>{rejecting ? "回传中" : "拒绝"}</Text>
            </Pressable>
            <Pressable
              disabled={submitting || rejecting}
              onPress={() => void handleApprove()}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed, (submitting || rejecting) && styles.disabledButton]}
            >
              {submitting ? <ActivityIndicator color={appTheme.colors.textOnDark} /> : <Text style={styles.primaryButtonText}>签名并部署</Text>}
            </Pressable>
          </View>
        </>
      ) : null}
    </ScrollView>
  );
}

function DetailRow(props: { readonly label: string; readonly value: string }): React.JSX.Element {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{props.label}</Text>
      <Text selectable style={styles.detailValue}>{props.value}</Text>
    </View>
  );
}

function CostRow(props: {
  readonly label: string;
  readonly value: bigint;
  readonly emphasized?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.costRow}>
      <Text style={[styles.costLabel, props.emphasized && styles.costLabelStrong]}>{props.label}</Text>
      <Text style={[styles.costValue, props.emphasized && styles.costValueStrong]}>
        {formatGroupedInteger(props.value)} lamports
      </Text>
    </View>
  );
}

function formatUnixMillis(unixMillis: number): string {
  if (!Number.isFinite(unixMillis) || unixMillis <= 0) {
    return "--";
  }
  return new Date(unixMillis).toLocaleString();
}

const styles = StyleSheet.create({
  content: {
    gap: 16,
    padding: appTheme.spacing.page,
    paddingBottom: 34
  },
  headerRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  iconButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    height: 42,
    justifyContent: "center",
    width: 42
  },
  headerTextGroup: {
    flex: 1,
    gap: 4
  },
  title: {
    color: appTheme.colors.textPrimary,
    fontSize: 28,
    fontWeight: "800"
  },
  subtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "600"
  },
  stateCard: {
    ...surfaceShadow,
    alignItems: "center",
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 10,
    padding: 22
  },
  errorCard: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#ffd5cf",
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 10,
    padding: 18
  },
  errorTitle: {
    color: appTheme.colors.redText,
    fontSize: 18,
    fontWeight: "800"
  },
  errorText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    lineHeight: 20
  },
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
  },
  summaryCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 12,
    padding: 16
  },
  summaryHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  summaryTitleGroup: {
    flex: 1,
    gap: 4
  },
  summaryTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 21,
    fontWeight: "800"
  },
  summarySubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "600"
  },
  sectionTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 18,
    fontWeight: "800"
  },
  detailRow: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderRadius: appTheme.radius.card,
    gap: 6,
    padding: 12
  },
  detailLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700"
  },
  detailValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 20
  },
  costRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  costLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "700"
  },
  costLabelStrong: {
    color: appTheme.colors.textPrimary
  },
  costValue: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 14,
    fontWeight: "700",
    textAlign: "right"
  },
  costValueStrong: {
    fontSize: 16,
    fontWeight: "800"
  },
  costDivider: {
    backgroundColor: appTheme.colors.border,
    height: 1
  },
  actionRow: {
    flexDirection: "row",
    gap: 12
  },
  secondaryButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    flex: 1,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 14
  },
  secondaryButtonText: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800"
  },
  primaryButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.control,
    flex: 1.4,
    justifyContent: "center",
    minHeight: 54,
    paddingHorizontal: 16
  },
  primaryButtonText: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800"
  },
  disabledButton: {
    opacity: 0.62
  },
  pressed: {
    opacity: 0.82
  }
});
