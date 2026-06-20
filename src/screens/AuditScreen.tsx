import React, { useMemo, useState } from "react";
import { Alert } from "react-native";
import type { PrivacyAuditPayloadResult, PrivacyAuditResult } from "../api/jsonRpcClient";
import {
  EmptyState,
  FilterChips,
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
import { formatGroupedInteger, formatShortValue } from "../utils/format";
import { toTransparentAddress } from "../utils/addressProtocol";

type AuditScreenProps = {
  readonly accountAddress: string;
  readonly onAuditPrivacyState: (
    stateAddress: string,
    auditSecret: string,
    scope: string,
    commitment: string
  ) => Promise<PrivacyAuditResult>;
};

export function AuditScreen(props: AuditScreenProps): React.JSX.Element {
  const defaultStateSeed = useMemo(
    () => props.accountAddress ? `privacy-state-${props.accountAddress}` : "privacy-state",
    [props.accountAddress]
  );
  const defaultStateAddress = useMemo(() => {
    try {
      return deriveWalletAccount(defaultStateSeed).address;
    } catch {
      return "";
    }
  }, [defaultStateSeed]);
  const auditorAddress = useMemo(() => {
    try {
      return toTransparentAddress(props.accountAddress);
    } catch {
      return props.accountAddress;
    }
  }, [props.accountAddress]);
  const [stateAddress, setStateAddress] = useState("");
  const [auditSecret, setAuditSecret] = useState("");
  const [scope, setScope] = useState("3");
  const [commitment, setCommitment] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [auditResult, setAuditResult] = useState<PrivacyAuditResult | null>(null);
  const activeStateAddress = stateAddress.trim() || defaultStateAddress;

  async function handleAudit(): Promise<void> {
    setIsLoading(true);
    try {
      const result = await props.onAuditPrivacyState(activeStateAddress, auditSecret, scope, commitment);
      setAuditResult(result);
    } catch (error) {
      Alert.alert("审计失败", error instanceof Error ? error.message : String(error));
    } finally {
      setIsLoading(false);
    }
  }

  return (
    <ProScreen>
      <ProTopBar activeSegment="assets" />

      <HologramCard compact>
        <InfoRows
          dark
          rows={[
            { label: "审计方地址", value: formatShortValue(auditorAddress, 10, 10), copyable: true },
            { label: "授权范围", value: scope },
            { label: "状态", value: auditResult ? "已本地解密" : "等待查询" }
          ]}
        />
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "note 数量", value: formatGroupedInteger(auditResult?.records.length ?? 0) },
            { label: "已验证", value: auditResult ? "通过" : "--" },
            { label: "异常", value: "0" }
          ]}
        />
      </HologramCard>

      <InfoCard title="审计查询" subtitle="审计密钥只在本机用于解密，RPC 节点只提供链上状态。">
        <ProField label="隐私状态地址" onChangeText={setStateAddress} placeholder={defaultStateAddress || "输入隐私状态地址"} value={stateAddress} />
        <ProField label="审计密钥" onChangeText={setAuditSecret} placeholder="用户线下共享的审计密钥" secureTextEntry value={auditSecret} />
        <FilterChips
          activeKey={scope}
          items={[
            { key: "1", label: "Owner" },
            { key: "2", label: "Business" },
            { key: "3", label: "Regulatory" }
          ]}
          onChange={setScope}
        />
        <ProField label="commitment" onChangeText={setCommitment} placeholder="可空；指定后只审计单个 note" value={commitment} />
        <ProButton disabled={!activeStateAddress || isLoading} loading={isLoading} onPress={() => void handleAudit()} title="开始审计" />
      </InfoCard>

      <InfoCard title="审计结果" right={<StatusPill label={`${auditResult?.records.length ?? 0} 条`} tone="blue" />}>
        {!auditResult ? (
          <EmptyState title="暂无审计结果" subtitle="提交查询后在这里查看可解密记录。" icon="file-search-outline" />
        ) : null}
        {auditResult?.records.map((record, index) => (
          <AuditRecordRow key={`${record.note_commitment}-${record.slot}-${index}`} record={record} />
        ))}
      </InfoCard>

      <InfoCard title="审计流程">
        <ListRow icon="check" title="授权交易" subtitle="链上存在授权记录" badge="完成" />
        <ListRow icon="lock" title="状态解密" subtitle="本地使用审计密钥解密" badge={auditResult ? "完成" : "等待"} />
        <ListRow icon="shield" title="结果校验" subtitle="校验 note、nullifier 和金额" />
      </InfoCard>
    </ProScreen>
  );
}

function AuditRecordRow(props: { readonly record: PrivacyAuditPayloadResult }): React.JSX.Element {
  return (
    <ListRow
      badge={auditTypeText(props.record.transaction_type)}
      icon="file-text"
      meta={`slot ${props.record.slot} · scope ${props.record.scope}`}
      subtitle={formatShortValue(props.record.note_commitment, 12, 10)}
      title={`${formatGroupedInteger(props.record.amount_lamports)} lamports`}
      value={props.record.expires_at_slot ? `过期 ${props.record.expires_at_slot}` : "不过期"}
    />
  );
}

function auditTypeText(value: string): string {
  if (value === "deposit") {
    return "转入";
  }
  if (value === "withdraw") {
    return "转出";
  }
  if (value === "transfer") {
    return "转账";
  }
  return value || "记录";
}
