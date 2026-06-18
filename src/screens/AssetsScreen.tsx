import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View
} from "react-native";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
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
import type { WalletAccount } from "../domain/wallet";
import { appTheme, darkSurfaceShadow, surfaceShadow } from "../theme/appTheme";
import { copyText } from "../utils/clipboard";
import {
  formatGroupedInteger,
  formatRelativeTime,
  formatRpcEndpoint,
  formatShortValue,
  sumLamports
} from "../utils/format";
import { toTransparentAddress } from "../utils/addressProtocol";
import { generateQrMatrix, type QrMatrix } from "../utils/qrCode";
import {
  formatTransactionUnixTime,
  transactionHistoryDirectionLabel,
  transactionHistoryKindLabel,
  transactionHistorySignedAmount,
  transactionHistoryTitle,
  transactionLocationLabel,
  transactionStatusLabel
} from "../utils/transactionDetail";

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

type ActivityFilterKey = "all" | "transparent" | "privacy";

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
  const nodeStatusSubtitle = formatRpcEndpoint(props.rpcUrl);
  const validatorSubtitle = props.nodeStatus?.head_height
    ? `同步高度 ${formatGroupedInteger(props.nodeStatus.head_height)}`
    : "等待同步数据";
  const privacySummaryText = props.privacyBalance
    ? `已解锁 · ${formatGroupedInteger(props.privacyBalance.spendable_note_count)} 个状态`
    : "已解锁 · 0 个状态";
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

  function handleCloseTransaction(): void {
    setSelectedTransaction(null);
    setSelectedDetail(null);
    setDetailError("");
    setDetailBusy(false);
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
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.topNavigation}>
          <View style={styles.topNavigationSide}>
            <View style={styles.navigationLogoFrame}>
              <AppLogo size={31} />
            </View>
          </View>
          <View style={styles.navigationSegment}>
            <View style={[styles.navigationSegmentItem, styles.navigationSegmentItemActive]}>
              <Text style={[styles.navigationSegmentText, styles.navigationSegmentTextActive]}>资产</Text>
            </View>
            <Pressable
              onPress={props.onOpenContracts}
              style={({ pressed }) => [styles.navigationSegmentItem, pressed ? styles.pressed : null]}
            >
              <Text style={styles.navigationSegmentText}>合约</Text>
            </Pressable>
          </View>
          <View style={[styles.topNavigationSide, styles.topNavigationActions]}>
            <Pressable
              onPress={() => setScannerModalVisible(true)}
              style={({ pressed }) => [styles.navigationIconButton, pressed ? styles.pressed : null]}
            >
              <Feather color={appTheme.colors.textPrimary} name="maximize" size={22} />
            </Pressable>
            <Pressable
              onPress={props.onOpenAccount}
              style={({ pressed }) => [styles.navigationIconButton, pressed ? styles.pressed : null]}
            >
              <Feather color={appTheme.colors.textPrimary} name="user" size={22} />
            </Pressable>
          </View>
        </View>

        <View style={styles.statusStrip}>
          <StatusSummaryItem
            icon={<View style={[styles.statusDot, { backgroundColor: appTheme.colors.green }]} />}
            subtitle={nodeStatusSubtitle}
            title={props.health?.ok ? "节点连接正常" : "节点等待连接"}
          />
          <StatusSummaryItem
            icon={<MaterialCommunityIcons color={appTheme.colors.greenText} name="shield-check-outline" size={19} />}
            subtitle={validatorSubtitle}
            title={`验证者 ${formatGroupedInteger(props.validatorCount)} 个`}
          />
          <StatusSummaryItem
            icon={<MaterialCommunityIcons color={appTheme.colors.purpleText} name="shield-lock-outline" size={19} />}
            subtitle={privacySummaryText}
            title="隐私账户"
            withoutDivider
          />
        </View>

        <View style={styles.balanceCard}>
          <View style={styles.balanceHeaderRow}>
            <View style={styles.balanceTitleGroup}>
              <View style={styles.balanceLabelRow}>
                <Text style={styles.balanceLabel}>总资产</Text>
                <Pressable onPress={() => setBalanceHidden((currentValue) => !currentValue)} style={styles.eyeButton}>
                  <Feather color={appTheme.colors.textOnDarkMuted} name={balanceHidden ? "eye-off" : "eye"} size={18} />
                </Pressable>
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.balanceValue}>
                {balanceHidden ? "••••••••" : formatDisplayTokenAmount(totalBalance)}
              </Text>
            </View>
          </View>

          <View style={styles.assetDetailBoard}>
            <View style={styles.assetSummaryBoard}>
              <AssetSummaryPanel
                accentColor={appTheme.colors.blueText}
                amount={balanceHidden ? "••••••" : formatDisplayTokenAmount(props.balance)}
                label="可发送"
                subtitle="lamports"
              />
              <View style={styles.assetSummaryDivider} />
              <AssetSummaryPanel
                accentColor={appTheme.colors.purpleText}
                amount={balanceHidden ? "••••••" : formatDisplayTokenAmount(props.privacyBalance?.available_lamports)}
                label="隐私可用"
                subtitle="lamports"
              />
            </View>
            <View style={styles.assetBoardDivider} />
            <View style={styles.tokenRow}>
              <View style={styles.tokenLeft}>
                <AppLogo size={38} />
                <View style={styles.tokenTextGroup}>
                  <Text style={styles.tokenTitle}>LAMPORTS</Text>
                  <Text style={styles.tokenSubtitle}>Solana 原生代币</Text>
                </View>
              </View>
              <View style={styles.tokenRight}>
                <Text numberOfLines={1} adjustsFontSizeToFit style={styles.tokenAmount}>
                  {balanceHidden ? "••••••" : formatDisplayTokenAmount(props.balance)}
                </Text>
                <Text style={styles.tokenAmountHint}>lamports</Text>
              </View>
            </View>
          </View>
        </View>

        <View style={styles.quickActionCard}>
          <QuickActionTile iconName="arrow-up-right" label="发送" onPress={props.onOpenTransfer} />
          <View style={styles.quickActionDivider} />
          <QuickActionTile iconName="download" label="接收" onPress={() => void handleOpenReceiveModal()} />
          <View style={styles.quickActionDivider} />
          <QuickActionTile iconName="shield" label="质押" onPress={props.onOpenStake} />
          <View style={styles.quickActionDivider} />
          <QuickActionTile iconName="maximize" label="扫码" onPress={() => setScannerModalVisible(true)} />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>链上合约</Text>
          <Pressable onPress={props.onOpenContracts} style={({ pressed }) => [styles.contractCountPill, pressed && styles.pressed]}>
            <Text style={styles.contractCountText}>共 {formatGroupedInteger(props.contractPrograms.length)} 个</Text>
            <Feather color={appTheme.colors.textPrimary} name="chevron-right" size={16} />
          </Pressable>
        </View>

        <Pressable onPress={props.onOpenContracts} style={({ pressed }) => [styles.contractCard, pressed && styles.pressed]}>
          {props.contractPrograms.length ? (
            props.contractPrograms.slice(0, 3).map((program, index) => (
              <ContractProgramRow
                isLast={index === Math.min(props.contractPrograms.length, 3) - 1}
                key={program.address}
                onCopy={() => void handleCopyValue(program.address, "合约地址已复制到剪贴板")}
                program={program}
              />
            ))
          ) : (
            <Text style={styles.emptyText}>暂无可执行合约</Text>
          )}
        </Pressable>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>最近活动</Text>
          <View style={styles.filterRow}>
            <FilterChip active={selectedFilter === "all"} label="全部" onPress={() => setSelectedFilter("all")} />
            <FilterChip active={selectedFilter === "transparent"} label="透明" onPress={() => setSelectedFilter("transparent")} />
            <FilterChip active={selectedFilter === "privacy"} label="隐私" onPress={() => setSelectedFilter("privacy")} />
            <Pressable onPress={() => setSelectedFilter("all")} style={styles.filterIconButton}>
              <Feather color={appTheme.colors.textSecondary} name="filter" size={18} />
            </Pressable>
          </View>
        </View>

        <View style={styles.activityCard}>
          {filteredTransactions.length ? (
            filteredTransactions.map((transaction, index) => (
              <ActivityRow
                index={index}
                isLast={index === filteredTransactions.length - 1}
                key={historyItemKey(transaction)}
                onCopy={() => void handleCopyValue(transaction.signature, "交易签名已复制到剪贴板")}
                onOpen={() => void handleOpenTransaction(transaction)}
                transaction={transaction}
              />
            ))
          ) : (
            <Text style={styles.emptyText}>暂无链上活动</Text>
          )}
          <Pressable
            onPress={props.transactionsHasMore ? () => void props.onLoadMoreTransactions() : undefined}
            style={styles.historyFooter}
          >
            <View style={styles.historyFooterContent}>
              <Text style={styles.historyFooterText}>
                {props.transactionsHasMore || filteredTransactions.length ? "查看全部记录" : "已加载全部记录"}
              </Text>
              <Feather color={appTheme.colors.textPrimary} name="chevron-right" size={18} />
            </View>
          </Pressable>
        </View>

        <Text style={styles.historyHint}>
          {props.transactionHistoryScope
            ? `索引范围：${props.transactionHistoryScope}`
            : "仅索引透明账户可见的余额变化，隐私 note 不进入公共地址历史。"}
        </Text>
      </ScrollView>

      <TransactionDetailModal
        detail={selectedDetail}
        detailBusy={detailBusy}
        detailError={detailError}
        onClose={handleCloseTransaction}
        onCopy={handleCopyValue}
        transaction={selectedTransaction}
      />
      <ReceiveAddressModal
        address={displayAddress}
        busy={qrBusy}
        onClose={() => setReceiveModalVisible(false)}
        onCopy={() => void handleCopyValue(displayAddress, "透明地址已复制到剪贴板")}
        qrMatrix={qrMatrix}
        visible={receiveModalVisible}
      />
      <FullscreenScanAddressModal
        onClose={() => setScannerModalVisible(false)}
        onScanned={handleScannedAddress}
        visible={scannerModalVisible}
      />
    </>
  );
}

