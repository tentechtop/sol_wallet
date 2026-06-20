import React, { useEffect, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
  StatusBar
} from "react-native";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { usePosWallet } from "./src/hooks/usePosWallet";
import { AccountScreen } from "./src/screens/AccountScreen";
import { AuditScreen } from "./src/screens/AuditScreen";
import { AssetsScreen } from "./src/screens/AssetsScreen";
import { ContractsScreen } from "./src/screens/ContractsScreen";
import { DEFAULT_RPC_URL, LOCAL_RPC_URL, PUBLIC_VALIDATOR_RPC_URL } from "./src/config/rpc";
import { isDeployRequestQRCode } from "./src/domain/deployRequest";
import { FeatureScreen, featureBottomTab, type FeatureKey } from "./src/screens/FeatureScreen";
import { NodeScreen } from "./src/screens/NodeScreen";
import { DeployRequestScreen } from "./src/screens/DeployRequestScreen";
import { PrivacyScreen } from "./src/screens/PrivacyScreen";
import { StakeScreen } from "./src/screens/StakeScreen";
import { TransferScreen } from "./src/screens/TransferScreen";
import { WalletSetupScreen } from "./src/screens/WalletSetupScreen";
import { appTheme, surfaceShadow } from "./src/theme/appTheme";
import {
  clearActiveWalletSeed,
  forgetWallet,
  loadActiveWalletSeed,
  loadStoredWallets,
  rememberActiveWallet,
  setActiveWalletSeed,
  type StoredWalletRecord
} from "./src/utils/walletStorage";

type TabKey = "assets" | "transfer" | "stake" | "privacy" | "audit" | "contracts" | "node" | "account" | "deploy" | "feature";

type BottomTabKey = "assets" | "privacy" | "contracts" | "dpos" | "account";

