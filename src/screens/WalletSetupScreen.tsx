import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Feather } from "@expo/vector-icons";
import { AppLogo } from "../components/AppLogo";
import {
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  ProButton,
  ProConfirmModal,
  ProField,
  ProScreen,
  StatusPill
} from "../components/ProfessionalUI";
import { createMnemonic, mnemonicToSeed, validateMnemonic } from "../domain/mnemonic";
import { appTheme } from "../theme/appTheme";
import { formatShortValue } from "../utils/format";
import type { StoredWalletRecord } from "../utils/walletStorage";

type WalletSetupScreenProps = {
  readonly storedWallets: readonly StoredWalletRecord[];
  readonly onForgetWallet: (address: string) => Promise<void>;
  readonly onSelectWallet: (seed: string) => Promise<void>;
  readonly onUnlock: (seed: string) => Promise<void>;
};

export function WalletSetupScreen({
  onForgetWallet,
  onSelectWallet,
  onUnlock,
  storedWallets
}: WalletSetupScreenProps): React.JSX.Element {
  const [generatedMnemonic, setGeneratedMnemonic] = useState("");
  const [importMnemonic, setImportMnemonic] = useState("");
  const [message, setMessage] = useState("");
  const [pendingForgetAddress, setPendingForgetAddress] = useState("");

  function createWallet(): void {
    try {
      setGeneratedMnemonic(createMnemonic());
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  async function unlockMnemonic(value: string): Promise<void> {
    const validationMessage = validateMnemonic(value);
    if (validationMessage) {
      setMessage(validationMessage);
      return;
    }
    try {
      await onUnlock(mnemonicToSeed(value));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  function confirmForgetWallet(address: string): void {
    setPendingForgetAddress(address);
  }

  function submitForgetWallet(): void {
    const address = pendingForgetAddress;
    setPendingForgetAddress("");
    if (address) {
      void onForgetWallet(address);
    }
  }

  return (
    <>
      <ProScreen>
        <View style={styles.brandHeader}>
        <View style={styles.brandLeft}>
          <AppLogo size={42} />
          <View>
            <Text style={styles.brandName}>SOL</Text>
            <Text style={styles.brandSubtitle}>本地签名钱包</Text>
          </View>
        </View>
        <StatusPill label="公网 RPC" tone="blue" />
      </View>

      <HologramCard>
        <View style={styles.heroTop}>
          <View>
            <Text style={styles.heroKicker}>连接你的 SOL 钱包</Text>
            <Text style={styles.heroTitle}>私钥仅保存在本机</Text>
          </View>
          <Feather color={appTheme.colors.textOnDark} name="shield" size={26} />
        </View>
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "签名", value: "本地" },
            { label: "网络", value: "公网" },
            { label: "合约", value: "确认" }
          ]}
        />
      </HologramCard>

      {storedWallets.length ? (
        <InfoCard title="已保存账户" subtitle="选择本机账户进入，也可以移除不用的记录。">
          {storedWallets.map((walletRecord) => (
            <View key={walletRecord.address} style={styles.walletRow}>
              <Pressable onPress={() => void onSelectWallet(walletRecord.seed)} style={styles.walletMain}>
                <Text style={styles.walletTitle}>{formatShortValue(walletRecord.address, 8, 8)}</Text>
                <Text style={styles.walletMeta}>点击切换账户</Text>
              </Pressable>
              <Pressable onPress={() => confirmForgetWallet(walletRecord.address)} style={styles.removeButton}>
                <Text style={styles.removeText}>移除</Text>
              </Pressable>
            </View>
          ))}
        </InfoCard>
      ) : null}

      <InfoCard
        title="导入助记词"
        subtitle="输入 12 个英文单词，钱包只在本机派生账户。"
        right={<StatusPill label="本地" tone="purple" />}
      >
        <ProField
          label="助记词 / 私钥"
          onChangeText={setImportMnemonic}
          placeholder="仅在本机使用，不上传节点"
          secureTextEntry
          value={importMnemonic}
        />
        <ProButton onPress={() => void unlockMnemonic(importMnemonic)} title="解锁钱包" />
      </InfoCard>

      <InfoCard title="创建钱包" subtitle="创建后先备份助记词。没有助记词，钱包无法恢复。">
        <ProButton onPress={createWallet} title="生成助记词" tone="outline" />
        {generatedMnemonic ? (
          <View style={styles.mnemonicBox}>
            <Text selectable style={styles.mnemonicText}>{generatedMnemonic}</Text>
            <ProButton onPress={() => void unlockMnemonic(generatedMnemonic)} title="我已备份，进入钱包" />
          </View>
        ) : null}
      </InfoCard>

      <InfoCard title="连接状态">
        <InfoRows
          rows={[
            { label: "RPC 节点", value: "101.35.87.31:8899" },
            { label: "签名方式", value: "钱包本地签名" },
            { label: "安全边界", value: "私钥不上传 RPC" }
          ]}
        />
      </InfoCard>

      <InfoCard title="安全能力">
        <ListRow icon="check-circle" title="本地签名" subtitle="交易签名只在钱包端完成" />
        <ListRow icon="shield" title="部署确认" subtitle="IDE 请求必须经钱包确认" />
        <ListRow icon="lock" title="离线密钥" subtitle="节点只接收已签名交易" />
      </InfoCard>

      {message ? (
        <View style={styles.messageCard}>
          <Text style={styles.messageText}>{message}</Text>
        </View>
      ) : null}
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
        subtitle="移除后可通过助记词重新导入，不会影响链上资产。"
        title="移除本地账户"
        tone="danger"
        visible={Boolean(pendingForgetAddress)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  brandHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  brandLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  brandName: {
    color: appTheme.colors.textPrimary,
    fontSize: 28,
    fontWeight: "900"
  },
  brandSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "700"
  },
  heroTop: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  heroKicker: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 14,
    fontWeight: "800"
  },
  heroTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 28,
    fontWeight: "900",
    marginTop: 8
  },
  walletRow: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    gap: 12,
    padding: 14
  },
  walletMain: {
    flex: 1,
    gap: 4
  },
  walletTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "900"
  },
  walletMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  removeButton: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f0cfc8",
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  removeText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    fontWeight: "900"
  },
  mnemonicBox: {
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 14
  },
  mnemonicText: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    lineHeight: 22
  },
  messageCard: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f0cfc8",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    padding: 14
  },
  messageText: {
    color: appTheme.colors.redText,
    fontSize: 14,
    lineHeight: 20
  }
});