function ContractProgramRow(props: {
  readonly program: ContractProgramResult;
  readonly isLast: boolean;
  readonly onCopy: () => void;
}): React.JSX.Element {
  return (
    <Pressable
      delayLongPress={400}
      onLongPress={props.onCopy}
      onPress={props.onCopy}
      style={({ pressed }) => [styles.contractRow, !props.isLast && styles.contractRowBorder, pressed && styles.pressed]}
    >
      <View style={styles.contractIconCircle}>
        <MaterialCommunityIcons color={appTheme.colors.blueText} name="code-braces" size={24} />
      </View>
      <View style={styles.contractCenter}>
        <View style={styles.contractTitleRow}>
          <Text numberOfLines={1} style={styles.contractTitle}>{formatShortValue(props.program.address, 8, 8)}</Text>
          <View style={styles.contractStatusBadge}>
            <Text style={styles.contractStatusText}>{props.program.executable ? "可执行" : "未冻结"}</Text>
          </View>
        </View>
        <Text numberOfLines={1} style={styles.contractMeta}>
          字节码 {formatGroupedInteger(props.program.data_length)} B · 保证金 {formatGroupedInteger(props.program.lamports)}
        </Text>
        <Text numberOfLines={1} style={styles.contractHash}>Hash {formatShortValue(props.program.code_hash, 10, 10)}</Text>
      </View>
      <Feather color={appTheme.colors.iconMuted} name="copy" size={19} />
    </Pressable>
  );
}

