import React, { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import type { PrivacyBalanceResult, PrivacyStateResult } from "../api/jsonRpcClient";
import {
  FilterChips,
  HologramCard,
  InfoCard,
  InfoRows,
  MetricGrid,
  ProButton,
  ProConfirmModal,
  ProField,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import { deriveWalletAccount } from "../domain/wallet";
import type { AutoTransferParams } from "../hooks/usePosWallet";
import { appTheme } from "../theme/appTheme";
import { formatGroupedInteger, formatShortValue } from "../utils/format";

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

type TransferMode = "auto" | "transparent" | "privacy" | "withdraw";

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function TransferScreen({
  initialDestination = "",
  accountAddress,
  busyScope,
  privacyBalance,
  routeInspectionMessage,
  onInspectRoute,
  onRefreshPrivacyState,
  onSubmit
}: TransferScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(() => `privacy-state-${accountAddress}`, [accountAddress]);
  const [mode, setMode] = useState<TransferMode>("auto");
  const [stateSeed, setStateSeed] = useState(defaultStateSeed);
  const [destination, setDestination] = useState(initialDestination);
  const [lamports, setLamports] = useState("1");
  const [memo, setMemo] = useState("");
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const activeStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(stateSeed).address;
    } catch {
      return "";
    }
  }, [stateSeed]);
  const isInspectingRoute = busyScope === "route_inspect";
  const isSendingTransfer = busyScope === "privacy_transfer";
  const hasNetworkAction = busyScope.length > 0;

  useEffect(() => {
    if (initialDestination.trim()) {
      setDestination(initialDestination);
    }
  }, [initialDestination]);

  useEffect(() => {
    if (!activeStateAddress) {
      return;
    }
    void onRefreshPrivacyState(activeStateAddress, true);
    const timer = setInterval(() => void onRefreshPrivacyState(activeStateAddress, true), AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [activeStateAddress, onRefreshPrivacyState]);

  function buildTransferParams(): AutoTransferParams {
    return {
      privacyStateSeed: stateSeed,
      privacyStateAddress: activeStateAddress,
      sourceCommitment: "",
      destinationAddress: destination,
      lamports,
      nullifier: "",
      auditor: "",
      auditSecret: "",
      expiresAtSlot: "0"
    };
  }

  function validateScreenInputs(): string {
    if (!destination.trim()) {
      return "请输入收款地址。";
    }
    if (!/^\d+$/.test(lamports.trim()) || BigInt(lamports.trim()) <= 0n) {
      return "请输入大于 0 的 lamports 数量。";
    }
    if (!activeStateAddress) {
      return "隐私状态地址无法派生，请检查本地账户。";
    }
    return "";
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
    setConfirmModalVisible(true);
  }

  function submitConfirmedTransfer(): void {
    setConfirmModalVisible(false);
    void onSubmit(buildTransferParams());
  }

  return (
    <>
      <ProScreen>
        <ProTopBar activeSegment="assets" />

        <HologramCard>
          <View style={styles.heroHeader}>
            <View>
              <Text style={styles.heroLabel}>路由预估</Text>
              <Text style={styles.heroTitle}>透明 / 隐私自动路由</Text>
            </View>
            <StatusPill label="可发送" tone="blue" />
          </View>
          <MetricGrid
            dark
            columns={2}
            items={[
              { label: "透明余额", value: "链上查询" },
              { label: "隐私可用", value: formatGroupedInteger(privacyBalance?.available_lamports) },
              { label: "可花 note", value: formatGroupedInteger(privacyBalance?.spendable_note_count) },
              { label: "路由", value: modeLabel(mode) }
            ]}
          />
        </HologramCard>

        <InfoCard title="发送" subtitle="输入收款地址和数量，钱包会在本地签名后提交。">
          <ProField label="收款地址" onChangeText={setDestination} placeholder="t 地址 / z 隐私地址 / 部署请求" value={destination} />
          <ProField keyboardType="number-pad" label="数量 (lamports)" onChangeText={setLamports} placeholder="10000000" value={lamports} />
          <FilterChips
            activeKey={mode}
            items={[
              { key: "auto", label: "自动" },
              { key: "transparent", label: "透明" },
              { key: "privacy", label: "隐私" },
              { key: "withdraw", label: "隐私转透明" }
            ]}
            onChange={(key) => setMode(key as TransferMode)}
          />
          <ProField label="memo 可选" onChangeText={setMemo} placeholder="链上备注，不影响签名" value={memo} />
        </InfoCard>

        <InfoCard title="费用与 Compute">
          <MetricGrid
            columns={3}
            items={[
              { label: "网络费", value: "5,000" },
              { label: "Compute", value: "12,400" },
              { label: "确认", value: "1-2 区块" }
            ]}
          />
        </InfoCard>

        <InfoCard title="路由预览">
          <InfoRows
            rows={[
              { label: "当前路径", value: routePathText(mode) },
              { label: "隐私状态", value: formatShortValue(activeStateAddress, 10, 10), copyable: true },
              { label: "路由结果", value: routeInspectionMessage || "点击检查路由后展示" }
            ]}
          />
        </InfoCard>

        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <ProButton
              disabled={hasNetworkAction && !isInspectingRoute}
              loading={isInspectingRoute}
              onPress={inspectRoute}
              title="检查路由"
              tone="outline"
            />
          </View>
          <View style={styles.buttonCell}>
            <ProButton
              disabled={hasNetworkAction && !isSendingTransfer}
              loading={isSendingTransfer}
              onPress={confirmTransfer}
              title="确认发送"
            />
          </View>
        </View>
      </ProScreen>

      <ProConfirmModal
        confirmTitle="签名并发送"
        loading={isSendingTransfer}
        onCancel={() => setConfirmModalVisible(false)}
        onConfirm={submitConfirmedTransfer}
        rows={[
          { label: "模式", value: modeLabel(mode) },
          { label: "数量", value: `${lamports.trim()} lamports` },
          { label: "收款地址", value: formatShortValue(destination, 10, 10), copyable: true },
          { label: "签名", value: "钱包本地签名" }
        ]}
        subtitle="请确认收款地址、金额和路由，签名后会提交到公网 RPC。"
        title="确认发送"
        visible={confirmModalVisible}
      />
    </>
  );
}

function modeLabel(mode: TransferMode): string {
  if (mode === "transparent") {
    return "透明";
  }
  if (mode === "privacy") {
    return "隐私";
  }
  if (mode === "withdraw") {
    return "隐私转透明";
  }
  return "自动选择";
}

function routePathText(mode: TransferMode): string {
  if (mode === "privacy") {
    return "隐私 note → 收款账户";
  }
  if (mode === "withdraw") {
    return "隐私 note → 透明账户";
  }
  if (mode === "transparent") {
    return "透明账户 → 收款账户";
  }
  return "钱包根据地址前缀自动选择";
}

const styles = StyleSheet.create({
  heroHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  heroLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 13,
    fontWeight: "800"
  },
  heroTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 27,
    fontWeight: "900",
    marginTop: 8
  },
  buttonRow: {
    flexDirection: "row",
    gap: 12
  },
  buttonCell: {
    flex: 1
  }
});
