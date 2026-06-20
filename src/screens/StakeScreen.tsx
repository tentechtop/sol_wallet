import React, { useEffect, useMemo, useState } from "react";
import { Alert, StyleSheet, View } from "react-native";
import type { PeerNetworkResult, ValidatorSetResult } from "../api/jsonRpcClient";
import {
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
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import {
  buildValidatorTopologyRows,
  filterStakeEligibleValidatorRows,
  type ValidatorTopologyRow
} from "../utils/nodeTopology";
import { buildStakePortfolio } from "../utils/stakePortfolio";

type StakeScreenProps = {
  readonly balance: bigint | null;
  readonly busyScope: string;
  readonly currentAccountAddress: string;
  readonly peerNetwork: PeerNetworkResult | null;
  readonly validatorSet: ValidatorSetResult;
  readonly onClose: () => void;
  readonly onRefresh: (silent?: boolean) => Promise<void>;
  readonly onStakeValidator: (validatorAddress: string, lamports: string) => Promise<void>;
};

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function StakeScreen(props: StakeScreenProps): React.JSX.Element {
  const [delegateLamports, setDelegateLamports] = useState("10000000");
  const [selectedValidatorAddress, setSelectedValidatorAddress] = useState("");
  const [quickPercent, setQuickPercent] = useState("custom");
  const [confirmModalVisible, setConfirmModalVisible] = useState(false);
  const validatorRows = useMemo(
    () => buildValidatorTopologyRows(props.validatorSet.validators, props.peerNetwork),
    [props.peerNetwork, props.validatorSet.validators]
  );
  const stakeEligibleRows = useMemo(() => filterStakeEligibleValidatorRows(validatorRows), [validatorRows]);
  const recommendedValidatorAddress = useMemo(() => selectRecommendedValidatorAddress(stakeEligibleRows), [stakeEligibleRows]);
  const selectedValidator = useMemo(
    () => stakeEligibleRows.find((row) => row.accountAddress === selectedValidatorAddress) ?? null,
    [selectedValidatorAddress, stakeEligibleRows]
  );
  const stakePortfolio = useMemo(
    () => buildStakePortfolio(props.validatorSet.validators, props.currentAccountAddress),
    [props.currentAccountAddress, props.validatorSet.validators]
  );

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

  function confirmStake(): void {
    const lamportsText = delegateLamports.trim();
    if (!selectedValidator) {
      Alert.alert("请选择验证者", "当前没有可委托的验证者。");
      return;
    }
    if (!/^\d+$/.test(lamportsText) || BigInt(lamportsText) <= 0n) {
      Alert.alert("质押数量无效", "请输入大于 0 的 lamports 数量。");
      return;
    }
    setConfirmModalVisible(true);
  }

  function submitConfirmedStake(): void {
    if (!selectedValidator) {
      setConfirmModalVisible(false);
      return;
    }
    setConfirmModalVisible(false);
    void props.onStakeValidator(selectedValidator.accountAddress, delegateLamports.trim());
  }

  return (
    <>
      <ProScreen>
        <ProTopBar activeSegment="assets" />

      <HologramCard>
        <InfoRows
          dark
          rows={[
            { label: "验证者", value: selectedValidator ? formatShortValue(selectedValidator.accountAddress, 10, 10) : "--", copyable: Boolean(selectedValidator) },
            { label: "状态", value: selectedValidator?.connected ? "active / 在线" : "等待选择" },
            { label: "佣金", value: selectedValidator ? `${selectedValidator.commissionBps / 100}%` : "--" }
          ]}
        />
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "总权重", value: formatGroupedInteger(selectedValidator?.stakeLamports) },
            { label: "自质押", value: formatGroupedInteger(selectedValidator?.selfStakeLamports) },
            { label: "委托", value: formatGroupedInteger(selectedValidator?.delegatedLamports) }
          ]}
        />
      </HologramCard>

      <InfoCard title="我的仓位" right={<StatusPill label="本地签名" tone="blue" />}>
        <MetricGrid
          columns={2}
          items={[
            { label: "已委托", value: formatGroupedInteger(stakePortfolio.delegatedTotalLamports), tone: "purple" },
            { label: "待领取委托收益", value: formatGroupedInteger(stakePortfolio.delegatedRewardLamports), tone: "blue" },
            { label: "冷却中", value: formatGroupedInteger(stakePortfolio.delegatedUnlockingLamports) },
            { label: "可用余额", value: formatGroupedInteger(props.balance?.toString()) }
          ]}
        />
      </InfoCard>

      <InfoCard title="委托设置" subtitle="选择验证者并提交委托，钱包本地签名后广播。">
        <ProField keyboardType="number-pad" label="委托数量 lamports" onChangeText={setDelegateLamports} placeholder="10000000" value={delegateLamports} />
        <FilterChips
          activeKey={quickPercent}
          items={[
            { key: "25", label: "25%" },
            { key: "50", label: "50%" },
            { key: "75", label: "75%" },
            { key: "all", label: "全部" },
            { key: "custom", label: "自定义" }
          ]}
          onChange={setQuickPercent}
        />
        <InfoRows
          rows={[
            { label: "预计份额", value: delegateLamports || "--" },
            { label: "预计收益", value: "按链上实际分配" },
            { label: "解除锁定", value: "需等待锁定期" }
          ]}
        />
        <ProButton disabled={!selectedValidator} loading={props.busyScope === "validator"} onPress={confirmStake} title="确认委托" />
      </InfoCard>

      <InfoCard title="选择验证者" subtitle="优先展示在线、活跃、权重更高的验证者。">
        {stakeEligibleRows.slice(0, 6).map((row) => (
          <ListRow
            badge={row.connected ? "在线" : "离线"}
            key={row.validatorId}
            icon="server"
            meta={`收益 ${formatGroupedInteger(row.rewardLamports)} · 投票 ${formatGroupedInteger(row.voteCredits)}`}
            onPress={() => setSelectedValidatorAddress(row.accountAddress)}
            subtitle={`${row.chainStatus} · 权重 ${formatGroupedInteger(row.stakeLamports)} · 委托人 ${formatGroupedInteger(row.delegatorCount)}`}
            title={formatShortValue(row.accountAddress, 10, 10)}
            value={row.accountAddress === recommendedValidatorAddress ? "推荐" : `${row.commissionBps / 100}%`}
          />
        ))}
      </InfoCard>

        <View style={styles.closeWrap}>
          <ProButton onPress={props.onClose} title="返回资产" tone="outline" />
        </View>
      </ProScreen>

      <ProConfirmModal
        confirmTitle="签名委托"
        loading={props.busyScope === "validator"}
        onCancel={() => setConfirmModalVisible(false)}
        onConfirm={submitConfirmedStake}
        rows={[
          { label: "验证者", value: selectedValidator ? formatShortValue(selectedValidator.accountAddress, 10, 10) : "--", copyable: Boolean(selectedValidator) },
          { label: "数量", value: `${delegateLamports.trim()} lamports` },
          { label: "佣金", value: selectedValidator ? `${selectedValidator.commissionBps / 100}%` : "--" },
          { label: "收益", value: "按链上实际分配" }
        ]}
        subtitle="委托交易会由钱包本地签名，验证者不会接触你的私钥。"
        title="确认委托质押"
        visible={confirmModalVisible}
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
  closeWrap: {
    paddingBottom: 6
  }
});
