import React, { useEffect, useMemo, useState } from "react";
import { Alert } from "react-native";
import type { PrivacyBalanceResult, PrivacyStateResult } from "../api/jsonRpcClient";
import {
  ActionGrid,
  EmptyState,
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  ProButton,
  ProField,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import { deriveWalletAccount } from "../domain/wallet";
import type { AutoTransferParams } from "../hooks/usePosWallet";
import { formatGroupedInteger, formatShortValue } from "../utils/format";

type PrivacyScreenProps = {
  readonly accountAddress: string;
  readonly busyScope: string;
  readonly privacyState: PrivacyStateResult | null;
  readonly privacyBalance: PrivacyBalanceResult | null;
  readonly routeInspectionMessage: string;
  readonly onRefreshState: (stateAddress: string, silent?: boolean) => Promise<void>;
  readonly onInspectRoute: (params: AutoTransferParams) => Promise<void>;
  readonly onAutoTransfer: (params: AutoTransferParams) => Promise<void>;
  readonly onOpenAudit: () => void;
  readonly onAuthorizeAudit: (
    stateAddress: string,
    commitment: string,
    auditor: string,
    auditSecret: string,
    scope: string,
    expiresAtSlot: string
  ) => Promise<void>;
};

const AUTO_REFRESH_INTERVAL_MILLIS = 8000;

export function PrivacyScreen(props: PrivacyScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(
    () => props.accountAddress ? `privacy-state-${props.accountAddress}` : "privacy-state",
    [props.accountAddress]
  );
  const [stateSeed, setStateSeed] = useState(defaultStateSeed);
  const [destinationAddress, setDestinationAddress] = useState("");
  const [lamports, setLamports] = useState("1");
  const [commitment, setCommitment] = useState("");
  const [auditor, setAuditor] = useState("");
  const [auditSecret, setAuditSecret] = useState("");
  const [scope, setScope] = useState("3");
  const [expiresAtSlot, setExpiresAtSlot] = useState("0");
  const activeStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(stateSeed).address;
    } catch {
      return "";
    }
  }, [stateSeed]);
  const visibleNotes = useMemo(() => {
    if (!props.privacyState || !props.accountAddress) {
      return [];
    }
    return props.privacyState.notes.filter((note) => note.spend_authority === props.accountAddress);
  }, [props.accountAddress, props.privacyState]);
  const hasNetworkAction = props.busyScope.length > 0;
  const isRefreshingState = props.busyScope === "privacy_refresh";
  const isSendingTransfer = props.busyScope === "privacy_transfer";
  const isAuthorizingAudit = props.busyScope === "audit";

  useEffect(() => {
    setStateSeed(defaultStateSeed);
  }, [defaultStateSeed]);

  useEffect(() => {
    if (!activeStateAddress) {
      return;
    }
    void props.onRefreshState(activeStateAddress, true);
    const timer = setInterval(() => void props.onRefreshState(activeStateAddress, true), AUTO_REFRESH_INTERVAL_MILLIS);
    return () => clearInterval(timer);
  }, [activeStateAddress, props.onRefreshState]);

  function buildAutoTransferParams(): AutoTransferParams {
    return {
      privacyStateSeed: stateSeed,
      privacyStateAddress: activeStateAddress,
      sourceCommitment: commitment,
      destinationAddress,
      lamports,
      nullifier: "",
      auditor,
      auditSecret,
      expiresAtSlot
    };
  }

  function submitAutoTransfer(): void {
    if (!destinationAddress.trim()) {
      Alert.alert("无法发送", "请输入收款地址。");
      return;
    }
    if (!/^\d+$/.test(lamports.trim()) || BigInt(lamports.trim()) <= 0n) {
      Alert.alert("无法发送", "请输入大于 0 的 lamports 数量。");
      return;
    }
    void props.onAutoTransfer(buildAutoTransferParams());
  }

  return (
    <ProScreen>
      <ProTopBar activeSegment="assets" />

      <HologramCard>
        <InfoRows
          dark
          rows={[
            { label: "隐私账户", value: "本地状态 + 链上 note" },
            { label: "状态地址", value: formatShortValue(activeStateAddress, 10, 10), copyable: true },
            { label: "审计授权", value: auditor ? "已配置" : "未开启" }
          ]}
        />
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "隐私可用", value: formatGroupedInteger(props.privacyBalance?.available_lamports) },
            { label: "已解锁", value: formatGroupedInteger(props.privacyBalance?.spendable_note_count) },
            { label: "状态数", value: formatGroupedInteger(props.privacyBalance?.state_note_count) }
          ]}
        />
      </HologramCard>

      <ActionGrid
        actions={[
          { icon: "download", label: "转入隐私", onPress: () => setDestinationAddress(activeStateAddress) },
          { icon: "send", label: "隐私转账", onPress: submitAutoTransfer },
          { icon: "upload", label: "转出透明", onPress: submitAutoTransfer },
          { icon: "file-text", label: "授权审计", onPress: props.onOpenAudit }
        ]}
      />

      <InfoCard title="隐私状态" subtitle="钱包本机派生状态地址，节点只提供链上状态。">
        <ProField label="隐私状态 seed" onChangeText={setStateSeed} placeholder={defaultStateSeed} value={stateSeed} />
        <InfoRows
          rows={[
            { label: "状态地址", value: formatShortValue(activeStateAddress, 12, 10), copyable: true },
            { label: "commitment", value: commitment || "自动选择" },
            { label: "路由结果", value: props.routeInspectionMessage || "未检查" }
          ]}
        />
        <ProButton
          disabled={!activeStateAddress || (hasNetworkAction && !isRefreshingState)}
          loading={isRefreshingState}
          onPress={() => void props.onRefreshState(activeStateAddress)}
          title="刷新隐私状态"
          tone="outline"
        />
      </InfoCard>

      <InfoCard title="四路由发送" subtitle="支持透明、隐私、隐私转透明和隐私转隐私。">
        <ProField label="收款地址" onChangeText={setDestinationAddress} placeholder="t 地址或 z 隐私地址" value={destinationAddress} />
        <ProField keyboardType="number-pad" label="发送数量" onChangeText={setLamports} placeholder="lamports" value={lamports} />
        <ProField label="来源 commitment" onChangeText={setCommitment} placeholder="可空；自动选择可花 note" value={commitment} />
        <ProButton
          disabled={hasNetworkAction && !isSendingTransfer}
          loading={isSendingTransfer}
          onPress={submitAutoTransfer}
          title="自动发送"
        />
      </InfoCard>

      <InfoCard title="审计授权" right={<StatusPill label={scope} tone="purple" />}>
        <ProField label="审计方地址" onChangeText={setAuditor} placeholder="审计方地址" value={auditor} />
        <ProField label="审计密钥" onChangeText={setAuditSecret} placeholder="用户线下共享的审计密钥" secureTextEntry value={auditSecret} />
        <ProField keyboardType="number-pad" label="过期 slot" onChangeText={setExpiresAtSlot} placeholder="0 表示不过期" value={expiresAtSlot} />
        <ProField keyboardType="number-pad" label="范围" onChangeText={setScope} placeholder="1 owner / 2 business / 3 regulatory" value={scope} />
        <ProButton
          disabled={hasNetworkAction && !isAuthorizingAudit}
          loading={isAuthorizingAudit}
          onPress={() => void props.onAuthorizeAudit(activeStateAddress, commitment, auditor, auditSecret, scope, expiresAtSlot)}
          title="追加审计授权"
          tone="outline"
        />
      </InfoCard>

      <InfoCard title="当前持有 Notes">
        {visibleNotes.length ? visibleNotes.slice(0, 6).map((note) => (
          <ListRow
            badge={note.spent ? "已花费" : "可花费"}
            key={note.commitment}
            icon={note.spent ? "archive" : "check-circle"}
            onPress={() => !note.spent && setCommitment(note.commitment)}
            subtitle={formatShortValue(note.commitment, 12, 10)}
            title={`${formatGroupedInteger(note.amount)} lamports`}
            value={`审计 ${note.audit_records.length}`}
          />
        )) : (
          <EmptyState title="暂无可见 note" subtitle="转入隐私资产后会显示在这里。" />
        )}
      </InfoCard>
    </ProScreen>
  );
}
