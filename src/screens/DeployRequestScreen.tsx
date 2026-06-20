import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, StyleSheet, Text, View } from "react-native";
import type { LoadedDeployRequest } from "../domain/deployRequest";
import { loadDeployRequestFromQRCode, postDeployRequestResult } from "../domain/deployRequest";
import type { SignedDeployContractTransaction } from "../domain/deployTransaction";
import { DEPLOY_CONTRACT_ESTIMATED_FEE_LAMPORTS, minimumBalanceForRentExemption } from "../domain/deployTransaction";
import {
  HologramCard,
  InfoCard,
  InfoRows,
  MetricGrid,
  ProButton,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import { appTheme } from "../theme/appTheme";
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
      // 功能目的 + 实现原因：IDE 离线时不阻塞用户拒绝部署请求。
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
    <ProScreen>
      <ProTopBar activeSegment="contracts" />

      <HologramCard>
        <InfoRows
          dark
          rows={[
            { label: "部署确认", value: request?.contractName || "等待请求" },
            { label: "请求来源", value: "IDE 本地服务" },
            { label: "校验状态", value: loadError ? "失败" : request ? "Hash 已校验" : "加载中" }
          ]}
        />
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "字节码", value: request ? `${formatGroupedInteger(request.bytecodeLength)} B` : "--" },
            { label: "押金", value: formatGroupedInteger(request?.depositLamports) },
            { label: "费用", value: formatGroupedInteger(previewCost?.feeLamports) }
          ]}
        />
      </HologramCard>

      {loading ? (
        <InfoCard>
          <View style={styles.loadingRow}>
            <ActivityIndicator color={appTheme.colors.blueText} />
            <Text style={styles.loadingText}>正在从 IDE 拉取部署请求</Text>
          </View>
        </InfoCard>
      ) : null}

      {loadError ? (
        <InfoCard title="部署请求无效" right={<StatusPill label="失败" tone="danger" />}>
          <Text style={styles.errorText}>{loadError}</Text>
          <ProButton onPress={props.onCancel} title="返回" tone="outline" />
        </InfoCard>
      ) : null}

      {request ? (
        <>
          <InfoCard title="合约摘要" right={<StatusPill label="svm/1" tone="purple" />}>
            <InfoRows
              rows={[
                { label: "名称", value: request.contractName || "未命名合约" },
                { label: "链 ID", value: request.chainId || "当前网络" },
                { label: "请求 ID", value: formatShortValue(request.id, 10, 8), copyable: true },
                { label: "字节码 Hash", value: formatShortValue(request.bytecodeHash, 12, 10), copyable: true },
                { label: "过期时间", value: formatUnixMillis(request.expiresAtUnixMillis) }
              ]}
            />
          </InfoCard>

          <InfoCard title="Manifest">
            <InfoRows
              rows={[
                { label: "名称", value: request.manifest.name || "--" },
                { label: "版本", value: request.manifest.version || "--" },
                { label: "Compute", value: request.manifest.computeUnitLimit || "--" },
                { label: "系统调用", value: request.manifest.requiredSyscalls.length ? request.manifest.requiredSyscalls.join(", ") : "--" },
                { label: "升级权限", value: request.manifest.upgradeAuthority || "不可升级" }
              ]}
            />
          </InfoCard>

          <InfoCard title="费用预估">
            <MetricGrid
              columns={2}
              items={[
                { label: "租金锁定", value: `${formatGroupedInteger(previewCost?.rentLamports ?? 0n)} lamports` },
                { label: "部署押金", value: `${formatGroupedInteger(previewCost?.depositLamports ?? 0n)} lamports` },
                { label: "交易手续费", value: `${formatGroupedInteger(previewCost?.feeLamports ?? 0n)} lamports` },
                {
                  label: "预计占用",
                  value: `${formatGroupedInteger((previewCost?.rentLamports ?? 0n) + (previewCost?.depositLamports ?? 0n) + (previewCost?.feeLamports ?? 0n))} lamports`,
                  tone: "blue"
                }
              ]}
            />
          </InfoCard>

          <InfoCard title="权限边界">
            <InfoRows
              rows={[
                { label: "钱包地址", value: formatShortValue(props.accountAddress, 10, 10), copyable: true },
                { label: "签名方式", value: "本地签名" },
                { label: "RPC", value: request.rpcUrl },
                { label: "私钥", value: "不上传公网 RPC" }
              ]}
            />
          </InfoCard>

          <View style={styles.actionRow}>
            <View style={styles.actionCell}>
              <ProButton
                disabled={submitting || rejecting}
                loading={rejecting}
                onPress={() => void handleReject()}
                title="拒绝"
                tone="outline"
              />
            </View>
            <View style={styles.actionCell}>
              <ProButton
                disabled={submitting || rejecting}
                loading={submitting}
                onPress={() => void handleApprove()}
                title="签名并部署"
              />
            </View>
          </View>
        </>
      ) : null}
    </ProScreen>
  );
}

function formatUnixMillis(unixMillis: number): string {
  if (!Number.isFinite(unixMillis) || unixMillis <= 0) {
    return "--";
  }
  return new Date(unixMillis).toLocaleString();
}

const styles = StyleSheet.create({
  loadingRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  loadingText: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "700"
  },
  errorText: {
    color: appTheme.colors.redText,
    fontSize: 14,
    lineHeight: 20
  },
  actionRow: {
    flexDirection: "row",
    gap: 12
  },
  actionCell: {
    flex: 1
  }
});
