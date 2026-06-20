import React, { useMemo, useState } from "react";
import { Alert } from "react-native";
import type { ContractProgramResult } from "../api/jsonRpcClient";
import {
  EmptyState,
  FilterChips,
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  ProButton,
  ProScreen,
  ProTopBar,
  StatusPill
} from "../components/ProfessionalUI";
import type { FeatureKey } from "./FeatureScreen";
import { copyText } from "../utils/clipboard";
import { formatGroupedInteger, formatShortValue } from "../utils/format";

type ContractsScreenProps = {
  readonly contractPrograms: readonly ContractProgramResult[];
  readonly isBusy: boolean;
  readonly onOpenFeature?: (featureKey: FeatureKey) => void;
  readonly onRefresh: () => Promise<void>;
};

type ContractFilter = "all" | "erc20" | "nft" | "system";

export function ContractsScreen(props: ContractsScreenProps): React.JSX.Element {
  const [activeFilter, setActiveFilter] = useState<ContractFilter>("all");
  const contractSummary = useMemo(() => summarizeContracts(props.contractPrograms), [props.contractPrograms]);

  async function handleCopyValue(value: string, successMessage: string): Promise<void> {
    try {
      await copyText(value, successMessage);
    } catch (error) {
      Alert.alert("复制失败", error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <ProScreen>
      <ProTopBar activeSegment="contracts" />

      <HologramCard>
        <InfoRows
          dark
          rows={[
            { label: "工作台", value: "链上合约" },
            { label: "权限", value: "owner / caller" },
            { label: "入口", value: "部署、调用、查看" }
          ]}
        />
        <MetricGrid
          dark
          columns={3}
          items={[
            { label: "已部署", value: formatGroupedInteger(contractSummary.totalCount) },
            { label: "可执行", value: formatGroupedInteger(contractSummary.executableCount) },
            { label: "字节码", value: `${formatGroupedInteger(contractSummary.totalCodeBytes)} B` }
          ]}
        />
      </HologramCard>

      <InfoCard
        title="合约入口"
        subtitle="部署、调用、RWA、交易和授权都走本地签名确认。"
        right={<StatusPill label="SVM" tone="purple" />}
      >
        <ListRow materialIcon="file-code-outline" title="部署确认" subtitle="扫码 IDE 部署请求后本地签名" badge="通用" />
        <ListRow materialIcon="code-braces" onPress={() => props.onOpenFeature?.("contract-call")} title="合约调用" subtitle="选择入口、参数、compute 并签名提交" badge="VM" />
        <ListRow materialIcon="bank-outline" onPress={() => props.onOpenFeature?.("rwa-assets")} title="RWA 现实资产" subtitle="资产证明、份额、收益状态" />
        <ListRow materialIcon="chart-line" onPress={() => props.onOpenFeature?.("crypto-buy-sell")} title="买卖虚拟货币 / 股票代币 / CFD" subtitle="报价、费用、风险、结算状态" />
      </InfoCard>

      <InfoCard title="合约筛选" subtitle="按合约类型和状态快速定位。">
        <FilterChips
          activeKey={activeFilter}
          items={[
            { key: "all", label: "全部" },
            { key: "erc20", label: "ERC20-like" },
            { key: "nft", label: "NFT" },
            { key: "system", label: "系统" }
          ]}
          onChange={(key) => setActiveFilter(key as ContractFilter)}
        />
      </InfoCard>

      <InfoCard
        title="链上合约"
        subtitle="已部署 VM 字节码程序和系统合约。"
        right={<ProButton loading={props.isBusy} onPress={() => void props.onRefresh()} title="刷新" tone="outline" />}
      >
        {props.contractPrograms.length ? (
          props.contractPrograms.map((program) => (
            <ListRow
              badge={program.executable ? "可执行" : "冻结"}
              key={program.address}
              materialIcon="code-json"
              meta={`Hash ${formatShortValue(program.code_hash, 8, 8)}`}
              onPress={() => void handleCopyValue(program.address, "合约地址已复制到剪贴板")}
              subtitle={`${formatGroupedInteger(program.data_length)} B · 保证金 ${formatGroupedInteger(program.lamports)}`}
              title={formatShortValue(program.address, 10, 10)}
              value="调用"
            />
          ))
        ) : (
          <EmptyState title="暂无可执行合约" subtitle="部署成功后会出现在这里。" />
        )}
      </InfoCard>

      <InfoCard title="调用预览规范">
        <InfoRows
          rows={[
            { label: "必须展示", value: "Program ID / 入口 / 参数 / Compute" },
            { label: "签名前", value: "显示写集、费用、权限和风险" },
            { label: "结果页", value: "展示回执、事件日志和状态写集" }
          ]}
        />
      </InfoCard>

      <InfoCard title="统一页面库" subtitle="未来页面先按这套模板进入，避免 UI 风格漂移。">
        {FEATURE_ENTRIES.map((entry) => (
          <ListRow
            badge={entry.badge}
            icon="layers"
            key={entry.key}
            onPress={() => props.onOpenFeature?.(entry.key)}
            subtitle={entry.subtitle}
            title={entry.title}
            value="打开"
          />
        ))}
      </InfoCard>
    </ProScreen>
  );
}

const FEATURE_ENTRIES: readonly {
  readonly key: FeatureKey;
  readonly title: string;
  readonly subtitle: string;
  readonly badge?: string;
}[] = [
  { key: "transaction-detail", title: "交易详情", subtitle: "签名、费用、写集、确认状态", badge: "Tx" },
  { key: "block-detail", title: "区块详情", subtitle: "高度、Slot、交易和最终性" },
  { key: "onchain-receipt", title: "链上回执", subtitle: "凭证、事件日志、状态变更", badge: "Receipt" },
  { key: "transaction-history", title: "交易历史", subtitle: "全部链上活动与本地签名记录" },
  { key: "contract-call", title: "合约调用", subtitle: "参数、compute、写集和签名确认", badge: "VM" },
  { key: "contract-call-result", title: "调用结果", subtitle: "回执、事件日志、状态写集" },
  { key: "rwa-assets", title: "RWA 现实资产", subtitle: "证明、份额、收益状态" },
  { key: "cfd-trading", title: "CFD 差价合约", subtitle: "杠杆、保证金、强平线" },
  { key: "crypto-buy-sell", title: "买卖虚拟货币", subtitle: "报价、滑点、路由和手续费" },
  { key: "stock-token-trading", title: "股票代币交易", subtitle: "交易时段、合规和订单簿" },
  { key: "stock-token-detail", title: "股票代币详情", subtitle: "行情、持仓、托管证明" },
  { key: "token-detail", title: "代币详情", subtitle: "价格、活动、持仓和合约信息" },
  { key: "stablecoin-mint-redeem", title: "稳定币", subtitle: "铸造、赎回、储备证明" },
  { key: "nft-detail", title: "NFT 详情", subtitle: "元数据、合约、活动记录" },
  { key: "order-center", title: "订单中心", subtitle: "挂单、成交、赎回、执行请求" },
  { key: "chain-status", title: "链状态", subtitle: "高度、最终性、出块状态" },
  { key: "network-status", title: "网络状态", subtitle: "RPC、P2P、转发链路" },
  { key: "rpc-node-detail", title: "RPC 节点详情", subtitle: "公网入口、relay、安全边界" },
  { key: "validator-topology", title: "验证者拓扑", subtitle: "公网入口与内网验证者" },
  { key: "fee-compute-status", title: "费用与 Compute", subtitle: "费率、执行预算、拥堵状态" },
  { key: "system-alerts", title: "系统告警", subtitle: "链、网络、合约和安全事件" },
  { key: "governance-upgrade", title: "治理与升级", subtitle: "提案、投票、协议升级" },
  { key: "global-search", title: "全局搜索", subtitle: "资产、合约、交易、区块" },
  { key: "notification-center", title: "通知中心", subtitle: "交易、合约、安全提醒" },
  { key: "security-center", title: "安全中心", subtitle: "私钥、本地签名、授权边界" },
  { key: "address-book", title: "地址簿", subtitle: "联系人、合约、验证者白名单" },
  { key: "portfolio-analytics", title: "资产组合", subtitle: "配置、风险、收益归因" },
  { key: "identity-kyc", title: "身份认证", subtitle: "KYC、地区、合规权限" },
  { key: "authorization-management", title: "授权管理", subtitle: "合约、插件、会话、额度" }
];

function summarizeContracts(programs: readonly ContractProgramResult[]): {
  readonly totalCount: number;
  readonly executableCount: number;
  readonly totalCodeBytes: bigint;
} {
  let executableCount = 0;
  let totalCodeBytes = 0n;

  for (const program of programs) {
    if (program.executable) {
      executableCount += 1;
    }
    totalCodeBytes += parseNonNegativeInteger(program.data_length);
  }

  return {
    totalCount: programs.length,
    executableCount,
    totalCodeBytes
  };
}

function parseNonNegativeInteger(value: number | string | null | undefined): bigint {
  if (value === null || value === undefined) {
    return 0n;
  }
  if (typeof value === "number") {
    return Number.isSafeInteger(value) && value > 0 ? BigInt(value) : 0n;
  }
  const normalizedValue = value.trim();
  return /^\d+$/.test(normalizedValue) ? BigInt(normalizedValue) : 0n;
}