function StatusSummaryItem(props: {
  readonly title: string;
  readonly subtitle: string;
  readonly icon: React.ReactNode;
  readonly withoutDivider?: boolean;
}): React.JSX.Element {
  return (
    <View style={[styles.statusItem, props.withoutDivider && styles.statusItemLast]}>
      <View style={styles.statusTitleRow}>
        {props.icon}
        <Text numberOfLines={2} style={styles.statusTitle}>{props.title}</Text>
      </View>
      <Text numberOfLines={2} style={styles.statusSubtitle}>{props.subtitle}</Text>
    </View>
  );
}

function AssetSummaryPanel(props: {
  readonly label: string;
  readonly amount: string;
  readonly subtitle: string;
  readonly accentColor: string;
}): React.JSX.Element {
  return (
    <View style={[styles.assetSummaryPanel, { borderTopColor: props.accentColor }]}>
      <Text style={styles.assetSummaryLabel}>{props.label}</Text>
      <Text numberOfLines={1} adjustsFontSizeToFit style={styles.assetSummaryAmount}>{props.amount}</Text>
      <Text style={styles.assetSummarySubtitle}>{props.subtitle}</Text>
    </View>
  );
}

function QuickActionTile(props: {
  readonly label: string;
  readonly iconName: "arrow-up-right" | "download" | "maximize" | "shield";
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={({ pressed }) => [styles.actionTile, pressed && styles.pressed]}>
      <View style={styles.actionIconWrap}>
        <Feather color={appTheme.colors.textOnDark} name={props.iconName} size={23} />
      </View>
      <Text style={styles.actionLabel}>{props.label}</Text>
    </Pressable>
  );
}

function FilterChip(props: {
  readonly label: string;
  readonly active: boolean;
  readonly onPress: () => void;
}): React.JSX.Element {
  return (
    <Pressable onPress={props.onPress} style={[styles.filterChip, props.active && styles.filterChipActive]}>
      <Text style={[styles.filterChipText, props.active && styles.filterChipTextActive]}>{props.label}</Text>
    </Pressable>
  );
}

function ActivityRow(props: {
  readonly transaction: AccountTransactionRecordResult;
  readonly index: number;
  readonly isLast: boolean;
  readonly onOpen: () => void;
  readonly onCopy: () => void;
}): React.JSX.Element {
  const isIncoming = props.transaction.direction === "incoming";

  return (
    <View style={[styles.activityRow, !props.isLast && styles.activityRowBorder]}>
      <Pressable
        delayLongPress={400}
        onLongPress={props.onCopy}
        onPress={props.onOpen}
        style={({ pressed }) => [styles.activityBodyPressable, pressed && styles.pressed]}
      >
        <ActivityLeadingIcon transaction={props.transaction} />
        <View style={styles.activityCenter}>
          <Text style={styles.activityTitle}>{activityRowTitle(props.transaction)}</Text>
          <Text numberOfLines={1} style={styles.activitySubtitle}>{activityRowSubtitle(props.transaction)}</Text>
          <View style={[styles.routeBadge, props.transaction.kind === "transfer" ? styles.routeBadgeBlue : styles.routeBadgePurple]}>
            <Text style={[styles.routeBadgeText, props.transaction.kind === "transfer" ? styles.routeBadgeTextBlue : styles.routeBadgeTextPurple]}>
              {routeLabel(props.transaction)}
            </Text>
          </View>
        </View>
        <View style={styles.activityRight}>
          <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.activityAmount, isIncoming && styles.activityAmountPositive]}>
            {formatDisplaySignedAmount(props.transaction)}
          </Text>
          <View style={styles.activityMetaRow}>
            <Text style={styles.activityTime}>{formatRelativeTime(props.transaction.submit_time_unix_milli)}</Text>
            <Text style={styles.activityStatus}>{transactionStatusLabel(props.transaction.status)}</Text>
          </View>
        </View>
      </Pressable>
      <Pressable onPress={props.onCopy} style={({ pressed }) => [styles.activityCopyButton, pressed && styles.pressed]}>
        <Feather color={appTheme.colors.iconMuted} name="copy" size={20} />
      </Pressable>
    </View>
  );
}

