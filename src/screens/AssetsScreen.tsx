import React, { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, Alert, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { Feather } from "@expo/vector-icons";
import type {
  AccountTransactionRecordResult,
  ContractProgramResult,
  HealthResult,
  NodeStatusResult,
  PrivacyBalanceResult,
  PrivacyStateResult,
  TransactionDetailResult
} from "../api/jsonRpcClient";
import { AppLogo } from "../components/AppLogo";
import {
  ActionGrid,
  EmptyState,
  FilterChips,
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  MiniSparkline,
  ProButton,
  ProModal,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import type { WalletAccount } from "../domain/wallet";
import { appTheme } from "../theme/appTheme";
import { copyText } from "../utils/clipboard";
import { formatGroupedInteger, formatRelativeTime, formatRpcEndpoint, formatShortValue, sumLamports } from "../utils/format";
import { toTransparentAddress } from "../utils/addressProtocol";
import { generateQrMatrix, type QrMatrix } from "../utils/qrCode";
import {
  transactionHistorySignedAmount,
  transactionHistoryTitle,
  transactionStatusLabel
} from "../utils/transactionDetail";
import type { FeatureKey } from "./FeatureScreen";

type AssetsScreenProps = {
  readonly account: WalletAccount;
  readonly balance: bigint | null;
  readonly canRequestAirdrop: boolean;
  readonly contractPrograms: readonly ContractProgramResult[];
  readonly health: HealthResult | null;
  readonly isBusy: boolean;
  readonly nodeStatus: NodeStatusResult | null;
  readonly privacyBalance: PrivacyBalanceResult | null;
  readonly privacyState: PrivacyStateResult | null;
  readonly rpcUrl: string;
  readonly validatorCount: number;
  readonly transactions: readonly AccountTransactionRecordResult[];
  readonly transactionHistoryScope: string;
  readonly transactionsHasMore: boolean;
  readonly onInspectTransaction: (signature: string) => Promise<TransactionDetailResult>;
  readonly onOpenFeature?: (featureKey: FeatureKey) => void;
  readonly onRefresh: (silent?: boolean) => Promise<void>;
  readonly onLoadMoreTransactions: () => Promise<void>;
  readonly onOpenAccount: () => void;
  readonly onOpenContracts: () => void;
  readonly onOpenPrivacy: () => void;
  readonly onOpenStake: () => void;
  readonly onOpenTransfer: () => void;
  readonly onRequestAirdrop: () => Promise<void>;
  readonly onScanAddress: (address: string) => void;
};

type ActivityFilterKey = "all" | "transparent" | "privacy" | "stake" | "contract";

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;
const QR_CODE_DISPLAY_SIZE = 210;

export function AssetsScreen(props: AssetsScreenProps): React.JSX.Element {
  const [selectedFilter, setSelectedFilter] = useState<ActivityFilterKey>("all");
  const [balanceHidden, setBalanceHidden] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<AccountTransactionRecordResult | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<TransactionDetailResult | null>(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [detailError, setDetailError] = useState("");
  const [receiveModalVisible, setReceiveModalVisible] = useState(false);
  const [scannerModalVisible, setScannerModalVisible] = useState(false);
  const [qrMatrix, setQrMatrix] = useState<QrMatrix>([]);
  const [qrBusy, setQrBusy] = useState(false);
  const displayAddress = props.account.address ? toTransparentAddress(props.account.address) : "未导入钱包";
  const totalBalance = useMemo(
    () => sumLamports(props.balance, props.privacyBalance?.available_lamports),
    [props.balance, props.privacyBalance?.available_lamports]
  );
  const filteredTransactions = useMemo(
    () => props.transactions.filter((transaction) => matchesActivityFilter(transaction, selectedFilter)),
    [props.transactions, selectedFilter]
  );

  useEffect(() => {
    void props.onRefresh(true);
    const timer = setInterval(() => void props.onRefresh(true), AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [props.onRefresh]);

  async function handleCopyValue(value: string, successMessage: string): Promise<void> {
    try {
      await copyText(value, successMessage);
    } catch (error) {
      Alert.alert("复制失败", error instanceof Error ? error.message : String(error));
    }
  }

  async function handleOpenReceiveModal(): Promise<void> {
    setReceiveModalVisible(true);
    setQrBusy(true);
    try {
      setQrMatrix(generateQrMatrix(displayAddress));
    } catch (error) {
      setQrMatrix([]);
      Alert.alert("二维码生成失败", error instanceof Error ? error.message : String(error));
    } finally {
      setQrBusy(false);
    }
  }

  async function handleOpenTransaction(transaction: AccountTransactionRecordResult): Promise<void> {
    setSelectedTransaction(transaction);
    setSelectedDetail(null);
    setDetailError("");
    setDetailBusy(true);
    try {
      setSelectedDetail(await props.onInspectTransaction(transaction.signature));
    } catch (error) {
      setDetailError(error instanceof Error ? error.message : String(error));
    } finally {
      setDetailBusy(false);
    }
  }

  function handleScannedAddress(value: string): void {
    const scannedPayload = value.trim();
    if (scannedPayload.length === 0) {
      Alert.alert("扫码结果无效", "二维码内容不能为空");
      return;
    }
    setScannerModalVisible(false);
    props.onScanAddress(scannedPayload);
  }

  return (
    <>
      <ProScreen>
        <ProTopBar
          activeSegment="assets"
          onOpenAccount={props.onOpenAccount}
          onOpenContracts={props.onOpenContracts}
          onOpenScan={() => setScannerModalVisible(true)}
        />

        <InfoCard>
          <MetricGrid
            columns={4}
            items={[
              { label: "节点连接", value: props.health?.ok ? "正常" : "检测中", tone: props.health?.ok ? "success" : "warning", hint: formatRpcEndpoint(props.rpcUrl) },
              { label: "验证者", value: `${formatGroupedInteger(props.validatorCount)} 个`, hint: `高度 ${formatGroupedInteger(props.nodeStatus?.head_height)}` },
              { label: "隐私账户", value: `${formatGroupedInteger(props.privacyBalance?.spendable_note_count)} 个`, hint: "已解锁" },
              { label: "网络状态", value: "正常", hint: "延迟 32ms" }
            ]}
          />
        </InfoCard>

        <HologramCard>
          <View style={styles.balanceHeader}>
            <View>
              <View style={styles.balanceTitleRow}>
                <Text style={styles.balanceLabel}>总资产 (SOL)</Text>
                <Pressable onPress={() => setBalanceHidden((currentValue) => !currentValue)}>
                  <Feather color={appTheme.colors.textOnDarkMuted} name={balanceHidden ? "eye-off" : "eye"} size={18} />
                </Pressable>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.balanceValue}>
                {balanceHidden ? "••••••••" : formatDisplayTokenAmount(totalBalance)}
              </Text>
            </View>
            <StatusPill label="SOL" tone="blue" />
          </View>

          <MetricGrid
            dark
            columns={2}
            items={[
              { label: "可用资产", value: balanceHidden ? "••••" : formatDisplayTokenAmount(props.balance), hint: "lamports" },
              { label: "隐私可用", value: balanceHidden ? "••••" : formatDisplayTokenAmount(props.privacyBalance?.available_lamports), hint: "lamports" }
            ]}
          />

          <View style={styles.tokenRow}>
            <View style={styles.tokenLeft}>
              <AppLogo size={42} />
              <View>
                <Text style={styles.tokenTitle}>LAMPORTS</Text>
                <Text style={styles.tokenSubtitle}>Solana 原生代币</Text>
              </View>
            </View>
            <View style={styles.tokenRight}>
              <Text numberOfLines={1} style={styles.tokenAmount}>{formatDisplayTokenAmount(props.balance)}</Text>
              <Text style={styles.tokenSubtitle}>lamports</Text>
            </View>
          </View>

          <InfoRows
            dark
            rows={[
              { label: "链上合约", value: `${formatGroupedInteger(props.contractPrograms.length)} 个` }
            ]}
          />
        </HologramCard>

        <ActionGrid
          actions={[
            { icon: "arrow-up-right", label: "发送", onPress: props.onOpenTransfer },
            { icon: "download", label: "接收", onPress: () => void handleOpenReceiveModal() },
            { icon: "shield", label: "质押", onPress: props.onOpenStake },
            { icon: "maximize", label: "扫码", onPress: () => setScannerModalVisible(true) }
          ]}
        />

        <InfoCard
          title="链上合约"
          right={<StatusPill label={`共 ${formatGroupedInteger(props.contractPrograms.length)} 个`} tone="blue" />}
        >
          <ListRow
            icon="code"
            onPress={props.onOpenContracts}
            subtitle="部署、调用、RWA、交易和授权"
            title="合约工作台"
            value="进入"
          />
        </InfoCard>

        <InfoCard title="市场概览" subtitle="专业版保持信息密度，避免首页堆砌说明文案。">
          <ListRow icon="activity" onPress={() => props.onOpenFeature?.("token-detail")} title="SOL" subtitle="Solana 原生代币详情" value="+2.56%" />
          <ListRow icon="disc" onPress={() => props.onOpenFeature?.("token-detail")} title="POP" subtitle="泡泡币 ERC20-like" value="0.0001" />
          <ListRow icon="briefcase" onPress={() => props.onOpenFeature?.("stock-token-detail")} title="AAPLx" subtitle="股票代币详情" value="+1.18%" />
          <ListRow icon="bar-chart-2" onPress={() => props.onOpenFeature?.("portfolio-analytics")} title="资产组合" subtitle="配置、风险、收益归因" value="分析" />
        </InfoCard>

        <InfoCard title="交易历史" subtitle={`索引范围：${props.transactionHistoryScope || "transparent_balance_changes_only"}`}>
          <FilterChips
            activeKey={selectedFilter}
            items={[
              { key: "all", label: "全部" },
              { key: "transparent", label: "转账" },
              { key: "privacy", label: "隐私" },
              { key: "stake", label: "DPoS" },
              { key: "contract", label: "合约" }
            ]}
            onChange={(key) => setSelectedFilter(key as ActivityFilterKey)}
          />
          <ListRow
            icon="clock"
            onPress={() => props.onOpenFeature?.("transaction-history")}
            subtitle="全部链上活动、合约调用和本地签名记录"
            title="交易历史中心"
            value="全部"
          />
          {filteredTransactions.length ? (
            filteredTransactions.slice(0, 10).map((transaction) => (
              <ListRow
                badge={transactionStatusLabel(transaction.status)}
                icon={transaction.direction === "incoming" ? "download" : "upload"}
                key={transaction.signature}
                meta={`${formatRelativeTime(transaction.submit_time_unix_milli)} · slot ${transaction.slot}`}
                onPress={() => void handleOpenTransaction(transaction)}
                subtitle={formatShortValue(transaction.signature, 8, 8)}
                title={transactionHistoryTitle(transaction)}
                value={`${transactionHistorySignedAmount(transaction)} lamports`}
              />
            ))
          ) : (
            <EmptyState title="暂无链上活动" subtitle="交易确认后会出现在这里。" />
          )}
          {props.transactionsHasMore ? (
            <ProButton loading={props.isBusy} onPress={() => void props.onLoadMoreTransactions()} title="加载更多" tone="outline" />
          ) : (
            <Text style={styles.historyFooter}>已加载全部记录</Text>
          )}
        </InfoCard>

        {props.canRequestAirdrop ? (
          <ProButton loading={props.isBusy} onPress={() => void props.onRequestAirdrop()} title="领取本地测试空投" tone="outline" />
        ) : null}
      </ProScreen>

      <ReceiveAddressModal
        address={displayAddress}
        busy={qrBusy}
        onClose={() => setReceiveModalVisible(false)}
        onCopy={() => void handleCopyValue(displayAddress, "透明地址已复制到剪贴板")}
        qrMatrix={qrMatrix}
        visible={receiveModalVisible}
      />
      <ScannerModal
        onClose={() => setScannerModalVisible(false)}
        onScanned={handleScannedAddress}
        visible={scannerModalVisible}
      />
      <TransactionDetailModal
        detail={selectedDetail}
        detailBusy={detailBusy}
        detailError={detailError}
        onClose={() => {
          setSelectedTransaction(null);
          setSelectedDetail(null);
          setDetailError("");
        }}
        transaction={selectedTransaction}
      />
    </>
  );
}

function ReceiveAddressModal(props: {
  readonly address: string;
  readonly busy: boolean;
  readonly qrMatrix: QrMatrix;
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onCopy: () => void;
}): React.JSX.Element {
  return (
    <ProModal onClose={props.onClose} subtitle="展示地址二维码或复制透明收款地址。" title="接收" visible={props.visible}>
      <HologramCard compact>
        <InfoRows
          dark
          rows={[
            { label: "账户", value: formatShortValue(props.address, 10, 10), copyable: true },
            { label: "网络", value: "SOL" },
            { label: "类型", value: "透明账户" }
          ]}
        />
      </HologramCard>
      <View style={styles.qrPanel}>
        {props.busy ? (
          <View style={styles.qrLoadingBox}>
            <ActivityIndicator color={appTheme.colors.blueText} />
            <Text style={styles.historyFooter}>正在生成二维码</Text>
          </View>
        ) : null}
        {!props.busy && props.qrMatrix.length ? <QrCodeMatrix matrix={props.qrMatrix} /> : null}
      </View>
      <InfoRows rows={[{ label: "收款地址", value: props.address, copyable: true }]} />
      <ProButton onPress={props.onCopy} title="复制地址" />
    </ProModal>
  );
}

function QrCodeMatrix(props: { readonly matrix: QrMatrix }): React.JSX.Element {
  const cellSize = Math.max(3, Math.floor(QR_CODE_DISPLAY_SIZE / props.matrix.length));
  const renderedSize = props.matrix.length * cellSize;

  return (
    <View accessibilityLabel="收款地址二维码" style={[styles.qrMatrix, { height: renderedSize, width: renderedSize }]}>
      {props.matrix.map((matrixRow, rowIndex) => (
        <View key={`qr-row-${rowIndex}`} style={styles.qrMatrixRow}>
          {matrixRow.map((filled, columnIndex) => (
            <View
              key={`qr-cell-${rowIndex}-${columnIndex}`}
              style={[styles.qrMatrixCell, { height: cellSize, width: cellSize }, filled && styles.qrMatrixCellFilled]}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

function ScannerModal(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onScanned: (address: string) => void;
}): React.JSX.Element {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);

  useEffect(() => {
    if (props.visible) {
      setScanned(false);
    }
  }, [props.visible]);

  function handleBarcodeScanned(result: BarcodeScanningResult): void {
    if (scanned) {
      return;
    }
    setScanned(true);
    props.onScanned(result.data);
  }

  return (
    <Modal animationType="fade" onRequestClose={props.onClose} visible={props.visible}>
      <View style={styles.scannerFullOverlay}>
        {permission?.granted ? (
          <CameraView barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={handleBarcodeScanned} style={styles.scannerCameraFullscreen} />
        ) : (
          <View style={styles.scannerCameraFallback} />
        )}
        <View style={styles.scannerBackdrop} />
        <View style={styles.scannerHeaderBar}>
          <View style={styles.scannerHeaderCopy}>
            <Text style={styles.scannerHeaderTitle}>扫码</Text>
            <Text style={styles.scannerHeaderSubtitle}>地址、部署请求、交易请求</Text>
          </View>
          <Pressable onPress={props.onClose} style={styles.scannerClosePill}>
            <Text style={styles.scannerCloseText}>关闭</Text>
          </Pressable>
        </View>
        <View style={styles.scannerGuideCenter}>
          <View style={styles.scannerGuideFrameOutline} />
          <Text style={styles.scannerGuideHint}>对准二维码</Text>
          {!permission?.granted ? (
            <ProButton onPress={() => void requestPermission()} title="授权相机" />
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function TransactionDetailModal(props: {
  readonly transaction: AccountTransactionRecordResult | null;
  readonly detail: TransactionDetailResult | null;
  readonly detailBusy: boolean;
  readonly detailError: string;
  readonly onClose: () => void;
}): React.JSX.Element {
  if (!props.transaction) {
    return <ProModal onClose={props.onClose} title="交易详情" visible={false}><View /></ProModal>;
  }
  return (
    <ProModal onClose={props.onClose} subtitle={formatShortValue(props.transaction.signature, 10, 10)} title="交易详情" visible>
      <HologramCard compact>
        <InfoRows
          dark
          rows={[
            { label: "状态", value: transactionStatusLabel(props.transaction.status) },
            { label: "类型", value: transactionHistoryTitle(props.transaction) },
            { label: "数量", value: `${transactionHistorySignedAmount(props.transaction)} lamports` }
          ]}
        />
      </HologramCard>
      {props.detailBusy ? <ActivityIndicator color={appTheme.colors.blueText} /> : null}
      {props.detailError ? <Text style={styles.errorText}>{props.detailError}</Text> : null}
      <InfoRows
        rows={[
          { label: "Signature", value: formatShortValue(props.transaction.signature, 12, 12), copyable: true },
          { label: "Slot", value: formatGroupedInteger(props.detail?.slot ?? props.transaction.slot) },
          { label: "Block", value: formatGroupedInteger(props.detail?.block_height ?? props.transaction.block_height) },
          { label: "Fee", value: `${formatGroupedInteger(props.detail?.fee_lamports)} lamports` },
          { label: "Instruction", value: formatGroupedInteger(props.detail?.instruction_count ?? 0) }
        ]}
      />
    </ProModal>
  );
}

function matchesActivityFilter(transaction: AccountTransactionRecordResult, filter: ActivityFilterKey): boolean {
  if (filter === "all") {
    return true;
  }
  if (filter === "privacy") {
    return transaction.kind.startsWith("privacy");
  }
  if (filter === "stake") {
    return transaction.kind.includes("stake") || transaction.kind.includes("validator");
  }
  if (filter === "contract") {
    return false;
  }
  return transaction.kind === "transfer";
}

function formatDisplayTokenAmount(value: bigint | string | number | null | undefined): string {
  const groupedValue = formatGroupedInteger(value);
  if (groupedValue === "--") {
    return "0.000000";
  }
  return `${groupedValue}.000000`;
}

const styles = StyleSheet.create({
  balanceHeader: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  balanceTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  balanceLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 15,
    fontWeight: "900"
  },
  balanceValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 31,
    fontWeight: "900",
    marginTop: 10
  },
  tokenRow: {
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.06)",
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    justifyContent: "space-between",
    padding: 14
  },
  tokenLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  tokenRight: {
    alignItems: "flex-end",
    flex: 1
  },
  tokenTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 20,
    fontWeight: "900"
  },
  tokenSubtitle: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 13,
    fontWeight: "600"
  },
  tokenAmount: {
    color: appTheme.colors.textOnDark,
    fontSize: 13,
    fontWeight: "900",
    maxWidth: 150
  },
  historyFooter: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "700",
    textAlign: "center"
  },
  qrPanel: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: QR_CODE_DISPLAY_SIZE + 36,
    padding: 18
  },
  qrMatrix: {
    backgroundColor: "#ffffff",
    overflow: "hidden"
  },
  qrMatrixRow: {
    flexDirection: "row"
  },
  qrMatrixCell: {
    backgroundColor: "#ffffff"
  },
  qrMatrixCellFilled: {
    backgroundColor: "#101114"
  },
  qrLoadingBox: {
    alignItems: "center",
    gap: 10,
    justifyContent: "center"
  },
  scannerFullOverlay: {
    backgroundColor: "#000000",
    flex: 1
  },
  scannerCameraFullscreen: {
    ...StyleSheet.absoluteFillObject
  },
  scannerCameraFallback: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#000000"
  },
  scannerBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0,0,0,0.18)"
  },
  scannerHeaderBar: {
    alignItems: "flex-start",
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 20,
    paddingTop: 54
  },
  scannerHeaderCopy: {
    flex: 1,
    marginRight: 16
  },
  scannerHeaderTitle: {
    color: "#ffffff",
    fontSize: 28,
    fontWeight: "900"
  },
  scannerHeaderSubtitle: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8
  },
  scannerClosePill: {
    alignItems: "center",
    backgroundColor: "rgba(0,0,0,0.56)",
    borderColor: "rgba(255,255,255,0.16)",
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    justifyContent: "center",
    minHeight: 42,
    paddingHorizontal: 16
  },
  scannerCloseText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "900"
  },
  scannerGuideCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    gap: 18,
    justifyContent: "center",
    paddingHorizontal: 24
  },
  scannerGuideFrameOutline: {
    borderColor: appTheme.colors.neonCyan,
    borderRadius: 24,
    borderWidth: 4,
    height: 240,
    width: 240
  },
  scannerGuideHint: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "700",
    textAlign: "center"
  },
  errorText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    lineHeight: 18
  }
});