export default function App(): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<TabKey>("assets");
  const [activeFeature, setActiveFeature] = useState<FeatureKey>("global-search");
  const [featureReturnTab, setFeatureReturnTab] = useState<TabKey>("assets");
  const [rpcUrl, setRpcUrl] = useState(DEFAULT_RPC_URL);
  const [seed, setSeed] = useState("");
  const [pendingTransferDestination, setPendingTransferDestination] = useState("");
  const [pendingDeployPayload, setPendingDeployPayload] = useState("");
  const [storedWallets, setStoredWallets] = useState<StoredWalletRecord[]>([]);
  const [storageReady, setStorageReady] = useState(false);
  const wallet = usePosWallet(rpcUrl, seed);
  const walletReady = seed.trim().length > 0;

  useEffect(() => {
    if (Platform.OS !== "web") {
      return;
    }
    document.title = "资产控制台";
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function loadWalletState(): Promise<void> {
      try {
        const [activeSeed, records] = await Promise.all([
          loadActiveWalletSeed(),
          loadStoredWallets()
        ]);
        if (cancelled) {
          return;
        }
        setStoredWallets(records);
        setSeed(activeSeed);
      } catch (error) {
        Alert.alert("读取钱包失败", error instanceof Error ? error.message : String(error));
      } finally {
        if (!cancelled) {
          setStorageReady(true);
        }
      }
    }

    void loadWalletState();
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleUnlockWallet(nextSeed: string): Promise<void> {
    try {
      const records = await rememberActiveWallet(nextSeed);
      setStoredWallets(records);
      setSeed(nextSeed);
      setActiveTab("assets");
    } catch (error) {
      Alert.alert("保存钱包失败", error instanceof Error ? error.message : String(error));
    }
  }

  async function handleSwitchWallet(nextSeed: string): Promise<void> {
    try {
      await setActiveWalletSeed(nextSeed);
      setSeed(nextSeed);
      setActiveTab("assets");
    } catch (error) {
      Alert.alert("切换钱包失败", error instanceof Error ? error.message : String(error));
    }
  }

  async function handleForgetWallet(address: string): Promise<void> {
    try {
      const records = await forgetWallet(address);
      setStoredWallets(records);
      const activeSeed = await loadActiveWalletSeed();
      setSeed(activeSeed);
      if (!activeSeed) {
        setActiveTab("assets");
      }
    } catch (error) {
      Alert.alert("删除钱包失败", error instanceof Error ? error.message : String(error));
    }
  }

  async function handleResetWallet(): Promise<void> {
    try {
      await clearActiveWalletSeed();
      setSeed("");
      setActiveTab("assets");
    } catch (error) {
      Alert.alert("退出钱包失败", error instanceof Error ? error.message : String(error));
    }
  }

  useEffect(() => {
    if (!wallet.errorMessage) {
      return;
    }
    Alert.alert("操作失败", wallet.errorMessage, [{ text: "确定", onPress: wallet.clearError }]);
  }, [wallet.errorMessage, wallet.clearError]);

  useEffect(() => {
    if (!wallet.successNotice) {
      return;
    }
    Alert.alert(wallet.successNotice.title, wallet.successNotice.message, [
      { text: "确定", onPress: wallet.clearSuccessNotice }
    ]);
  }, [wallet.clearSuccessNotice, wallet.successNotice]);

  function openFeature(featureKey: FeatureKey, returnTab: TabKey): void {
    setActiveFeature(featureKey);
    setFeatureReturnTab(returnTab === "feature" ? "assets" : returnTab);
    setActiveTab("feature");
  }

  const activeBottomTab = resolveActiveBottomTab(activeTab, activeFeature);

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar backgroundColor={appTheme.colors.appBackground} barStyle="dark-content" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.keyboardArea}>
        <View style={styles.body}>
          {!storageReady ? (
            <View style={styles.loadingScreen}>
              <ActivityIndicator color={appTheme.colors.blueText} />
              <Text style={styles.loadingText}>正在读取本地账户</Text>
            </View>
          ) : null}

          {storageReady && !walletReady ? (
            <WalletSetupScreen
              onForgetWallet={handleForgetWallet}
              onSelectWallet={handleSwitchWallet}
              onUnlock={handleUnlockWallet}
              storedWallets={storedWallets}
            />
          ) : null}

          {walletReady && activeTab === "assets" ? (
            <AssetsScreen
              account={wallet.account}
              balance={wallet.balance}
              canRequestAirdrop={wallet.canRequestAirdrop}
              contractPrograms={wallet.contractPrograms}
              health={wallet.health}
              isBusy={wallet.isBusy}
              nodeStatus={wallet.nodeStatus}
              onOpenAccount={() => setActiveTab("account")}
              onOpenContracts={() => setActiveTab("contracts")}
              onOpenFeature={(featureKey) => openFeature(featureKey, "assets")}
              onOpenPrivacy={() => setActiveTab("privacy")}
              onOpenStake={() => setActiveTab("stake")}
              onOpenTransfer={() => setActiveTab("transfer")}
              onInspectTransaction={wallet.inspectTransaction}
              onLoadMoreTransactions={wallet.loadMoreTransactions}
              onRefresh={wallet.refreshWallet}
              onRequestAirdrop={wallet.requestTestAirdrop}
              onScanAddress={(payload) => {
                if (isDeployRequestQRCode(payload)) {
                  setPendingDeployPayload(payload);
                  setActiveTab("deploy");
                  return;
                }
                setPendingTransferDestination(payload);
                setActiveTab("transfer");
              }}
              privacyBalance={wallet.privacyBalance}
              privacyState={wallet.privacyState}
              rpcUrl={rpcUrl}
              transactionHistoryScope={wallet.transactionHistoryScope}
              transactions={wallet.transactions}
              transactionsHasMore={wallet.transactionsHasMore}
              validatorCount={wallet.validatorSet.validators.length}
            />
          ) : null}

          {walletReady && activeTab === "transfer" ? (
            <TransferScreen
              accountAddress={wallet.account.address}
              busyScope={wallet.busyScope}
              initialDestination={pendingTransferDestination}
              onInspectRoute={wallet.inspectAutoTransferRoute}
              onRefreshPrivacyState={wallet.refreshPrivacyState}
              onSubmit={wallet.submitAutoPrivacyAwareTransfer}
              privacyBalance={wallet.privacyBalance}
              privacyState={wallet.privacyState}
              routeInspectionMessage={wallet.routeInspectionMessage}
            />
          ) : null}

          {walletReady && activeTab === "stake" ? (
            <StakeScreen
              balance={wallet.balance}
              busyScope={wallet.busyScope}
              currentAccountAddress={wallet.account.address}
              onClose={() => setActiveTab("assets")}
              onRefresh={wallet.refreshNodeDiagnostics}
              onStakeValidator={wallet.stakeValidator}
              peerNetwork={wallet.peerNetwork}
              validatorSet={wallet.validatorSet}
            />
          ) : null}

          {walletReady && activeTab === "deploy" ? (
            <DeployRequestScreen
              accountAddress={wallet.account.address}
              busyScope={wallet.busyScope}
              onCancel={() => setActiveTab("assets")}
              onSubmit={wallet.submitDeployRequest}
              payload={pendingDeployPayload}
            />
          ) : null}

          {walletReady && activeTab === "privacy" ? (
            <PrivacyScreen
              accountAddress={wallet.account.address}
              busyScope={wallet.busyScope}
              onAuthorizeAudit={wallet.submitPrivacyAudit}
              onAutoTransfer={wallet.submitAutoPrivacyAwareTransfer}
              onOpenAudit={() => setActiveTab("audit")}
              onInspectRoute={wallet.inspectAutoTransferRoute}
              onRefreshState={wallet.refreshPrivacyState}
              privacyBalance={wallet.privacyBalance}
              privacyState={wallet.privacyState}
              routeInspectionMessage={wallet.routeInspectionMessage}
            />
          ) : null}

          {walletReady && activeTab === "audit" ? (
            <AuditScreen
              accountAddress={wallet.account.address}
              onAuditPrivacyState={wallet.auditPrivacyState}
            />
          ) : null}

          {walletReady && activeTab === "contracts" ? (
            <ContractsScreen
              contractPrograms={wallet.contractPrograms}
              isBusy={wallet.isBusy}
              onOpenFeature={(featureKey) => openFeature(featureKey, "contracts")}
              onRefresh={() => wallet.refreshWallet()}
            />
          ) : null}

          {walletReady && activeTab === "feature" ? (
            <FeatureScreen featureKey={activeFeature} onBack={() => setActiveTab(featureReturnTab)} />
          ) : null}

          {walletReady && activeTab === "node" ? (
            <NodeScreen
              balance={wallet.balance}
              busyScope={wallet.busyScope}
              health={wallet.health}
              isBusy={wallet.isBusy}
              localValidatorIdentity={wallet.localValidatorIdentity}
              nodeDiagnosticsMessage={wallet.nodeDiagnosticsMessage}
              nodeStatus={wallet.nodeStatus}
              onChangeRpcUrl={setRpcUrl}
              onRefresh={wallet.refreshNodeDiagnostics}
              onRegisterLocalValidator={wallet.registerLocalValidator}
              currentAccountAddress={wallet.account.address}
              onOpenFeature={(featureKey) => openFeature(featureKey, "node")}
              onStakeValidator={wallet.stakeValidator}
              onUseLocalRpc={() => setRpcUrl(LOCAL_RPC_URL)}
              onUsePublicRpc={() => setRpcUrl(PUBLIC_VALIDATOR_RPC_URL)}
              peerNetwork={wallet.peerNetwork}
              rpcUrl={rpcUrl}
              validatorSet={wallet.validatorSet}
            />
          ) : null}

          {walletReady && activeTab === "account" ? (
            <AccountScreen
              currentAccountAddress={wallet.account.address}
              onForgetWallet={handleForgetWallet}
              onOpenFeature={(featureKey) => openFeature(featureKey, "account")}
              onResetWallet={handleResetWallet}
              onSwitchWallet={handleSwitchWallet}
              storedWallets={storedWallets}
            />
          ) : null}
        </View>

        {walletReady ? (
          <View style={styles.tabBar}>
            <TabButton active={activeBottomTab === "assets"} icon="grid" label="资产" onPress={() => setActiveTab("assets")} />
            <TabButton
              active={activeBottomTab === "privacy"}
              icon="shield-outline"
              iconFamily="material"
              label="隐私"
              onPress={() => setActiveTab("privacy")}
            />
            <TabButton
              active={activeBottomTab === "contracts"}
              icon="code-braces"
              iconFamily="material"
              label="合约"
              onPress={() => setActiveTab("contracts")}
            />
            <TabButton
              active={activeBottomTab === "dpos"}
              icon="share-2"
              label="DPoS"
              onPress={() => setActiveTab("node")}
            />
            <TabButton active={activeBottomTab === "account"} icon="user" label="账户" onPress={() => setActiveTab("account")} />
          </View>
        ) : null}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function resolveActiveBottomTab(activeTab: TabKey, activeFeature: FeatureKey): BottomTabKey {
  if (activeTab === "privacy" || activeTab === "audit") {
    return "privacy";
  }
  if (activeTab === "contracts" || activeTab === "deploy") {
    return "contracts";
  }
  if (activeTab === "node" || activeTab === "stake") {
    return "dpos";
  }
  if (activeTab === "account") {
    return "account";
  }
  if (activeTab === "feature") {
    return featureBottomTab(activeFeature);
  }
  return "assets";
}

function TabButton(props: {
  readonly active: boolean;
  readonly label: string;
  readonly icon: string;
  readonly iconFamily?: "feather" | "material";
  readonly onPress: () => void;
}): React.JSX.Element {
  const iconColor = props.active ? appTheme.colors.textPrimary : appTheme.colors.iconMuted;

  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [styles.tabButton, pressed && styles.tabButtonPressed]}>
      <View style={styles.tabIconWrap}>
        {props.iconFamily === "material" ? (
          <MaterialCommunityIcons color={iconColor} name={props.icon as "shield-outline" | "code-braces"} size={24} />
        ) : (
          <Feather color={iconColor} name={props.icon as "grid" | "share-2" | "user"} size={22} />
        )}
      </View>
      <Text style={[styles.tabText, props.active && styles.tabTextActive]}>{props.label}</Text>
      <View style={[styles.tabIndicator, props.active && styles.tabIndicatorActive]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: appTheme.colors.appBackground
  },
  keyboardArea: {
    flex: 1
  },
  body: {
    flex: 1
  },
  loadingScreen: {
    alignItems: "center",
    flex: 1,
    gap: 10,
    justifyContent: "center"
  },
  loadingText: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    fontWeight: "600"
  },
  tabBar: {
    ...surfaceShadow,
    backgroundColor: "rgba(255,255,255,0.96)",
    borderTopColor: appTheme.colors.border,
    borderTopWidth: 1,
    flexDirection: "row",
    paddingBottom: 8,
    paddingHorizontal: 18,
    paddingTop: 10
  },
  tabButton: {
    alignItems: "center",
    flex: 1,
    gap: 6,
    justifyContent: "center"
  },
  tabButtonPressed: {
    opacity: 0.78
  },
  tabText: {
    color: appTheme.colors.iconMuted,
    fontSize: 13,
    fontWeight: "600"
  },
  tabTextActive: {
    color: appTheme.colors.textPrimary,
    fontWeight: "700"
  },
  tabIconWrap: {
    alignItems: "center",
    minHeight: 24
  },
  tabIndicator: {
    backgroundColor: "transparent",
    borderRadius: appTheme.radius.pill,
    height: 3,
    marginTop: 2,
    width: 24
  },
  tabIndicatorActive: {
    backgroundColor: appTheme.colors.blueText
  }
});
