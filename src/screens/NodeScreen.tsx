import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { MaterialCommunityIcons } from "@expo/vector-icons";
import type {
  HealthResult,
  LocalValidatorIdentityResult,
  NodeStatusResult,
  PeerNetworkResult,
  ValidatorSetResult
} from "../api/jsonRpcClient";
import { PUBLIC_VALIDATOR_RPC_URL } from "../config/rpc";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import {
  buildValidatorTopologyRows,
  filterStakeEligibleValidatorRows,
  summarizeValidatorTopology,
  type ValidatorTopologyRow
} from "../utils/nodeTopology";
import { buildStakePortfolio } from "../utils/stakePortfolio";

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
  readonly onStakeValidator: (validatorAddress: string, lamports: string) => Promise<void>;
  readonly onUsePublicRpc: () => void;
  readonly onUseLocalRpc: () => void;
};

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function NodeScreen(props: NodeScreenProps): React.JSX.Element {
  const [stakeLamports, setStakeLamports] = useState("10000000");
  const [delegateLamports, setDelegateLamports] = useState("10000000");
  const [selectedValidatorAddress, setSelectedValidatorAddress] = useState("");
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
  const visibleValidatorChoices = useMemo(() => stakeEligibleRows.slice(0, 3), [stakeEligibleRows]);
  const stakePortfolio = useMemo(
    () => buildStakePortfolio(props.validatorSet.validators, props.currentAccountAddress),
    [props.currentAccountAddress, props.validatorSet.validators]
  );
  const hasStakePortfolio = stakePortfolio.selfPositions.length > 0 || stakePortfolio.delegatedPositions.length > 0;
  const localValidatorIdentity = props.localValidatorIdentity;
  const localValidatorRegistered = localValidatorIdentity?.registered === true;
  const localValidatorStakerAddress = localValidatorRegistered ? localValidatorIdentity.staker_address : "";
  const currentWalletIsValidatorStaker = Boolean(
    localValidatorStakerAddress && localValidatorStakerAddress === props.currentAccountAddress
  );
  const publicRpcGateway = isPublicRpcGatewayStatus(props.nodeStatus) || isRemoteRpcEndpoint(props.rpcUrl);
  const showAdvancedTopology = !publicRpcGateway;
  const gatewayModeText = publicRpcGateway ? "公网 RPC 入口" : formatGatewayMode(props.nodeStatus);
  const gatewayRelayText = formatGatewayRelayStatus(props.nodeStatus, topologySummary.connectedCount, publicRpcGateway);
  const currentNodeCanValidate = isCurrentNodeValidatorCapable(props.nodeStatus);
  const canRegisterLocalValidator = currentNodeCanValidate && Boolean(localValidatorIdentity && !localValidatorIdentity.registered);
  const canAppendLocalValidatorStake = currentNodeCanValidate && Boolean(localValidatorIdentity && localValidatorRegistered && currentWalletIsValidatorStaker);
  const validatorOperationMessage = validatorOperationHint(localValidatorIdentity, props.currentAccountAddress, currentNodeCanValidate);

  useEffect(() => {
    void props.onRefresh(true);
    const timer = setInterval(() => {
      void props.onRefresh(true);
    }, AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [props.onRefresh]);

  useEffect(() => {
    const recommendedStakeLamports = props.localValidatorIdentity?.recommended_stake_lamports;
    if (recommendedStakeLamports && recommendedStakeLamports > 0) {
      setStakeLamports(String(recommendedStakeLamports));
    }
  }, [props.localValidatorIdentity?.recommended_stake_lamports]);

  useEffect(() => {
    if (stakeEligibleRows.length === 0) {
      if (selectedValidatorAddress) {
        setSelectedValidatorAddress("");
      }
      return;
    }
    if (selectedValidatorAddress && stakeEligibleRows.some((row) => row.accountAddress === selectedValidatorAddress)) {
      return;
    }
    setSelectedValidatorAddress(recommendedValidatorAddress || stakeEligibleRows[0]?.accountAddress || "");
  }, [recommendedValidatorAddress, selectedValidatorAddress, stakeEligibleRows]);

  function confirmDelegateStake(): void {
    if (!selectedValidator) {
      Alert.alert("请选择验证者", "当前没有可委托的验证者。");
      return;
    }
    Alert.alert("确认委托质押", `验证者: ${formatShortValue(selectedValidator.accountAddress, 10, 10)}\n金额: ${delegateLamports.trim()} lamports`, [
      { text: "取消", style: "cancel" },
      {
        text: "确认委托",
        onPress: () => void props.onStakeValidator(selectedValidator.accountAddress, delegateLamports)
      }
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroTitleRow}>
            <View style={styles.heroIcon}>
              <MaterialCommunityIcons color={appTheme.colors.textOnDark} name="access-point-network" size={24} />
            </View>
            <View style={styles.heroTextGroup}>
              <Text style={styles.heroTitle}>DPoS</Text>
              <Text style={styles.heroSubtitle}>公网入口提交委托，验证者网络后台转发。</Text>
            </View>
          </View>
          <MetaBadge active={props.health?.ok === true} label={props.health?.ok ? "正常" : "检测中"} tone={props.health?.ok ? "success" : "muted"} />
        </View>
        <View style={styles.heroMetricGrid}>
          <HeroMetric label="我的质押" value={formatGroupedInteger(stakePortfolio.totalStakeLamports)} />
          <HeroMetric label="我的收益" value={formatGroupedInteger(stakePortfolio.totalRewardLamports)} />
          <HeroMetric label="可用余额" value={formatGroupedInteger(props.balance?.toString())} />
          <HeroMetric label="已连验证者" value={`${formatGroupedInteger(topologySummary.connectedCount)}/${formatGroupedInteger(topologySummary.totalCount)}`} />
        </View>
      </View>

      <View style={styles.primaryActionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>委托质押</Text>
            <Text style={styles.helperText}>
              {publicRpcGateway
                ? "当前连接公网 RPC 入口；钱包本地签名后提交，入口节点负责广播到验证者。"
                : "当前钱包本地签名，RPC 只接收已签名交易。"}
            </Text>
          </View>
          <View style={styles.epochBadge}>
            <Text style={styles.epochBadgeText}>Epoch {formatGroupedInteger(props.localValidatorIdentity?.current_epoch)}</Text>
          </View>
        </View>

        <View style={styles.dposSummaryGrid}>
          <InfoLine label="可用余额" value={`${formatGroupedInteger(props.balance?.toString())} lamports`} />
          <InfoLine label="验证者数量" value={formatGroupedInteger(topologySummary.totalCount)} />
          <InfoLine label="已连接" value={formatGroupedInteger(topologySummary.connectedCount)} />
          <InfoLine label="推荐验证者" value={selectedValidator ? formatShortValue(selectedValidator.accountAddress, 7, 7) : "--"} />
        </View>

        <FormField
          label="委托数量 lamports"
          onChangeText={setDelegateLamports}
          placeholder="10000000"
          value={delegateLamports}
        />

        <View style={styles.selectedValidatorCard}>
          <View style={styles.selectedValidatorHeader}>
            <Text style={styles.selectedValidatorLabel}>当前选择</Text>
            {selectedValidator ? (
              <MetaBadge active={selectedValidator.connected} label={selectedValidator.connected ? "在线" : "未连接"} tone={selectedValidator.connected ? "success" : "muted"} />
            ) : null}
          </View>
          <Text selectable style={styles.selectedValidatorTitle}>
            {selectedValidator?.accountAddress ?? "--"}
          </Text>
          <Text style={styles.selectedValidatorMeta}>
            {selectedValidator
              ? `${selectedValidator.chainStatus} · 总权重 ${formatGroupedInteger(selectedValidator.stakeLamports)} · 委托 ${formatGroupedInteger(selectedValidator.delegatedLamports)} · 佣金 ${selectedValidator.commissionBps / 100}%`
              : "暂无可用验证者"}
          </Text>
          {selectedValidator ? (
            <Text style={styles.selectedValidatorMeta}>
              累计收益 {formatGroupedInteger(selectedValidator.rewardLamports)} · 投票积分 {formatGroupedInteger(selectedValidator.voteCredits)} · 上次奖励 slot {formatGroupedInteger(selectedValidator.lastRewardedSlot)}
            </Text>
          ) : null}
        </View>

        <PrimaryButton
          disabled={!selectedValidator}
          loading={props.busyScope === "validator"}
          onPress={confirmDelegateStake}
          title="委托质押"
        />

        {visibleValidatorChoices.length === 0 ? (
          <Text style={styles.helperText}>暂无验证者数据</Text>
        ) : (
          <View style={styles.quickValidatorList}>
            {visibleValidatorChoices.map((row) => (
              <Pressable
                key={row.validatorId}
                onPress={() => setSelectedValidatorAddress(row.accountAddress)}
                style={({ pressed }) => [
                  styles.quickValidatorRow,
                  row.accountAddress === selectedValidatorAddress && styles.quickValidatorRowSelected,
                  pressed && styles.quickValidatorRowPressed
                ]}
              >
                <View style={styles.quickValidatorMain}>
                  <Text style={styles.quickValidatorTitle}>{formatShortValue(row.accountAddress, 10, 10)}</Text>
                  <Text style={styles.quickValidatorMeta}>
                    {row.chainStatus} · 总权重 {formatGroupedInteger(row.stakeLamports)} · 委托 {formatGroupedInteger(row.delegatedLamports)} · {formatGroupedInteger(row.delegatorCount)} 人
                  </Text>
                  <Text style={styles.quickValidatorMeta}>
                    收益 {formatGroupedInteger(row.rewardLamports)} · 投票 {formatGroupedInteger(row.voteCredits)}
                  </Text>
                </View>
                <View style={styles.quickValidatorBadges}>
                  <MetaBadge active={row.connected} label={row.connected ? "在线" : "离线"} tone={row.connected ? "success" : "muted"} />
                  {row.accountAddress === recommendedValidatorAddress ? <MetaBadge active label="推荐" tone="success" /> : null}
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>我的质押</Text>
        <Text style={styles.helperText}>
          当前账户 {props.currentAccountAddress ? formatShortValue(props.currentAccountAddress, 8, 8) : "--"} 的自质押、委托质押和链上累计收益。
        </Text>
        <View style={styles.dposSummaryGrid}>
          <InfoLine label="总质押" value={`${formatGroupedInteger(stakePortfolio.totalStakeLamports)} lamports`} />
          <InfoLine label="总收益" value={`${formatGroupedInteger(stakePortfolio.totalRewardLamports)} lamports`} />
          <InfoLine label="自质押" value={formatGroupedInteger(stakePortfolio.selfTotalLamports)} />
          <InfoLine label="自质押收益" value={formatGroupedInteger(stakePortfolio.selfRewardLamports)} />
          <InfoLine label="佣金收益" value={formatGroupedInteger(stakePortfolio.commissionRewardLamports)} />
          <InfoLine label="委托质押" value={formatGroupedInteger(stakePortfolio.delegatedTotalLamports)} />
          <InfoLine label="委托收益" value={formatGroupedInteger(stakePortfolio.delegatedRewardLamports)} />
        </View>
        {!hasStakePortfolio ? (
          <Text style={styles.helperText}>当前账户暂无链上自质押或委托质押记录。</Text>
        ) : null}
        {stakePortfolio.selfPositions.length > 0 ? (
          <View style={styles.stakePositionGroup}>
            <Text style={styles.stakePositionGroupTitle}>自质押验证者</Text>
            {stakePortfolio.selfPositions.map((position) => (
              <View key={`self-${position.validatorId}`} style={styles.validatorRow}>
                <Text style={styles.validatorTitle}>{formatShortValue(position.validatorAddress, 10, 10)}</Text>
                <Text style={styles.validatorMeta}>
                  {position.status} · 总质押 {formatGroupedInteger(position.totalLamports)} · active {formatGroupedInteger(position.activeLamports)} · pending {formatGroupedInteger(position.pendingLamports)}
                </Text>
                <Text style={styles.validatorMeta}>
                  自质押收益 {formatGroupedInteger(position.rewardLamports)} · 佣金收益 {formatGroupedInteger(position.commissionRewardLamports)} · 佣金 {position.commissionBps / 100}%
                </Text>
              </View>
            ))}
          </View>
        ) : null}
        {stakePortfolio.delegatedPositions.length > 0 ? (
          <View style={styles.stakePositionGroup}>
            <Text style={styles.stakePositionGroupTitle}>委托质押验证者</Text>
            {stakePortfolio.delegatedPositions.map((position) => (
              <View key={`delegated-${position.validatorId}`} style={styles.validatorRow}>
                <Text style={styles.validatorTitle}>{formatShortValue(position.validatorAddress, 10, 10)}</Text>
                <Text style={styles.validatorMeta}>
                  {position.status} · 委托总额 {formatGroupedInteger(position.totalLamports)} · active {formatGroupedInteger(position.activeLamports)} · pending {formatGroupedInteger(position.pendingLamports)}
                </Text>
                <Text style={styles.validatorMeta}>
                  委托收益 {formatGroupedInteger(position.rewardLamports)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>公网入口</Text>
        <FormField label="RPC 地址" onChangeText={props.onChangeRpcUrl} placeholder={PUBLIC_VALIDATOR_RPC_URL} value={props.rpcUrl} />
        <Text style={styles.helperText}>
          APP 只需要连接公网 RPC。内网验证者通过 P2P 与入口节点相连，手机不需要访问 192.168 地址。
        </Text>
        <InfoLine label="入口模式" value={gatewayModeText} />
        <InfoLine label="转发状态" value={gatewayRelayText} />
        <View style={styles.buttonRow}>
          <View style={styles.buttonCell}>
            <PrimaryButton loading={props.isBusy} onPress={props.onUsePublicRpc} title="使用公网入口" />
          </View>
          <View style={styles.buttonCell}>
            <PrimaryButton loading={props.isBusy} onPress={props.onUseLocalRpc} title="本地开发节点" tone="outline" />
          </View>
        </View>
      </View>

      <PrimaryButton loading={props.isBusy} onPress={() => void props.onRefresh()} title="重新检测" tone="neutral" />

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>入口节点信息</Text>
        <InfoLine label="入口名称" value={props.nodeStatus?.node_name ?? "--"} />
        <InfoLine label="入口 PeerID" selectable value={props.nodeStatus?.peer_id ?? props.peerNetwork?.local_peer_id ?? "--"} />
        <InfoLine label="入口角色" value={gatewayModeText} />
        <InfoLine label="代理状态" value={gatewayRelayText} />
        <InfoLine label="安全会话" value={formatBoolean(props.nodeStatus?.p2p_secure_session)} />
        <InfoLine label="转发目标" value={formatGroupedInteger(props.nodeStatus?.transaction_fast_path.preferred_peer_ids?.length)} />
        <InfoLine label="内存池" value={formatGroupedInteger(props.health?.mempool_size)} />

        {props.nodeDiagnosticsMessage ? (
          <View style={styles.noticeCard}>
            <Text style={styles.noticeText}>{props.nodeDiagnosticsMessage}</Text>
          </View>
        ) : null}
      </View>

      {currentNodeCanValidate ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>成为验证者</Text>
          <Text style={styles.helperText}>
            当前钱包作为 staker 在本地签名注册和质押交易，节点只提供公开验证者身份并广播已签名交易，不接收钱包 seed。
          </Text>
          <InfoLine label="当前钱包 staker" selectable value={props.currentAccountAddress || "--"} />
          <InfoLine label="链上 staker" selectable value={localValidatorStakerAddress || "--"} />
          <InfoLine label="节点注册状态" value={formatLocalValidatorStatus(props.localValidatorIdentity)} />
          <InfoLine label="验证者地址" selectable value={props.localValidatorIdentity?.validator_address ?? "--"} />
          <InfoLine label="Consensus 公钥" selectable value={props.localValidatorIdentity?.consensus_public_key ?? "--"} />
          <InfoLine label="BLS 公钥" selectable value={props.localValidatorIdentity?.bls_public_key ?? "--"} />
          <InfoLine label="P2P PeerID" selectable value={props.localValidatorIdentity?.p2p_peer_id ?? "--"} />
          <InfoLine label="当前 Epoch" value={formatGroupedInteger(props.localValidatorIdentity?.current_epoch)} />
          <View style={styles.stakeGrid}>
            <InfoLine label="active stake" value={formatGroupedInteger(props.localValidatorIdentity?.active_stake_lamports)} />
            <InfoLine label="pending stake" value={formatGroupedInteger(props.localValidatorIdentity?.pending_stake_lamports)} />
            <InfoLine label="effective stake" value={formatGroupedInteger(props.localValidatorIdentity?.effective_stake_lamports)} />
            <InfoLine label="activation epoch" value={formatGroupedInteger(props.localValidatorIdentity?.activation_epoch)} />
          </View>
          <View style={styles.stakeGrid}>
            <InfoLine label="累计收益" value={formatGroupedInteger(props.localValidatorIdentity?.reward_lamports)} />
            <InfoLine label="投票积分" value={formatGroupedInteger(props.localValidatorIdentity?.vote_credits)} />
            <InfoLine label="上次奖励 slot" value={formatGroupedInteger(props.localValidatorIdentity?.last_rewarded_slot)} />
            <InfoLine label="上次奖励 epoch" value={formatGroupedInteger(props.localValidatorIdentity?.last_reward_epoch)} />
          </View>
          <FormField
            label="质押数量 lamports"
            onChangeText={setStakeLamports}
            placeholder="10000000"
            value={stakeLamports}
          />
          <View style={[styles.guidanceCard, !canAppendLocalValidatorStake && localValidatorRegistered && styles.warningGuidanceCard]}>
            <Text style={[styles.guidanceText, !canAppendLocalValidatorStake && localValidatorRegistered && styles.warningGuidanceText]}>
              {validatorOperationMessage}
            </Text>
          </View>
          <View style={styles.buttonRow}>
            <View style={styles.buttonCell}>
              <PrimaryButton
                disabled={!canRegisterLocalValidator}
                loading={props.busyScope === "validator"}
                onPress={() => void props.onRegisterLocalValidator(stakeLamports)}
                title="注册并质押本节点"
              />
            </View>
            <View style={styles.buttonCell}>
              <PrimaryButton
                disabled={!canAppendLocalValidatorStake}
                loading={props.busyScope === "validator"}
                onPress={() => {
                  const validatorAddress = props.localValidatorIdentity?.validator_address ?? "";
                  void props.onStakeValidator(validatorAddress, stakeLamports);
                }}
                title="追加质押"
                tone="outline"
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>验证者运维</Text>
          <Text style={styles.helperText}>
            {publicRpcGateway
              ? "当前连接的是公网 RPC 入口。普通钱包直接在上方委托即可；注册本机验证者需要在运维端连接自己的验证者 RPC。"
              : "当前连接的节点不具备验证者能力。普通钱包可以继续委托，验证者注册需要连接自己的验证者 RPC。"}
          </Text>
          <InfoLine label="当前入口" value={props.rpcUrl || "--"} />
          <InfoLine label="后台验证者" value={`${formatGroupedInteger(topologySummary.connectedCount)} / ${formatGroupedInteger(topologySummary.totalCount)} 已连接`} />
          <InfoLine label="用户操作" value="选择验证者并提交委托，公网入口会广播已签名交易。" />
        </View>
      )}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>验证者网络</Text>
        <Text style={styles.helperText}>
          {publicRpcGateway
            ? `公网入口已代理链上验证者 ${formatGroupedInteger(topologySummary.totalCount)} 个，当前 P2P 已连接 ${formatGroupedInteger(topologySummary.connectedCount)} 个。`
            : `链上验证者 ${formatGroupedInteger(topologySummary.totalCount)} 个，已解析地址 ${formatGroupedInteger(topologySummary.discoveredCount)} 个，当前已连接 ${formatGroupedInteger(topologySummary.connectedCount)} 个。`}
        </Text>
        {validatorRows.length === 0 ? (
          <Text style={styles.helperText}>暂无验证者数据</Text>
        ) : (
          validatorRows.map((row) => (
            <View key={row.validatorId} style={styles.validatorRow}>
              <View style={styles.validatorHeader}>
                <Text style={styles.validatorTitle}>{formatShortValue(row.accountAddress, 10, 10)}</Text>
                <View style={styles.badgeRow}>
                  <MetaBadge active={row.discovered} label={row.discovered ? "已解析" : "未解析"} />
                  <MetaBadge active={row.connected} label={row.connected ? "已连接" : "未连接"} tone={row.connected ? "success" : "muted"} />
                </View>
              </View>
              <Text style={styles.validatorMeta}>
                {row.chainStatus} · 总权重 {formatGroupedInteger(row.stakeLamports)} · 自质押 {formatGroupedInteger(row.selfStakeLamports)} · 委托 {formatGroupedInteger(row.delegatedLamports)}
              </Text>
              <Text style={styles.validatorMeta}>
                委托人数：{formatGroupedInteger(row.delegatorCount)} · 佣金：{row.commissionBps / 100}%
              </Text>
              <Text style={styles.validatorMeta}>
                累计收益：{formatGroupedInteger(row.rewardLamports)} · 投票积分：{formatGroupedInteger(row.voteCredits)} · 上次奖励 slot：{formatGroupedInteger(row.lastRewardedSlot)}
              </Text>
              {showAdvancedTopology ? (
                <>
                  <Text selectable style={styles.validatorText}>PeerID：{row.peerId}</Text>
                  <Text selectable style={styles.validatorText}>账户地址：{row.accountAddress}</Text>
                  <Text selectable style={styles.validatorText}>最佳地址：{row.bestAddress || "--"}</Text>
                  <Text style={styles.validatorMeta}>Peer 角色：{formatPeerRoles(row.peerRole, row.peerRoles)} · 状态：{row.peerStatus}</Text>
                </>
              ) : (
                <Text style={styles.validatorMeta}>公网入口已代理此验证者，APP 不需要访问验证者内网地址。</Text>
              )}
              {row.lastError ? <Text style={styles.validatorError}>最近错误：{row.lastError}</Text> : null}
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}

function HeroMetric(props: {
  readonly label: string;
  readonly value: string;
}): React.JSX.Element {
  return (
    <View style={styles.heroMetric}>
      <Text style={styles.heroMetricLabel}>{props.label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.heroMetricValue}>{props.value}</Text>
    </View>
  );
}

function InfoLine(props: {
  readonly label: string;
  readonly value: string;
  readonly selectable?: boolean;
}): React.JSX.Element {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{props.label}</Text>
      <Text selectable={props.selectable} style={styles.infoValue}>{props.value}</Text>
    </View>
  );
}

function MetaBadge(props: {
  readonly label: string;
  readonly active: boolean;
  readonly tone?: "success" | "muted";
}): React.JSX.Element {
  const tone = props.tone ?? "muted";
  const style = props.active && tone === "success" ? styles.successBadge : styles.mutedBadge;
  const textStyle = props.active && tone === "success" ? styles.successBadgeText : styles.mutedBadgeText;
  return (
    <View style={[styles.metaBadge, style]}>
      <Text style={[styles.metaBadgeText, textStyle]}>{props.label}</Text>
    </View>
  );
}

function formatGatewayMode(status: NodeStatusResult | null): string {
  if (!status) {
    return "--";
  }
  if (isPublicRpcGatewayStatus(status)) {
    return "公网 RPC 入口";
  }
  if (isCurrentNodeValidatorCapable(status)) {
    return "验证者节点";
  }
  const visibleRoles = status.node_roles?.map((role) => role.trim()).filter((role) => role.length > 0) ?? [];
  if (visibleRoles.length > 0) {
    return Array.from(new Set(visibleRoles)).join(", ");
  }
  return status.node_role || status.node_mode || "普通节点";
}

function formatGatewayRelayStatus(
  status: NodeStatusResult | null,
  connectedValidatorCount: number,
  publicRpcGateway: boolean
): string {
  if (publicRpcGateway) {
    if (status?.rpc_forwarding === false) {
      return "未开启";
    }
    if (connectedValidatorCount > 0) {
      return `已代理 ${formatGroupedInteger(connectedValidatorCount)} 个验证者`;
    }
    if (!status) {
      return "等待入口状态";
    }
    return "等待验证者连接";
  }
  if (!status) {
    return "--";
  }
  if (isCurrentNodeValidatorCapable(status)) {
    return "验证者节点本机处理";
  }
  return "普通节点转发";
}

function formatLocalValidatorStatus(identity: LocalValidatorIdentityResult | null): string {
  if (!identity) {
    return "未读取";
  }
  const registeredText = identity.registered ? "已注册" : "未注册";
  return `${registeredText} · ${identity.status || "--"}`;
}

function formatBoolean(value: boolean | undefined): string {
  if (value === undefined) {
    return "--";
  }
  return value ? "开启" : "关闭";
}

function validatorOperationHint(
  identity: LocalValidatorIdentityResult | null,
  currentAccountAddress: string,
  currentNodeCanValidate: boolean
): string {
  if (!currentNodeCanValidate) {
    return "当前连接的是 RPC 入口节点，只负责发现和转发，不持有验证者身份，不能注册或追加本节点质押。";
  }
  if (!identity) {
    return "还没有读取到本节点验证者身份，请先刷新节点状态。";
  }
  if (!identity.registered) {
    return "当前节点尚未注册。确认 RPC 连接的是你要运行的节点后，点击“注册并质押本节点”；质押会先进入 pending stake，下个 epoch 生效。";
  }
  if (identity.staker_address === currentAccountAddress) {
    return "当前钱包就是这个验证者的链上 staker，可以追加质押；追加金额会进入 pending stake，下个 epoch 生效。";
  }
  return `当前节点已注册，但链上 staker 是 ${formatShortValue(identity.staker_address, 8, 8)}。请切换到该 staker 钱包后再追加本节点质押，或在上方直接委托给任意验证者。`;
}

function isCurrentNodeValidatorCapable(status: NodeStatusResult | null): boolean {
  if (!status) {
    return false;
  }
  if (status.validator_enabled === false || status.consensus_enabled === false) {
    return false;
  }
  const nodeMode = normalizeRole(status.node_mode ?? "");
  const nodeRole = normalizeRole(status.node_role ?? "");
  if (nodeMode === "rpcnode" || nodeRole === "public_rpc" || nodeRole === "rpc") {
    return false;
  }
  if ((status.node_capabilities ?? 0) & 4) {
    return true;
  }
  return (status.node_roles ?? []).some((role) => normalizeRole(role) === "validator");
}

function isPublicRpcGatewayStatus(status: NodeStatusResult | null): boolean {
  if (!status) {
    return false;
  }
  const nodeMode = normalizeRole(status.node_mode ?? "");
  const nodeRole = normalizeRole(status.node_role ?? "");
  if (nodeMode === "rpcnode" || nodeRole === "public_rpc" || nodeRole === "rpc") {
    return true;
  }
  return (status.node_roles ?? []).some((role) => {
    const normalizedRole = normalizeRole(role);
    return normalizedRole === "public_rpc" || normalizedRole === "rpc";
  });
}

function isRemoteRpcEndpoint(rpcUrl: string): boolean {
  try {
    const hostname = new URL(rpcUrl).hostname.toLowerCase().replace(/^\[|\]$/g, "");
    return hostname !== "" && hostname !== "localhost" && hostname !== "127.0.0.1" && hostname !== "::1";
  } catch {
    return false;
  }
}

function normalizeRole(value: string): string {
  return value.trim().toLowerCase().replaceAll("-", "_");
}

function formatPeerRoles(role: string, roles: readonly string[]): string {
  const visibleRoles = roles.map((item) => item.trim()).filter((item) => item.length > 0);
  if (visibleRoles.length === 0) {
    return role || "unknown";
  }
  return Array.from(new Set(visibleRoles)).join(", ");
}

function selectRecommendedValidatorAddress(rows: readonly ValidatorTopologyRow[]): string {
  const connectedActiveValidator = rows.find((row) => row.connected && isActiveValidatorStatus(row.chainStatus));
  if (connectedActiveValidator) {
    return connectedActiveValidator.accountAddress;
  }
  const connectedValidator = rows.find((row) => row.connected);
  if (connectedValidator) {
    return connectedValidator.accountAddress;
  }
  return rows[0]?.accountAddress ?? "";
}

function isActiveValidatorStatus(status: string): boolean {
  const normalizedStatus = status.trim().toLowerCase();
  return normalizedStatus === "active" || normalizedStatus === "activated" || normalizedStatus === "registered";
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
    gap: 14,
    padding: 16
  },
  heroTopRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  heroTitleRow: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 12
  },
  heroIcon: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.tile,
    borderWidth: 1,
    height: 48,
    justifyContent: "center",
    width: 48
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
  heroMetricGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8
  },
  heroMetric: {
    backgroundColor: "#14171b",
    borderColor: "#2a2e35",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexBasis: "48%",
    flexGrow: 1,
    gap: 4,
    minWidth: 130,
    padding: 10
  },
  heroMetricLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 11,
    fontWeight: "700"
  },
  heroMetricValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800"
  },
  primaryActionCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 12,
    padding: 16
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
  epochBadge: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#d7e4ff",
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  epochBadgeText: {
    color: appTheme.colors.blueText,
    fontSize: 12,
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
  stakeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  dposSummaryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  stakePositionGroup: {
    gap: 10
  },
  stakePositionGroupTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800"
  },
  selectedValidatorCard: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 14
  },
  selectedValidatorHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  selectedValidatorLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12,
    fontWeight: "800"
  },
  selectedValidatorTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 21
  },
  selectedValidatorMeta: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 13
  },
  quickValidatorList: {
    gap: 10
  },
  quickValidatorRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 14
  },
  quickValidatorRowSelected: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#cfe0ff"
  },
  quickValidatorRowPressed: {
    opacity: 0.76
  },
  quickValidatorMain: {
    flex: 1,
    gap: 4
  },
  quickValidatorTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800"
  },
  quickValidatorMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  quickValidatorBadges: {
    alignItems: "flex-end",
    gap: 6
  },
  guidanceCard: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#d7e4ff",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    padding: 14
  },
  warningGuidanceCard: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f4d9d4"
  },
  guidanceText: {
    color: appTheme.colors.blueText,
    fontSize: 13,
    lineHeight: 20
  },
  warningGuidanceText: {
    color: appTheme.colors.redText
  },
  infoRow: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 6,
    padding: 14
  },
  infoLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700"
  },
  infoValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 14,
    lineHeight: 20
  },
  noticeCard: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f4d9d4",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    padding: 14
  },
  noticeText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    lineHeight: 20
  },
  validatorRow: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 14
  },
  validatorHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8,
    justifyContent: "space-between"
  },
  validatorTitle: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 16,
    fontWeight: "700"
  },
  badgeRow: {
    flexDirection: "row",
    gap: 6
  },
  metaBadge: {
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  metaBadgeText: {
    fontSize: 12,
    fontWeight: "700"
  },
  successBadge: {
    backgroundColor: appTheme.colors.greenSoft
  },
  successBadgeText: {
    color: appTheme.colors.greenText
  },
  mutedBadge: {
    backgroundColor: appTheme.colors.surface
  },
  mutedBadgeText: {
    color: appTheme.colors.textSecondary
  },
  validatorMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  validatorText: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 19
  },
  validatorError: {
    color: appTheme.colors.redText,
    fontSize: 12,
    lineHeight: 18
  }
});
