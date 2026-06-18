import React, { useState } from "react";
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { AppLogo } from "../components/AppLogo";
import { FormField } from "../components/FormField";
import { PrimaryButton } from "../components/PrimaryButton";
import { createMnemonic, mnemonicToSeed, validateMnemonic } from "../domain/mnemonic";
import { appTheme, surfaceShadow } from "../theme/appTheme";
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

  function createWallet(): void {
    try {
      setGeneratedMnemonic(createMnemonic());
      setMessage("");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    }
  }

  async function useGeneratedWallet(): Promise<void> {
    await unlockMnemonic(generatedMnemonic);
  }

  async function importWallet(): Promise<void> {
    await unlockMnemonic(importMnemonic);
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
    Alert.alert("移除本地账户", "只移除本机保存记录，不影响链上资产。", [
      { text: "取消", style: "cancel" },
      { text: "移除", style: "destructive", onPress: () => void onForgetWallet(address) }
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <AppLogo size={56} />
        <Text style={styles.heroTitle}>访问资产控制台</Text>
        <Text style={styles.heroSubtitle}>创建或导入账户，查看透明资产、隐私资产和节点状态</Text>
      </View>

      {storedWallets.length ? (
        <View style={styles.sectionCard}>
          <Text style={styles.sectionTitle}>最近账户</Text>
          <Text style={styles.helperText}>选择本机已保存账户进入，也可以移除不用的记录。</Text>
          {storedWallets.map((walletRecord) => (
            <View key={walletRecord.address} style={styles.walletRecordCard}>
              <Pressable onPress={() => void onSelectWallet(walletRecord.seed)} style={styles.walletRecordMain}>
                <Text style={styles.walletRecordTitle}>{formatShortValue(walletRecord.address, 8, 8)}</Text>
                <Text style={styles.walletRecordMeta}>点击进入资产控制台</Text>
              </Pressable>
              <Pressable onPress={() => confirmForgetWallet(walletRecord.address)} style={styles.walletDeleteButton}>
                <Text style={styles.walletDeleteText}>移除</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>创建钱包</Text>
        <Text style={styles.helperText}>创建后先备份 12 个助记词。没有助记词，钱包无法恢复。</Text>
        <PrimaryButton onPress={createWallet} title="生成助记词" />
        {generatedMnemonic ? (
          <View style={styles.mnemonicBox}>
            <Text selectable style={styles.mnemonicText}>{generatedMnemonic}</Text>
            <PrimaryButton onPress={() => void useGeneratedWallet()} title="我已备份，进入钱包" tone="outline" />
          </View>
        ) : null}
      </View>

      <View style={styles.sectionCard}>
        <Text style={styles.sectionTitle}>导入钱包</Text>
        <FormField label="助记词" onChangeText={setImportMnemonic} placeholder="输入 12 个英文单词" secureTextEntry value={importMnemonic} />
        <PrimaryButton onPress={() => void importWallet()} title="导入并进入" tone="neutral" />
      </View>

      {message ? (
        <View style={styles.messageCard}>
          <Text style={styles.messageText}>{message}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: appTheme.spacing.section,
    padding: appTheme.spacing.page,
    paddingBottom: 44
  },
  hero: {
    alignItems: "center",
    gap: 10,
    paddingTop: 16
  },
  heroTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 34,
    fontWeight: "800"
  },
  heroSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 16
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
    fontSize: 14,
    lineHeight: 20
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
  },
  mnemonicBox: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 12,
    padding: 14
  },
  mnemonicText: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    lineHeight: 24
  },
  messageCard: {
    backgroundColor: appTheme.colors.redSoft,
    borderColor: "#f4d9d4",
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
