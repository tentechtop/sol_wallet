import React from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { PrimaryButton } from "../components/PrimaryButton";
import { appTheme, surfaceShadow } from "../theme/appTheme";
import { formatShortValue } from "../utils/format";
import type { StoredWalletRecord } from "../utils/walletStorage";

type AccountScreenProps = {
  readonly currentAccountAddress: string;
  readonly storedWallets: readonly StoredWalletRecord[];
  readonly onForgetWallet: (address: string) => Promise<void>;
  readonly onResetWallet: () => Promise<void>;
  readonly onSwitchWallet: (seed: string) => Promise<void>;
};

export function AccountScreen(props: AccountScreenProps): React.JSX.Element {
  function confirmForgetWallet(address: string): void {
    Alert.alert("移除本地账户", "只移除本机保存记录，不影响链上资产。", [
      { text: "取消", style: "cancel" },
      { text: "移除", style: "destructive", onPress: () => void props.onForgetWallet(address) }
    ]);
  }

  function confirmResetWallet(): void {
    Alert.alert("退出当前账户", "退出后需要重新选择或导入账户。", [
      { text: "取消", style: "cancel" },
      { text: "退出", style: "destructive", onPress: () => void props.onResetWallet() }
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroCard}>
        <View style={styles.heroIcon}>
          <Feather color={appTheme.colors.textOnDark} name="user" size={24} />
        </View>
        <View style={styles.heroTextGroup}>
          <Text style={styles.heroTitle}>账户</Text>
          <Text style={styles.heroSubtitle}>管理本机保存的钱包账户和当前登录状态。</Text>
        </View>
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>当前账户</Text>
        <InfoLine label="地址" selectable value={props.currentAccountAddress || "--"} />
        <PrimaryButton onPress={confirmResetWallet} title="退出当前账户" tone="danger" />
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>本机账户</Text>
        <Text style={styles.helperText}>这里仅管理本机保存的账户记录，不影响链上资产。</Text>
        {props.storedWallets.length === 0 ? (
          <Text style={styles.helperText}>暂无本机账户记录。</Text>
        ) : null}
        {props.storedWallets.map((walletRecord) => {
          const active = walletRecord.address === props.currentAccountAddress;
          return (
            <View key={walletRecord.address} style={styles.walletRecordCard}>
              <Pressable
                disabled={active}
                onPress={() => void props.onSwitchWallet(walletRecord.seed)}
                style={({ pressed }) => [
                  styles.walletRecordMain,
                  pressed && !active && styles.walletRecordPressed
                ]}
              >
                <Text style={styles.walletRecordTitle}>{formatShortValue(walletRecord.address, 8, 8)}</Text>
                <Text style={styles.walletRecordMeta}>{active ? "当前账户" : "点击切换账户"}</Text>
              </Pressable>
              <Pressable onPress={() => confirmForgetWallet(walletRecord.address)} style={styles.walletDeleteButton}>
                <Text style={styles.walletDeleteText}>移除</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </ScrollView>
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
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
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
  walletRecordCard: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14
  },
  walletRecordMain: {
    flex: 1,
    gap: 4
  },
  walletRecordPressed: {
    opacity: 0.76
  },
  walletRecordTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800"
  },
  walletRecordMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  walletDeleteButton: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f4d9d4",
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  walletDeleteText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    fontWeight: "800"
  }
});