function ActivityLeadingIcon(props: { readonly transaction: AccountTransactionRecordResult }): React.JSX.Element {
  if (props.transaction.kind === "privacy_deposit" || props.transaction.kind === "privacy_withdraw") {
    const iconColor = props.transaction.kind === "privacy_deposit" ? appTheme.colors.purpleText : appTheme.colors.greenText;
    const iconName = props.transaction.kind === "privacy_deposit" ? "shield-plus-outline" : "shield-check-outline";
    return (
      <View style={styles.activityIconCircle}>
        <MaterialCommunityIcons color={iconColor} name={iconName} size={24} />
      </View>
    );
  }

  return (
    <View style={styles.activityIconCircle}>
      <Feather
        color={appTheme.colors.greenText}
        name={props.transaction.direction === "incoming" ? "arrow-down" : "arrow-up"}
        size={24}
      />
    </View>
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
    <Modal animationType="slide" onRequestClose={props.onClose} transparent visible={props.visible}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <Text style={styles.modalTitle}>接收资产</Text>
              <Text style={styles.modalSubtitle}>向对方展示二维码，或复制透明收款地址。</Text>
            </View>
            <Pressable onPress={props.onClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>关闭</Text>
            </Pressable>
          </View>

          <View style={styles.qrPanel}>
            {props.busy ? (
              <View style={styles.qrLoadingBox}>
                <ActivityIndicator color={appTheme.colors.green} />
                <Text style={styles.loadingText}>正在生成二维码</Text>
              </View>
            ) : null}
            {!props.busy && props.qrMatrix.length ? (
              <QrCodeMatrix matrix={props.qrMatrix} />
            ) : null}
          </View>

          <View style={styles.receiveAddressBox}>
            <Text style={styles.detailLabel}>透明收款地址</Text>
            <Text selectable style={styles.receiveAddressText}>{props.address}</Text>
          </View>

          <Pressable onPress={props.onCopy} style={styles.primaryModalButton}>
            <Text style={styles.primaryModalButtonText}>复制地址</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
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

function ScanAddressModal(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onScanned: (address: string) => void;
}): React.JSX.Element {
  const [permission, requestPermission] = useCameraPermissions();

  return (
    <Modal animationType="slide" onRequestClose={props.onClose} transparent visible={props.visible}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <Text style={styles.modalTitle}>扫描二维码</Text>
              <Text style={styles.modalSubtitle}>支持收款地址和合约部署请求。</Text>
            </View>
            <Pressable onPress={props.onClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>关闭</Text>
            </Pressable>
          </View>

          {!permission?.granted ? (
            <View style={styles.cameraPermissionBox}>
              <Text style={styles.helperText}>需要相机权限才能扫描二维码。</Text>
              <Pressable onPress={() => void requestPermission()} style={styles.primaryModalButton}>
                <Text style={styles.primaryModalButtonText}>授权相机</Text>
              </Pressable>
            </View>
          ) : (
            <View style={styles.cameraBox}>
              <CameraView
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={(result: BarcodeScanningResult) => props.onScanned(result.data)}
                style={styles.cameraView}
              />
              <View pointerEvents="none" style={styles.scanFrame} />
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}

function FullscreenScanAddressModal(props: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onScanned: (address: string) => void;
}): React.JSX.Element {
  const [permission, requestPermission] = useCameraPermissions();
  const cameraGranted = permission?.granted === true;

  return (
    <Modal animationType="fade" onRequestClose={props.onClose} transparent visible={props.visible}>
      <View style={styles.scannerFullOverlay}>
        {cameraGranted ? (
          <CameraView
            barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
            onBarcodeScanned={(result: BarcodeScanningResult) => props.onScanned(result.data)}
            style={styles.scannerCameraFullscreen}
          />
        ) : (
          <View style={styles.scannerCameraFallback} />
        )}

        <View style={styles.scannerBackdrop} />

        <View style={styles.scannerHeaderBar}>
          <View style={styles.scannerHeaderCopy}>
            <Text style={styles.scannerHeaderTitle}>扫描二维码</Text>
            <Text style={styles.scannerHeaderSubtitle}>二维码放在整屏中央识别框内即可自动扫描。</Text>
          </View>
          <Pressable onPress={props.onClose} style={({ pressed }) => [styles.scannerClosePill, pressed ? styles.pressed : null]}>
            <Text style={styles.scannerCloseText}>关闭</Text>
          </Pressable>
        </View>

        {cameraGranted ? (
          <>
            <View pointerEvents="none" style={styles.scannerMask}>
              <View style={styles.scannerMaskTop} />
              <View style={styles.scannerMaskMiddle}>
                <View style={styles.scannerMaskSide} />
                <View style={styles.scannerMaskHole} />
                <View style={styles.scannerMaskSide} />
              </View>
              <View style={styles.scannerMaskBottom} />
            </View>
            <View pointerEvents="none" style={styles.scannerGuideCenter}>
              <View style={styles.scannerGuideStack}>
                <View style={styles.scannerGuideFrameOutline} />
                <Text style={styles.scannerGuideHint}>二维码放在中央识别框内</Text>
              </View>
            </View>
          </>
        ) : (
          <View style={styles.scannerPermissionWrap}>
            <View style={styles.scannerPermissionPanel}>
              <Text style={styles.scannerPermissionTitle}>需要相机权限</Text>
              <Text style={styles.scannerPermissionText}>授权后才能扫描收款地址和合约部署请求二维码。</Text>
              <Pressable onPress={() => void requestPermission()} style={styles.scannerPrimaryButton}>
                <Text style={styles.scannerPrimaryButtonText}>授权相机</Text>
              </Pressable>
            </View>
          </View>
        )}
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
  readonly onCopy: (value: string, successMessage: string) => Promise<void>;
}): React.JSX.Element {
  const transaction = props.transaction;

  return (
    <Modal animationType="slide" onRequestClose={props.onClose} transparent visible={transaction !== null}>
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <View style={styles.modalHeader}>
            <View style={styles.modalHeaderText}>
              <Text style={styles.modalTitle}>交易详情</Text>
              <Text style={styles.modalSubtitle}>{transaction ? transactionHistoryTitle(transaction) : ""}</Text>
            </View>
            <Pressable onPress={props.onClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>关闭</Text>
            </Pressable>
          </View>

          {transaction ? (
            <ScrollView contentContainerStyle={styles.modalContent}>
              <DetailRow label="签名" onCopy={() => void props.onCopy(transaction.signature, "交易签名已复制到剪贴板")} selectable value={transaction.signature} />
              <DetailRow label="类型" value={transactionHistoryKindLabel(transaction)} />
              <DetailRow label="方向" value={transactionHistoryDirectionLabel(transaction.direction)} />
              <DetailRow label="数量" value={`${transactionHistorySignedAmount(transaction)} lamports`} />
              <DetailRow label="路线" value={routeLabel(transaction)} />
              <DetailRow label="对手方" selectable value={transaction.counterparty || "--"} />
              <DetailRow label="提交时间" value={formatTransactionUnixTime(transaction.submit_time_unix_milli)} />
              <DetailRow label="区块高度" value={transaction.block_height ? String(transaction.block_height) : "--"} />
              <DetailRow label="Slot" value={transaction.slot ? String(transaction.slot) : "--"} />
              <DetailRow label="区块哈希" selectable value={transaction.blockhash || "--"} />
              <TransactionLookupState detail={props.detail} detailBusy={props.detailBusy} detailError={props.detailError} />
            </ScrollView>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

function TransactionLookupState(props: {
  readonly detail: TransactionDetailResult | null;
  readonly detailBusy: boolean;
  readonly detailError: string;
}): React.JSX.Element | null {
  if (props.detailBusy) {
    return (
      <View style={styles.loadingBox}>
        <ActivityIndicator color={appTheme.colors.green} />
        <Text style={styles.loadingText}>正在查询节点详情</Text>
      </View>
    );
  }
  if (props.detailError) {
    return <Text style={styles.errorText}>{props.detailError}</Text>;
  }
  if (!props.detail) {
    return null;
  }
  if (!props.detail.found) {
    return <Text style={styles.historyHint}>节点暂未找到这笔交易，可能仍在广播中或尚未同步。</Text>;
  }
  return (
    <>
      <DetailRow label="状态" value={transactionStatusLabel(props.detail.status)} />
      <DetailRow label="位置" value={transactionLocationLabel(props.detail.location)} />
      <DetailRow label="发送方" selectable value={props.detail.sender || "--"} />
      <DetailRow label="手续费" value={`${props.detail.fee_lamports} lamports`} />
      <DetailRow label="指令数" value={props.detail.instruction_count.toString()} />
      <DetailRow label="最近区块哈希" selectable value={props.detail.recent_blockhash || "--"} />
      <DetailRow label="账户列表" selectable value={props.detail.account_addresses?.join("\n") || "--"} />
    </>
  );
}

function DetailRow(props: {
  readonly label: string;
  readonly value: string;
  readonly selectable?: boolean;
  readonly onCopy?: () => void;
}): React.JSX.Element {
  return (
    <View style={styles.detailRow}>
      <View style={styles.detailHeader}>
        <Text style={styles.detailLabel}>{props.label}</Text>
        {props.onCopy ? (
          <Pressable onPress={props.onCopy} style={styles.copyButton}>
            <Text style={styles.copyButtonText}>复制</Text>
          </Pressable>
        ) : null}
      </View>
      <Text selectable={props.selectable} style={styles.detailValue}>{props.value}</Text>
    </View>
  );
}

function matchesActivityFilter(transaction: AccountTransactionRecordResult, filterKey: ActivityFilterKey): boolean {
  if (filterKey === "all") {
    return true;
  }
  if (filterKey === "transparent") {
    return transaction.kind === "transfer";
  }
  return transaction.kind === "privacy_deposit" || transaction.kind === "privacy_withdraw";
}

function routeLabel(transaction: AccountTransactionRecordResult): string {
  if (transaction.kind === "privacy_deposit") {
    return "透明 -> 隐私";
  }
  if (transaction.kind === "privacy_withdraw") {
    return "隐私 -> 透明";
  }
  return "透明 -> 透明";
}

function activityRowTitle(transaction: AccountTransactionRecordResult): string {
  if (transaction.kind === "privacy_deposit") {
    return "存入隐私";
  }
  if (transaction.kind === "privacy_withdraw") {
    return "提取到透明";
  }
  return transaction.direction === "incoming" ? "接收" : "发送";
}

function activityRowSubtitle(transaction: AccountTransactionRecordResult): string {
  if (transaction.kind === "privacy_deposit") {
    return "From 透明账户";
  }
  if (transaction.kind === "privacy_withdraw") {
    return "To 透明账户";
  }
  return transaction.counterparty ? formatShortValue(transaction.counterparty, 10, 10) : "链上交易";
}

function formatDisplayTokenAmount(value: bigint | string | null | undefined): string {
  if (value === null || value === undefined) {
    return "--";
  }
  return `${formatGroupedInteger(value)}.000000`;
}

function formatDisplaySignedAmount(transaction: AccountTransactionRecordResult): string {
  const prefix = transaction.direction === "incoming" ? "+" : "-";
  return `${prefix}${formatDisplayTokenAmount(transaction.amount_lamports)}`;
}

function historyItemKey(transaction: AccountTransactionRecordResult): string {
  return [
    transaction.signature,
    transaction.direction,
    transaction.kind,
    transaction.counterparty || "",
    transaction.amount_lamports,
    String(transaction.slot),
    String(transaction.block_height)
  ].join("|");
}

const styles = StyleSheet.create({
  content: {
    gap: 16,
    padding: appTheme.spacing.page,
    paddingBottom: 34
  },
  topNavigation: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between",
    minHeight: 46
  },
  topNavigationSide: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    width: 78
  },
  topNavigationActions: {
    gap: 8,
    justifyContent: "flex-end"
  },
  navigationLogoFrame: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: "rgba(255,255,255,0.72)",
    borderRadius: 11,
    borderWidth: 1,
    height: 38,
    justifyContent: "center",
    overflow: "hidden",
    width: 38
  },
  navigationSegment: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.control,
    borderWidth: 1,
    flex: 1,
    flexDirection: "row",
    maxWidth: 220,
    padding: 4
  },
  navigationSegmentItem: {
    alignItems: "center",
    borderRadius: 13,
    flex: 1,
    justifyContent: "center",
    minHeight: 36,
    paddingHorizontal: 12
  },
  navigationSegmentItemActive: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface
  },
  navigationSegmentText: {
    color: appTheme.colors.textSecondary,
    fontSize: 15,
    fontWeight: "800"
  },
  navigationSegmentTextActive: {
    color: appTheme.colors.textPrimary
  },
  navigationIconButton: {
    alignItems: "center",
    borderRadius: 13,
    height: 38,
    justifyContent: "center",
    width: 34
  },
  statusStrip: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    flexDirection: "row",
    paddingHorizontal: 8,
    paddingVertical: 14
  },
  statusItem: {
    borderRightColor: appTheme.colors.border,
    borderRightWidth: 1,
    flex: 1,
    gap: 5,
    minHeight: 66,
    paddingHorizontal: 7
  },
  statusItemLast: {
    borderRightWidth: 0
  },
  statusTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 5
  },
  statusDot: {
    borderRadius: appTheme.radius.pill,
    height: 10,
    width: 10
  },
  statusTitle: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 12,
    fontWeight: "800"
  },
  statusSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 11,
    lineHeight: 16
  },
  balanceCard: {
    ...darkSurfaceShadow,
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: "#1c1f24",
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    gap: 16,
    padding: 18
  },
  balanceHeaderRow: {
    alignItems: "flex-start",
    flexDirection: "row",
    gap: 10,
    justifyContent: "space-between"
  },
  balanceTitleGroup: {
    flex: 1
  },
  balanceLabelRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  balanceLabel: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 15,
    fontWeight: "700"
  },
  eyeButton: {
    padding: 2
  },
  balanceValue: {
    color: appTheme.colors.textOnDark,
    fontSize: 34,
    fontWeight: "800",
    marginTop: 8
  },
  assetDetailBoard: {
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderColor: appTheme.colors.borderStrong,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    overflow: "hidden"
  },
  assetSummaryBoard: {
    flexDirection: "row"
  },
  assetSummaryPanel: {
    backgroundColor: appTheme.colors.surfaceStrongSoft,
    borderTopWidth: 2,
    flex: 1,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 16
  },
  assetSummaryDivider: {
    backgroundColor: appTheme.colors.borderStrong,
    width: 1
  },
  assetBoardDivider: {
    backgroundColor: appTheme.colors.borderStrong,
    height: 1
  },
  assetSummaryLabel: {
    color: appTheme.colors.textOnDark,
    fontSize: 16,
    fontWeight: "800",
    textAlign: "center"
  },
  assetSummaryAmount: {
    color: appTheme.colors.textOnDark,
    fontSize: 17,
    fontWeight: "700",
    textAlign: "center"
  },
  assetSummarySubtitle: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12,
    textAlign: "center"
  },
  tokenRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between",
    padding: 14
  },
  tokenLeft: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12
  },
  tokenTextGroup: {
    gap: 2
  },
  tokenTitle: {
    color: appTheme.colors.textOnDark,
    fontSize: 17,
    fontWeight: "800"
  },
  tokenSubtitle: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12
  },
  tokenRight: {
    alignItems: "flex-end",
    flex: 1,
    gap: 2
  },
  tokenAmount: {
    color: appTheme.colors.textOnDark,
    fontSize: 17,
    fontWeight: "700"
  },
  tokenAmountHint: {
    color: appTheme.colors.textOnDarkMuted,
    fontSize: 12
  },
  quickActionCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    flexDirection: "row",
    overflow: "hidden",
    paddingHorizontal: 8,
    paddingVertical: 12
  },
  actionTile: {
    alignItems: "center",
    borderRadius: appTheme.radius.control,
    flex: 1,
    gap: 10,
    paddingHorizontal: 6,
    paddingVertical: 10
  },
  quickActionDivider: {
    alignSelf: "stretch",
    backgroundColor: appTheme.colors.border,
    marginVertical: 14,
    width: 1
  },
  actionIconWrap: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: "#1b1e23",
    borderRadius: appTheme.radius.tile,
    borderWidth: 1,
    height: 54,
    justifyContent: "center",
    width: 54
  },
  actionLabel: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800"
  },
  sectionHeader: {
    alignItems: "center",
    flexDirection: "row",
    gap: 12,
    justifyContent: "space-between"
  },
  sectionTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "800"
  },
  contractCountPill: {
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 8
  },
  contractCountText: {
    color: appTheme.colors.blueText,
    fontSize: 13,
    fontWeight: "800"
  },
  contractCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    overflow: "hidden"
  },
  contractRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 11,
    minHeight: 82,
    paddingHorizontal: 13,
    paddingVertical: 13
  },
  contractRowBorder: {
    borderBottomColor: appTheme.colors.border,
    borderBottomWidth: 1
  },
  contractIconCircle: {
    alignItems: "center",
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: appTheme.radius.pill,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  contractCenter: {
    flex: 1,
    gap: 5,
    minWidth: 0
  },
  contractTitleRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 8
  },
  contractTitle: {
    color: appTheme.colors.textPrimary,
    flex: 1,
    fontSize: 16,
    fontWeight: "800"
  },
  contractStatusBadge: {
    backgroundColor: appTheme.colors.blueSoft,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  contractStatusText: {
    color: appTheme.colors.blueText,
    fontSize: 11,
    fontWeight: "800"
  },
  contractMeta: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  contractHash: {
    color: appTheme.colors.textMuted,
    fontSize: 12
  },
  filterRow: {
    alignItems: "center",
    flexDirection: "row",
    flexShrink: 1,
    gap: 8
  },
  filterChip: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 12,
    paddingVertical: 9
  },
  filterChipActive: {
    backgroundColor: appTheme.colors.surfaceStrong
  },
  filterChipText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    fontWeight: "700"
  },
  filterChipTextActive: {
    color: appTheme.colors.textOnDark
  },
  filterIconButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceMuted,
    borderRadius: appTheme.radius.control,
    height: 38,
    justifyContent: "center",
    width: 38
  },
  activityCard: {
    ...surfaceShadow,
    backgroundColor: appTheme.colors.surface,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.section,
    borderWidth: 1,
    overflow: "hidden"
  },
  activityRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 13
  },
  activityRowBorder: {
    borderBottomColor: appTheme.colors.border,
    borderBottomWidth: 1
  },
  activityBodyPressable: {
    alignItems: "center",
    flex: 1,
    flexDirection: "row",
    gap: 11
  },
  activityIconCircle: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderColor: "#1b1e23",
    borderRadius: appTheme.radius.pill,
    borderWidth: 1,
    height: 46,
    justifyContent: "center",
    width: 46
  },
  activityCenter: {
    flex: 1,
    gap: 5
  },
  activityTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 17,
    fontWeight: "800"
  },
  activitySubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  routeBadge: {
    alignSelf: "flex-start",
    borderRadius: 8,
    paddingHorizontal: 9,
    paddingVertical: 5
  },
  routeBadgeBlue: {
    backgroundColor: appTheme.colors.blueSoft
  },
  routeBadgePurple: {
    backgroundColor: appTheme.colors.purpleSoft
  },
  routeBadgeText: {
    fontSize: 12,
    fontWeight: "800"
  },
  routeBadgeTextBlue: {
    color: appTheme.colors.blueText
  },
  routeBadgeTextPurple: {
    color: appTheme.colors.purpleText
  },
  activityRight: {
    alignItems: "flex-end",
    flex: 0.9,
    gap: 6
  },
  activityAmount: {
    color: appTheme.colors.textPrimary,
    fontSize: 16,
    fontWeight: "800"
  },
  activityAmountPositive: {
    color: appTheme.colors.greenText
  },
  activityMetaRow: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  activityTime: {
    color: appTheme.colors.textSecondary,
    fontSize: 12
  },
  activityStatus: {
    color: appTheme.colors.greenText,
    fontSize: 12,
    fontWeight: "800"
  },
  activityCopyButton: {
    alignItems: "center",
    borderRadius: appTheme.radius.control,
    height: 38,
    justifyContent: "center",
    width: 30
  },
  historyFooter: {
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 16
  },
  historyFooterContent: {
    alignItems: "center",
    flexDirection: "row",
    gap: 6
  },
  historyFooterText: {
    color: appTheme.colors.textPrimary,
    fontSize: 15,
    fontWeight: "700"
  },
  historyHint: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    lineHeight: 18
  },
  emptyText: {
    color: appTheme.colors.textSecondary,
    fontSize: 14,
    padding: 28,
    textAlign: "center"
  },
  pressed: {
    opacity: 0.82
  },
  modalOverlay: {
    backgroundColor: "rgba(17,18,20,0.24)",
    flex: 1,
    justifyContent: "flex-end"
  },
  modalCard: {
    backgroundColor: appTheme.colors.surface,
    borderTopLeftRadius: appTheme.radius.section,
    borderTopRightRadius: appTheme.radius.section,
    maxHeight: "88%",
    minHeight: "55%",
    paddingBottom: 24,
    paddingHorizontal: 18,
    paddingTop: 18
  },
  modalHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 12
  },
  modalHeaderText: {
    flex: 1,
    gap: 4,
    marginRight: 12
  },
  modalTitle: {
    color: appTheme.colors.textPrimary,
    fontSize: 22,
    fontWeight: "800"
  },
  modalSubtitle: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
  },
  closeButton: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 14,
    paddingVertical: 10
  },
  closeButtonText: {
    color: appTheme.colors.textOnDark,
    fontSize: 13,
    fontWeight: "700"
  },
  modalContent: {
    gap: 12,
    paddingBottom: 12
  },
  qrPanel: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceRaised,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    justifyContent: "center",
    marginBottom: 14,
    minHeight: 236,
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
  receiveAddressBox: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 8,
    marginBottom: 14,
    padding: 14
  },
  receiveAddressText: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 20
  },
  primaryModalButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.control,
    justifyContent: "center",
    minHeight: 50,
    paddingHorizontal: 16
  },
  primaryModalButtonText: {
    color: appTheme.colors.textOnDark,
    fontSize: 15,
    fontWeight: "800"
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
    paddingTop: 54,
    position: "absolute",
    right: 0,
    top: 0,
    left: 0,
    zIndex: 2
  },
  scannerHeaderCopy: {
    flex: 1,
    marginRight: 16
  },
  scannerHeaderTitle: {
    color: "#ffffff",
    fontSize: 24,
    fontWeight: "800"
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
    minHeight: 48,
    minWidth: 84,
    paddingHorizontal: 16
  },
  scannerCloseText: {
    color: "#ffffff",
    fontSize: 15,
    fontWeight: "800"
  },
  scannerMask: {
    ...StyleSheet.absoluteFillObject
  },
  scannerMaskTop: {
    backgroundColor: "rgba(0,0,0,0.36)",
    flex: 1
  },
  scannerMaskMiddle: {
    flexDirection: "row",
    height: 240
  },
  scannerMaskSide: {
    backgroundColor: "rgba(0,0,0,0.36)",
    flex: 1
  },
  scannerMaskHole: {
    height: 240,
    width: 240
  },
  scannerMaskBottom: {
    backgroundColor: "rgba(0,0,0,0.36)",
    flex: 1
  },
  scannerGuideCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center"
  },
  scannerGuideStack: {
    alignItems: "center",
    gap: 18
  },
  scannerGuideFrameOutline: {
    borderColor: appTheme.colors.neonGreen,
    borderRadius: 24,
    borderWidth: 4,
    height: 240,
    width: 240
  },
  scannerGuideHint: {
    color: "#ffffff",
    fontSize: 14,
    fontWeight: "600",
    textAlign: "center"
  },
  scannerPermissionWrap: {
    ...StyleSheet.absoluteFillObject,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24
  },
  scannerPermissionPanel: {
    backgroundColor: "rgba(16,17,20,0.88)",
    borderColor: "rgba(255,255,255,0.12)",
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 14,
    padding: 18,
    width: "100%"
  },
  scannerPermissionTitle: {
    color: "#ffffff",
    fontSize: 20,
    fontWeight: "800"
  },
  scannerPermissionText: {
    color: "rgba(255,255,255,0.76)",
    fontSize: 14,
    lineHeight: 20
  },
  scannerPrimaryButton: {
    alignItems: "center",
    backgroundColor: appTheme.colors.neonGreen,
    borderRadius: appTheme.radius.control,
    justifyContent: "center",
    minHeight: 52,
    paddingHorizontal: 16
  },
  scannerPrimaryButtonText: {
    color: "#08150c",
    fontSize: 15,
    fontWeight: "800"
  },
  cameraPermissionBox: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderColor: appTheme.colors.border,
    borderRadius: appTheme.radius.card,
    borderWidth: 1,
    gap: 14,
    padding: 16
  },
  cameraBox: {
    backgroundColor: appTheme.colors.surfaceStrong,
    borderRadius: appTheme.radius.card,
    height: 340,
    overflow: "hidden"
  },
  cameraView: {
    flex: 1
  },
  scanFrame: {
    borderColor: appTheme.colors.neonGreen,
    borderRadius: 18,
    borderWidth: 3,
    height: 210,
    left: "50%",
    marginLeft: -105,
    marginTop: -105,
    position: "absolute",
    top: "50%",
    width: 210
  },
  helperText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13,
    lineHeight: 19
  },
  detailRow: {
    backgroundColor: appTheme.colors.surfaceMuted,
    borderRadius: appTheme.radius.card,
    gap: 6,
    padding: 14
  },
  detailHeader: {
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "space-between"
  },
  detailLabel: {
    color: appTheme.colors.textSecondary,
    fontSize: 12,
    fontWeight: "700"
  },
  detailValue: {
    color: appTheme.colors.textPrimary,
    fontSize: 13,
    lineHeight: 20
  },
  copyButton: {
    backgroundColor: appTheme.colors.surface,
    borderRadius: appTheme.radius.control,
    paddingHorizontal: 10,
    paddingVertical: 6
  },
  copyButtonText: {
    color: appTheme.colors.textPrimary,
    fontSize: 12,
    fontWeight: "700"
  },
  loadingBox: {
    alignItems: "center",
    gap: 8,
    paddingVertical: 20
  },
  loadingText: {
    color: appTheme.colors.textSecondary,
    fontSize: 13
  },
  errorText: {
    color: appTheme.colors.redText,
    fontSize: 13,
    lineHeight: 20
  }
});
