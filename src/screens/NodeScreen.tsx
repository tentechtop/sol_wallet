import React, { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type {
  HealthResult,
  LocalValidatorIdentityResult,
  NodeStatusResult,
  PeerNetworkResult,
  ValidatorSetResult
} from "../api/jsonRpcClient";
import {
  ActionGrid,
  FilterChips,
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  ProButton,
  ProConfirmModal,
  ProField,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import { formatGroupedInteger, formatRpcEndpoint, formatShortValue } from "../utils/format";
import {
  buildValidatorTopologyRows,
  filterStakeEligibleValidatorRows,
  summarizeValidatorTopology,
  type ValidatorTopologyRow
} from "../utils/nodeTopology";
import { buildStakePortfolio } from "../utils/stakePortfolio";
import type { FeatureKey } from "./FeatureScreen";

type NodeScreenProps = {
  readonly rpcUrl: string;
  readonly balance: bigint | null;
  readonly health: HealthResult | null;
  readonly nodeStatus: NodeStatusResult | null;
  readonly peerNetwork: PeerNetworkResult | null;
  readonly localValidatorIdentity: LocalValidatorIdentityResult | null;
  readonly validatorSet: ValidatorSetResult;
  readonly nodeDiagnosticsMessage: string;
  readonly isBusy: boolean;
  readonly busyScope: string;
  readonly currentAccountAddress: string;
  readonly onChangeRpcUrl: (value: string) => void;
  readonly onRefresh: (silent?: boolean) => Promise<void>;
  readonly onRegisterLocalValidator: (stakeLamports: string) => Promise<void>;
  readonly onOpenFeature?: (featureKey: FeatureKey) => void;
  readonly onStakeValidator: (validatorAddress: string, lamports: string) => Promise<void>;
  readonly onUsePublicRpc: () => void;
  readonly onUseLocalRpc: () => void;
};

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function NodeScreen(props: NodeScreenProps): React.JSX.Element {
  const [delegateLamports, setDelegateLamports] = useState("10000000");
  const [registerLamports, setRegisterLamports] = useState("10000000");
  const [selectedValidatorAddress, setSelectedValidatorAddress] = useState("");
  const [activeValidatorFilter, setActiveValidatorFilter] = useState("all");
  const [delegateConfirmVisible, setDelegateConfirmVisible] = useState(false);
  const [registerConfirmVisible, setRegisterConfirmVisible] = useState(false);
  const validatorRows = useMemo(
    () => buildValidatorTopologyRows(props.validatorSet.validators, props.peerNetwork),
    [props.peerNetwork, props.validatorSet.validators]
  );
  const stakeEligibleRows = useMemo(() => filterStakeEligibleValidatorRows(validatorRows), [validatorRows]);
  const topologySummary = useMemo(() => summarizeValidatorTopology(validatorRows), [validatorRows]);
  const recommendedValidatorAddress = useMemo(
    () => selectRecommendedValidatorAddress(stakeEligibleRows),
    [stakeEligibleRows]
  );
  const selectedValidator = useMemo(
    () => stakeEligibleRows.find((row) => row.accountAddress === selectedValidatorAddress) ?? null,
    [selectedValidatorAddress, stakeEligibleRows]
  );
  const stakePortfolio = useMemo(
    () => buildStakePortfolio(props.validatorSet.validators, props.currentAccountAddress),
    [props.currentAccountAddress, props.validatorSet.validators]
  );
  const visibleValidatorRows = useMemo(() => {
    if (activeValidatorFilter === "online") {
      return stakeEligibleRows.filter((row) => row.connected);
    }
    if (activeValidatorFilter === "recommended" && recommendedValidatorAddress) {
      return stakeEligibleRows.filter((row) => row.accountAddress === recommendedValidatorAddress);
    }
    return stakeEligibleRows;
  }, [activeValidatorFilter, recommendedValidatorAddress, stakeEligibleRows]);

  useEffect(() => {
    void props.onRefresh(true);
    const timer = setInterval(() => void props.onRefresh(true), AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [props.onRefresh]);

  useEffect(() => {
    if (!selectedValidatorAddress || !stakeEligibleRows.some((row) => row.accountAddress === selectedValidatorAddress)) {
      setSelectedValidatorAddress(recommendedValidatorAddress || stakeEligibleRows[0]?.accountAddress || "");
    }
  }, [recommendedValidatorAddress, selectedValidatorAddress, stakeEligibleRows]);

  function confirmDelegateStake(): void {
    const lamportsText = delegateLamports.trim();
    if (!selectedValidator) {
      Alert.alert("请选择验证者", "当前没有可委托的验证者。");
      return;
    }
    if (!/^\d+$/.test(lamportsText) || BigInt(lamportsText) <= 0n) {
      Alert.alert("委托数量无效", "请输入大于 0 的 lamports 数量。");
      return;
    }
    setDelegateConfirmVisible(true);
  }

  function confirmRegisterValidator(): void {
    const lamportsText = registerLamports.trim();
    if (!/^\d+$/.test(lamportsText) || BigInt(lamportsText) <= 0n) {
      Alert.alert("自质押数量无效", "请输入大于 0 的 lamports 数量。");
      return;
    }
    setRegisterConfirmVisible(true);
  }

  function submitConfirmedDelegate(): void {
    if (!selectedValidator) {
      setDelegateConfirmVisible(false);
      return;
    }
    setDelegateConfirmVisible(false);
    void props.onStakeValidator(selectedValidator.accountAddress, delegateLamports.trim());
  }

  function submitConfirmedRegister(): void {
    setRegisterConfirmVisible(false);
    void props.onRegisterLocalValidator(registerLamports.trim());
  }

  return (
    <>
      <ProScreen>
        <ProTopBar activeSegment="assets" />

      <HologramCard>
        <InfoRows
          dark
          rows={[
            { label: "DPoS", value: "质押、委托、收益" },
            { label: "当前账户", value: formatShortValue(props.currentAccountAddress, 10, 10), copyable: true },
            { label: "网络", value: props.health?.ok ? "链运行正常" : "检测中" }
          ]}
        />
        <MetricGrid
          dark
          columns={2}
          items={[
            { label: "总质押权益", value: `${formatGroupedInteger(stakePortfolio.totalStakeLamports)} lamports` },
            { label: "总收益", value: formatGroupedInteger(stakePortfolio.totalRewardLamports) },
            { label: "自质押", value: formatGroupedInteger(stakePortfolio.selfTotalLamports) },
            { label: "委托质押", value: formatGroupedInteger(stakePortfolio.delegatedTotalLamports) }
          ]}
        />
      </HologramCard>

      <ActionGrid
        actions={[
          { icon: "shield", label: "质押", onPress: confirmDelegateStake },
          { icon: "share-2", label: "委托", onPress: confirmDelegateStake },
          { icon: "download", label: "领取收益", onPress: () => Alert.alert("收益领取", "收益领取交易将在后续版本接入。") },
          { icon: "list", label: "验证者", onPress: () => props.onOpenFeature?.("validator-topology") }
        ]}
      />

      <InfoCard
        title="验证者状态"
        subtitle="公网 RPC 负责入口，验证者通过 P2P 后台转发。"
        right={<StatusPill label={`${topologySummary.connectedCount}/${topologySummary.totalCount}`} tone="blue" />}
      >
        <InfoRows
          rows={[
            { label: "RPC 节点", value: formatRpcEndpoint(props.rpcUrl) },
            { label: "验证者", value: `${formatGroupedInteger(topologySummary.totalCount)} 个` },
            { label: "已连接", value: `${formatGroupedInteger(topologySummary.connectedCount)} 个` },
            { label: "同步高度", value: formatGroupedInteger(props.nodeStatus?.head_height) },
            { label: "推荐", value: selectedValidator ? formatShortValue(selectedValidator.accountAddress, 8, 8) : "--" }
          ]}
        />
        <ListRow icon="layers" onPress={() => props.onOpenFeature?.("chain-status")} title="链状态" subtitle="高度、最终性、出块状态" value="查看" />
        <ListRow icon="wifi" onPress={() => props.onOpenFeature?.("network-status")} title="网络状态" subtitle="RPC、P2P、转发链路" value="查看" />
        <ListRow icon="share-2" onPress={() => props.onOpenFeature?.("validator-topology")} title="验证者拓扑" subtitle="公网入口与内网验证者" value="查看" />
      </InfoCard>

      <InfoCard title="我的仓位">
        <MetricGrid
          columns={2}
          items={[
            { label: "自质押收益", value: formatGroupedInteger(stakePortfolio.selfRewardLamports), tone: "blue" },
            { label: "委托收益", value: formatGroupedInteger(stakePortfolio.delegatedRewardLamports), tone: "purple" },
            { label: "佣金收益", value: formatGroupedInteger(stakePortfolio.commissionRewardLamports) },
            { label: "冷却中", value: formatGroupedInteger(stakePortfolio.selfUnlockingLamports + stakePortfolio.delegatedUnlockingLamports) }
          ]}
        />
      </InfoCard>

      <InfoCard title="委托设置" subtitle="推荐验证者已自动选择，可在下方切换。">
        <ProField keyboardType="number-pad" label="委托数量 lamports" onChangeText={setDelegateLamports} placeholder="10000000" value={delegateLamports} />
        <InfoRows
          rows={[
            { label: "当前验证者", value: selectedValidator ? formatShortValue(selectedValidator.accountAddress, 10, 10) : "--", copyable: Boolean(selectedValidator) },
            { label: "状态", value: selectedValidator?.connected ? "active / 在线" : "等待选择" },
            { label: "佣金", value: selectedValidator ? `${selectedValidator.commissionBps / 100}%` : "--" },
            { label: "总权重", value: formatGroupedInteger(selectedValidator?.stakeLamports) }
          ]}
        />
        <ProButton disabled={!selectedValidator} loading={props.busyScope === "validator"} onPress={confirmDelegateStake} title="确认委托" />
      </InfoCard>

      <InfoCard title="验证者列表" subtitle="点击验证者后可作为委托目标。">
        <FilterChips
          activeKey={activeValidatorFilter}
          items={[
            { key: "all", label: "全部" },
            { key: "online", label: "在线" },
            { key: "recommended", label: "推荐" }
          ]}
          onChange={setActiveValidatorFilter}
        />
        {visibleValidatorRows.slice(0, 6).map((row) => (
          <ListRow
            badge={row.connected ? "在线" : "离线"}
            key={row.validatorId}
            icon="server"
            meta={`Peer ${formatShortValue(row.peerId, 8, 8)}`}
            onPress={() => setSelectedValidatorAddress(row.accountAddress)}
            subtitle={`${row.chainStatus} · 权重 ${formatGroupedInteger(row.stakeLamports)} · 委托 ${formatGroupedInteger(row.delegatedLamports)}`}
            title={formatShortValue(row.accountAddress, 10, 10)}
            value={row.accountAddress === recommendedValidatorAddress ? "推荐" : `${row.commissionBps / 100}%`}
          />
        ))}
      </InfoCard>

      <InfoCard title="网络状态">
        <InfoRows
          rows={[
            { label: "公网 RPC", value: formatRpcEndpoint(props.rpcUrl) },
            { label: "Relay", value: props.nodeStatus?.rpc_forwarding ? "转发正常" : "节点查询中" },
            { label: "Known Peers", value: formatGroupedInteger(props.nodeStatus?.known_peer_count) },
            { label: "安全会话", value: props.nodeStatus?.p2p_secure_session ? "开启" : "未知" }
          ]}
        />
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <ProButton onPress={props.onUsePublicRpc} title="公网节点" tone="outline" />
          </View>
          <View style={styles.buttonCell}>
            <ProButton onPress={props.onUseLocalRpc} title="本地节点" tone="outline" />
          </View>
        </View>
        <ListRow icon="server" onPress={() => props.onOpenFeature?.("rpc-node-detail")} title="RPC 节点详情" subtitle="公网入口节点、relay 和安全边界" value="详情" />
      </InfoCard>

      <InfoCard title="本地验证者">
        <InfoRows
          rows={[
            { label: "节点名", value: props.localValidatorIdentity?.node_name ?? "--" },
            { label: "注册状态", value: props.localValidatorIdentity?.registered ? "已注册" : "未注册" },
            { label: "建议质押", value: formatGroupedInteger(props.localValidatorIdentity?.recommended_stake_lamports) },
            { label: "诊断", value: props.nodeDiagnosticsMessage || "等待检测" }
          ]}
        />
        <ProField keyboardType="number-pad" label="自质押 lamports" onChangeText={setRegisterLamports} placeholder="10000000" value={registerLamports} />
        <ProButton loading={props.isBusy} onPress={confirmRegisterValidator} title="注册 / 追加本地验证者" tone="outline" />
      </InfoCard>
      </ProScreen>

      <ProConfirmModal
        confirmTitle="签名委托"
        loading={props.busyScope === "validator"}
        onCancel={() => setDelegateConfirmVisible(false)}
        onConfirm={submitConfirmedDelegate}
        rows={[
          { label: "验证者", value: selectedValidator ? formatShortValue(selectedValidator.accountAddress, 10, 10) : "--", copyable: Boolean(selectedValidator) },
          { label: "数量", value: `${delegateLamports.trim()} lamports` },
          { label: "佣金", value: selectedValidator ? `${selectedValidator.commissionBps / 100}%` : "--" },
          { label: "收益", value: "链上会计独立记录" }
        ]}
        subtitle="确认后钱包会本地签名委托交易，并通过公网 RPC 广播。"
        title="确认委托质押"
        visible={delegateConfirmVisible}
      />

      <ProConfirmModal
        confirmTitle="注册验证者"
        loading={props.isBusy}
        onCancel={() => setRegisterConfirmVisible(false)}
        onConfirm={submitConfirmedRegister}
        rows={[
          { label: "账户", value: formatShortValue(props.currentAccountAddress, 10, 10), copyable: true },
          { label: "自质押", value: `${registerLamports.trim()} lamports` },
          { label: "节点", value: props.localValidatorIdentity?.node_name ?? "--" },
          { label: "安全", value: "私钥本地签名" }
        ]}
        subtitle="本地验证者注册属于 DPoS 管理交易，确认后会提交链上状态。"
        title="注册本地验证者"
        visible={registerConfirmVisible}
      />
    </>
  );
}

function selectRecommendedValidatorAddress(rows: readonly ValidatorTopologyRow[]): string {
  const connectedValidator = rows.find((row) => row.connected);
  if (connectedValidator) {
    return connectedValidator.accountAddress;
  }
  return rows[0]?.accountAddress ?? "";
}

const styles = StyleSheet.create({
  buttonRow: {
    flexDirection: "row",
    gap: 12
  },
  buttonCell: {
    flex: 1
  }
});
