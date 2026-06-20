import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import {
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  ProButton,
  ProConfirmModal,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import { appTheme } from "../theme/appTheme";
import { formatShortValue } from "../utils/format";
import type { StoredWalletRecord } from "../utils/walletStorage";
import type { FeatureKey } from "./FeatureScreen";

type AccountScreenProps = {
  readonly currentAccountAddress: string;
  readonly storedWallets: readonly StoredWalletRecord[];
  readonly onForgetWallet: (address: string) => Promise<void>;
  readonly onOpenFeature?: (featureKey: FeatureKey) => void;
  readonly onResetWallet: () => Promise<void>;
  readonly onSwitchWallet: (seed: string) => Promise<void>;
};

export function AccountScreen(props: AccountScreenProps): React.JSX.Element {
  const [pendingForgetAddress, setPendingForgetAddress] = useState("");
  const [resetConfirmVisible, setResetConfirmVisible] = useState(false);

  function confirmForgetWallet(address: string): void {
    setPendingForgetAddress(address);
  }

  function confirmResetWallet(): void {
    setResetConfirmVisible(true);
  }

  function submitForgetWallet(): void {
    const address = pendingForgetAddress;
    setPendingForgetAddress("");
    if (address) {
      void props.onForgetWallet(address);
    }
  }

  function submitResetWallet(): void {
    setResetConfirmVisible(false);
    void props.onResetWallet();
  }

  return (
    <>
      <ProScreen>
        <ProTopBar activeSegment="assets" />

      <HologramCard compact>
        <View style={styles.heroHeader}>
          <View>
            <Text style={styles.heroLabel}>当前账户</Text>
            <Text style={styles.heroTitle}>{formatShortValue(props.currentAccountAddress, 8, 8) || "--"}</Text>
          </View>
          <StatusPill label="已解锁" tone="blue" />
        </View>
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "网络", value: "公网" },
            { label: "签名", value: "本地" },
            { label: "设备", value: "1" }
          ]}
        />
      </HologramCard>

      <InfoCard title="钱包管理" subtitle="管理本机保存的钱包账户。">
        <InfoRows
          rows={[
            { label: "当前钱包", value: formatShortValue(props.currentAccountAddress, 12, 10), copyable: true },
            { label: "状态", value: "已解锁" },
            { label: "私钥", value: "仅本机保存" }
          ]}
        />
      </InfoCard>

      <InfoCard title="本机账户">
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
                style={({ pressed }) => [styles.walletRecordMain, pressed && !active && styles.pressed]}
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
      </InfoCard>

      <InfoCard title="RPC 节点" subtitle="APP 连接公网 RPC，危险管理接口不暴露。">
        <InfoRows
          rows={[
            { label: "当前节点", value: "101.35.87.31:8899" },
            { label: "连接状态", value: "正常" },
            { label: "转发模式", value: "公网 RPC → P2P 验证者" }
          ]}
        />
        <ListRow icon="server" onPress={() => props.onOpenFeature?.("rpc-node-detail")} title="RPC 节点详情" subtitle="公网入口、relay、安全边界" value="查看" />
      </InfoCard>

      <InfoCard title="安全中心">
        <ListRow icon="shield" onPress={() => props.onOpenFeature?.("security-center")} title="本地签名" subtitle="私钥不会上传 RPC 节点" badge="开启" />
        <ListRow icon="terminal" onPress={() => props.onOpenFeature?.("authorization-management")} title="授权管理" subtitle="合约、插件、会话、额度" badge="开启" />
        <ListRow icon="bell" onPress={() => props.onOpenFeature?.("notification-center")} title="通知中心" subtitle="交易、合约、安全提醒" />
        <ListRow icon="book" onPress={() => props.onOpenFeature?.("address-book")} title="地址簿" subtitle="联系人、合约、验证者白名单" />
        <ListRow icon="user-check" onPress={() => props.onOpenFeature?.("identity-kyc")} title="身份认证" subtitle="RWA 和股票代币的合规入口" />
      </InfoCard>

      <InfoCard title="退出账户">
        <View style={styles.dangerRow}>
          <Feather color={appTheme.colors.redText} name="log-out" size={20} />
          <Text style={styles.dangerText}>退出只清除本机登录状态，不影响链上资产。</Text>
        </View>
        <ProButton onPress={confirmResetWallet} title="退出当前账户" tone="danger" />
      </InfoCard>
      </ProScreen>

      <ProConfirmModal
        confirmTitle="移除"
        onCancel={() => setPendingForgetAddress("")}
        onConfirm={submitForgetWallet}
        rows={[
          { label: "账户", value: formatShortValue(pendingForgetAddress, 10, 10), copyable: true },
          { label: "影响", value: "只移除本机记录" },
          { label: "链上资产", value: "不受影响" }
        ]}
        subtitle="该操作不会删除链上资产，但本机不再显示这个账户。"
        title="移除本地账户"
        tone="danger"
        visible={Boolean(pendingForgetAddress)}
      />

      <ProConfirmModal
        confirmTitle="退出"
        onCancel={() => setResetConfirmVisible(false)}
        onConfirm={submitResetWallet}
        rows={[
          { label: "当前账户", value: formatShortValue(props.currentAccountAddress, 10, 10), copyable: true },
          { label: "私钥", value: "仍保存在本机账户记录" },
          { label: "重新进入", value: "可在已保存账户中选择" }
        ]}
        subtitle="退出只清除当前解锁状态，不影响链上资产。"
        title="退出当前账户"
        tone="danger"
        visible={resetConfirmVisible}
      />
    </>
  );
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
    fontSize: 26,
    fontWeight: "900",
    marginTop: 8
  },
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 18
  },
  walletRecordCard: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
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
  walletRecordTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "900"
  },
  walletRecordMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  walletDeleteButton: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f0cfc8",
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  walletDeleteText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    fontWeight: "900"
  },
  dangerRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f0cfc8",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 10,
    padding: 13
  },
  dangerText: {
    color: appTheme.colors.redText,
    flex: 1,
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 18
  },
  pressed: {
    opacity: 0.76
  }
});
