import React, { useEffect, useMemo, useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import type { PeerNetworkResult, ValidatorSetResult } from "../api/jsonRpcClient";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { appTheme, surfaceShadow } from "../theme/appTheme";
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
  const validatorRows = useMemo(
    () => buildValidatorTopologyRows(props.validatorSet.validators, props.peerNetwork),
    [props.peerNetwork, props.validatorSet.validators]
  );
  const stakeEligibleRows = useMemo(() => filterStakeEligibleValidatorRows(validatorRows), [validatorRows]);
  const recommendedValidatorAddress = useMemo(
    () => selectRecommendedValidatorAddress(stakeEligibleRows),
    [stakeEligibleRows]
  );
  const selectedValidator = useMemo(
    () => stakeEligibleRows.find((row) => row.accountAddress === selectedValidatorAddress) ?? null,
    [selectedValidatorAddress, stakeEligibleRows]
  );
  const visibleValidatorRows = useMemo(() => stakeEligibleRows.slice(0, 4), [stakeEligibleRows]);
  const stakePortfolio = useMemo(
    () => buildStakePortfolio(props.validatorSet.validators, props.currentAccountAddress),
    [props.currentAccountAddress, props.validatorSet.validators]
  );

  useEffect(() => {
    void props.onRefresh(true);
    const timer = setInterval(() => {
      void props.onRefresh(true);
    }, AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [props.onRefresh]);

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
    Alert.alert("确认质押", `验证者: ${formatShortValue(selectedValidator.accountAddress, 10, 10)}\n数量: ${lamportsText} lamports`, [
      { text: "取消", style: "cancel" },
      {
        text: "确认",
        onPress: () => void props.onStakeValidator(selectedValidator.accountAddress, lamportsText)
      }
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroAccentRow}>
          <View style={styles.heroAccentBlue} />
          <View style={styles.heroAccentPurple} />
        </View>
        <View style={styles.heroHeader}>
          <Pressable onPress={props.onClose} style={({ pressed }) => [styles.backButton, pressed && styles.pressed]}>
            <Feather color={appTheme.colors.textOnDark} name="arrow-left" size={20} />
          </Pressable>
          <View style={styles.heroTextGroup}>
            <Text style={styles.heroTitle}>质押</Text>
            <Text style={styles.heroSubtitle}>选择验证者并提交委托，钱包本地签名后广播。</Text>
          </View>
        </View>
        <View style={styles.metricRow}>
          <HeroMetric label="可用余额" value={formatGroupedInteger(props.balance?.toString())} />
          <HeroMetric label="我的质押" value={formatGroupedInteger(stakePortfolio.totalStakeLamports)} />
          <HeroMetric label="累计收益" value={formatGroupedInteger(stakePortfolio.totalRewardLamports)} />
        </View>
      </View>

      <View style={styles.actionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>委托设置</Text>
            <Text style={styles.helperText}>推荐验证者已自动选择，可在下方切换。</Text>
          </View>
          <View style={styles.countPill}>
            <Text style={styles.countPillText}>{formatGroupedInteger(stakeEligibleRows.length)} 个可选</Text>
          </View>
        </View>

        <FormField
          keyboardType="number-pad"
          label="质押数量"
          onChangeText={setDelegateLamports}
          placeholder="10000000"
          value={delegateLamports}
        />

        <View style={styles.selectedCard}>
          <View style={styles.selectedHeader}>
            <Text style={styles.selectedLabel}>当前验证者</Text>
            <StatusPill connected={selectedValidator?.connected === true} />
          </View>
          <Text selectable style={styles.selectedAddress}>{selectedValidator?.accountAddress ?? "--"}</Text>
          <Text style={styles.selectedMeta}>
            {selectedValidator
              ? `总权重 ${formatGroupedInteger(selectedValidator.stakeLamports)} · 委托 ${formatGroupedInteger(selectedValidator.delegatedLamports)} · 佣金 ${selectedValidator.commissionBps / 100}%`
              : "暂无可用验证者"}
          </Text>
        </View>

        <PrimaryButton
          disabled={!selectedValidator}
          loading={props.busyScope === "validator"}
          onPress={confirmStake}
          title="确认质押"
        />
      </View>

      <View style={styles.sectionCard}>
        <View style={styles.sectionHeaderRow}>
          <View style={styles.sectionHeaderText}>
            <Text style={styles.sectionTitle}>选择验证者</Text>
            <Text style={styles.helperText}>优先展示在线、活跃、权重更高的验证者。</Text>
          </View>
        </View>
        {visibleValidatorRows.length === 0 ? (
          <Text style={styles.emptyText}>暂无可质押验证者</Text>
        ) : (
          visibleValidatorRows.map((row) => (
            <Pressable
              key={row.validatorId}
              onPress={() => setSelectedValidatorAddress(row.accountAddress)}
              style={({ pressed }) => [
                styles.validatorRow,
                row.accountAddress === selectedValidatorAddress && styles.validatorRowSelected,
                pressed && styles.pressed
              ]}
            >
              <View style={styles.validatorMain}>
                <Text style={styles.validatorTitle}>{formatShortValue(row.accountAddress, 10, 10)}</Text>
                <Text style={styles.validatorMeta}>
                  {row.chainStatus} · 权重 {formatGroupedInteger(row.stakeLamports)} · 委托人 {formatGroupedInteger(row.delegatorCount)}
                </Text>
                <Text style={styles.validatorMeta}>
                  收益 {formatGroupedInteger(row.rewardLamports)} · 投票 {formatGroupedInteger(row.voteCredits)}
                </Text>
              </View>
              <View style={styles.validatorBadges}>
                <StatusPill connected={row.connected} />
                {row.accountAddress === recommendedValidatorAddress ? <Text style={styles.recommendText}>推荐</Text> : null}
              </View>
            </Pressable>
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
    <View style={styles.metricItem}>
      <Text style={styles.metricLabel}>{props.label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.metricValue}>{props.value}</Text>
    </View>
  );
}

function StatusPill(props: {
  readonly connected: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.statusPill, props.connected ? styles.statusPillOnline : styles.statusPillOffline]}>
      <Text style={[styles.statusPillText, props.connected ? styles.statusPillOnlineText : styles.statusPillOfflineText]}>
        {props.connected ? "在线" : "未连接"}
      </Text>
    </View>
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
  backButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.tile,
    borderWidth: 1,
    height: 52,
    justifyContent: "center",
    width: 52
  },
  heroTextGroup: {
    flex: 1,
    gap: 4
  },
  heroTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 28,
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
    padding: 12
  },
  metricLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12,
    fontWeight: "700"
  },
  metricValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800"
  },
  actionCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 14,
    padding: 18
  },
  sectionCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 12,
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
  countPill: {
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  countPillText: {
    color: appTheme.colors.blueText,
    fontSize: 12,
    fontWeight: "800"
  },
  selectedCard: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    padding: 14
  },
  selectedHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  selectedLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12,
    fontWeight: "800"
  },
  selectedAddress: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800",
    lineHeight: 21
  },
  selectedMeta: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 13,
    lineHeight: 19
  },
  validatorRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 14
  },
  validatorRowSelected: {
    backgroundColor: appTheme.colors.blueSoft,
    borderColor: "#cfe0ff"
  },
  validatorMain: {
    flex: 1,
    gap: 4
  },
  validatorTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "800"
  },
  validatorMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 17
  },
  validatorBadges: {
    alignItems: "flex-end",
    gap: 7
  },
  statusPill: {
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  statusPillOnline: {
    backgroundColor: appTheme.colors.greenSoft
  },
  statusPillOffline: {
    backgroundColor: appTheme.colors.surface
  },
  statusPillText: {
    fontSize: 12,
    fontWeight: "800"
  },
  statusPillOnlineText: {
    color: appTheme.colors.greenText
  },
  statusPillOfflineText: {
    color: appTheme.colors.textSecondary
  },
  recommendText: {
    color: appTheme.colors.blueText,
    fontSize: 12,
    fontWeight: "800"
  },
  emptyText: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    padding: 18,
    textAlign: "center"
  },
  pressed: {
    opacity: 0.82
  }
});
