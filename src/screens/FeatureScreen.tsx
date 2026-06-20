import React, { useState } from "react";
import {
  FilterChips,
  HologramCard,
  InfoCard,
  InfoRows,
  ListRow,
  MetricGrid,
  PageHeader,
  ProButton,
  ProScreen,
  ProTopBar,
  StatusPill,
  type BottomTabKey,
  type InfoRowItem,
  type MetricItem,
  type TopSegment
} from "../components/ProfessionalUI";

export type FeatureKey =
  | "transaction-detail"
  | "block-detail"
  | "onchain-receipt"
  | "transaction-history"
  | "contract-call"
  | "contract-call-result"
  | "rwa-assets"
  | "cfd-trading"
  | "crypto-buy-sell"
  | "stock-token-trading"
  | "stock-token-detail"
  | "token-detail"
  | "chain-status"
  | "network-status"
  | "rpc-node-detail"
  | "validator-topology"
  | "fee-compute-status"
  | "system-alerts"
  | "governance-upgrade"
  | "global-search"
  | "notification-center"
  | "security-center"
  | "address-book"
  | "portfolio-analytics"
  | "order-center"
  | "nft-detail"
  | "stablecoin-mint-redeem"
  | "identity-kyc"
  | "authorization-management";

type FeatureDefinition = {
  readonly title: string;
  readonly subtitle: string;
  readonly activeSegment: TopSegment;
  readonly bottomTab: BottomTabKey;
  readonly badge: string;
  readonly heroRows: readonly InfoRowItem[];
  readonly metrics: readonly MetricItem[];
  readonly filters: readonly string[];
  readonly sections: readonly {
    readonly title: string;
    readonly subtitle?: string;
    readonly rows: readonly InfoRowItem[];
  }[];
  readonly listRows: readonly {
    readonly title: string;
    readonly subtitle: string;
    readonly value?: string;
    readonly badge?: string;
  }[];
  readonly primaryAction: string;
  readonly secondaryAction: string;
};

export function FeatureScreen(props: {
  readonly featureKey: FeatureKey;
  readonly onBack: () => void;
}): React.JSX.Element {
  const feature = FEATURE_DEFINITIONS[props.featureKey];
  const [activeFilter, setActiveFilter] = useState(feature.filters[0] ?? "全部");

  return (
    <ProScreen>
      <ProTopBar activeSegment={feature.activeSegment} />
      <PageHeader onBack={props.onBack} subtitle={feature.subtitle} title={feature.title} right={<StatusPill label={feature.badge} tone="blue" />} />

      <HologramCard>
        <InfoRows dark rows={feature.heroRows} />
        <MetricGrid dark columns={2} items={feature.metrics} />
      </HologramCard>

      {feature.filters.length ? (
        <InfoCard title="筛选">
          <FilterChips
            activeKey={activeFilter}
            items={feature.filters.map((filter) => ({ key: filter, label: filter }))}
            onChange={setActiveFilter}
          />
        </InfoCard>
      ) : null}

      {feature.sections.map((section) => (
        <InfoCard key={section.title} subtitle={section.subtitle} title={section.title}>
          <InfoRows rows={section.rows} />
        </InfoCard>
      ))}

      <InfoCard title="列表 / 记录">
        {feature.listRows.map((row) => (
          <ListRow
            badge={row.badge}
            icon="activity"
            key={`${row.title}-${row.subtitle}`}
            subtitle={row.subtitle}
            title={row.title}
            value={row.value}
          />
        ))}
      </InfoCard>

      <ProButton onPress={() => undefined} title={feature.primaryAction} />
      <ProButton onPress={() => undefined} title={feature.secondaryAction} tone="outline" />
    </ProScreen>
  );
}

export function featureBottomTab(featureKey: FeatureKey): BottomTabKey {
  return FEATURE_DEFINITIONS[featureKey].bottomTab;
}

export function featureTitle(featureKey: FeatureKey): string {
  return FEATURE_DEFINITIONS[featureKey].title;
}

const FEATURE_DEFINITIONS: Record<FeatureKey, FeatureDefinition> = {
  "transaction-detail": detailFeature("交易详情", "5k9...aP2", "资产", "Finalized", "透明转账", "1,180", "5,000"),
  "block-detail": detailFeature("区块详情", "Height 602 · Slot 1,180", "资产", "Finalized", "区块 602", "24 tx", "120,000"),
  "onchain-receipt": detailFeature("链上回执", "交易已提交并生成凭证", "资产", "Confirmed", "合约调用", "1,184", "5,000"),
  "transaction-history": listFeature("交易历史", "全部链上活动与本地签名记录", "资产", "资产", ["全部", "转账", "隐私", "合约", "DPoS", "交易", "RWA"]),
  "contract-call": contractFeature("合约详情", "POP 泡泡币 · ERC20-like", "调用", "Program ID", "transfer(to, amount)"),
  "contract-call-result": contractFeature("调用结果", "POP 泡泡币 · transfer", "Confirmed", "Compute", "12,420 CU"),
  "rwa-assets": marketFeature("RWA 现实资产", "资产证明、份额、收益状态", "合约", "KYC 已通过", "US Treasury 3M", "T+1"),
  "cfd-trading": marketFeature("CFD 差价合约", "杠杆、保证金、风险监控", "合约", "风险中", "SOL/USD", "强平价"),
  "crypto-buy-sell": marketFeature("买卖虚拟货币", "报价、兑换、链上结算", "资产", "最佳报价", "USDT → SOL", "滑点 0.5%"),
  "stock-token-trading": marketFeature("股票代币交易", "代币化证券 · 链上结算", "合约", "合格投资者", "AAPLx", "T+1"),
  "stock-token-detail": marketFeature("股票代币详情", "AAPLx · Apple Tokenized Stock", "合约", "盘中", "AAPLx", "持仓"),
  "token-detail": marketFeature("代币详情", "LAMPORTS · Solana 原生代币", "资产", "原生代币", "LAMPORTS", "活动"),
  "chain-status": opsFeature("链状态", "高度、最终性、出块状态", "DPoS", "运行正常", "Height 602", "TPS 1,248"),
  "network-status": opsFeature("网络状态", "RPC、P2P、转发链路", "DPoS", "转发正常", "101.35.87.31", "32ms"),
  "rpc-node-detail": opsFeature("RPC 节点详情", "公网入口 · bootnode-101", "账户", "正常", "public_rpc", "relay"),
  "validator-topology": opsFeature("验证者拓扑", "公网入口与内网验证者", "DPoS", "拓扑正常", "2/2", "29ms"),
  "fee-compute-status": opsFeature("费用与 Compute", "费率、执行预算、拥堵状态", "合约", "低拥堵", "5,000", "42%"),
  "system-alerts": opsFeature("系统告警", "链、网络、合约、安全事件", "账户", "正常", "0 活跃", "2 警告"),
  "governance-upgrade": opsFeature("治理与升级", "提案、投票、协议升级", "DPoS", "安全窗口", "v0.9.4", "2 提案"),
  "global-search": utilityFeature("全局搜索", "资产、合约、交易、区块", "资产", "索引正常", "1,180", "42,618"),
  "notification-center": utilityFeature("通知中心", "交易、合约、安全、网络", "账户", "实时同步", "未读 6", "链上回执 12"),
  "security-center": utilityFeature("安全中心", "私钥、本地签名、授权边界", "账户", "安全 92", "本地签名", "风险 1"),
  "address-book": utilityFeature("地址簿", "联系人、合约、验证者白名单", "账户", "本地加密", "28 地址", "14 受信任"),
  "portfolio-analytics": utilityFeature("资产组合", "配置、风险、收益归因", "资产", "稳健", "8 种资产", "24h +2.56%"),
  "order-center": utilityFeature("订单中心", "挂单、成交、赎回、执行请求", "合约", "进行中", "8 订单", "待签名 2"),
  "nft-detail": utilityFeature("NFT 详情", "Core NFT · #1024", "资产", "Verified", "SVM Genesis", "Token #1024"),
  "stablecoin-mint-redeem": utilityFeature("稳定币", "铸造、赎回、储备证明", "合约", "已验证", "USDS", "抵押率 156%"),
  "identity-kyc": utilityFeature("身份认证", "KYC、地区、合规权限", "账户", "L2", "KYC 通过", "权限矩阵"),
  "authorization-management": utilityFeature("授权管理", "合约、插件、会话、额度", "账户", "活跃授权", "9 个", "高风险 1")
};

function detailFeature(
  title: string,
  subtitle: string,
  tab: "资产" | "合约" | "DPoS" | "账户",
  badge: string,
  operation: string,
  slot: string,
  fee: string
): FeatureDefinition {
  return baseFeature(title, subtitle, tabToSegment(tab), tabToBottom(tab), badge, [
    { label: "操作", value: operation },
    { label: "Slot", value: slot },
    { label: "费用", value: `${fee} lamports` }
  ], [
    { label: "状态", value: badge },
    { label: "区块", value: "606" },
    { label: "签名", value: "5k9...aP2" },
    { label: "Compute", value: "12,420" }
  ]);
}

function listFeature(title: string, subtitle: string, tab: "资产", badge: string, filters: readonly string[]): FeatureDefinition {
  const feature = baseFeature(title, subtitle, "assets", "assets", badge, [
    { label: "本月交易", value: "156" },
    { label: "成功", value: "151" },
    { label: "处理中", value: "3" }
  ], [
    { label: "总费用", value: "0.024 SOL" },
    { label: "账户", value: "3GT9...T5S" },
    { label: "失败", value: "2" },
    { label: "导出", value: "CSV" }
  ]);
  return { ...feature, filters };
}

function contractFeature(title: string, subtitle: string, badge: string, metricA: string, metricB: string): FeatureDefinition {
  return baseFeature(title, subtitle, "contracts", "contracts", badge, [
    { label: "合约", value: "POP 泡泡币" },
    { label: "入口", value: metricB },
    { label: "权限", value: "本地签名" }
  ], [
    { label: metricA, value: "12,420" },
    { label: "费用", value: "5,000" },
    { label: "写集", value: "3 项" },
    { label: "事件", value: "2 条" }
  ]);
}

function marketFeature(
  title: string,
  subtitle: string,
  tab: "资产" | "合约",
  badge: string,
  market: string,
  settlement: string
): FeatureDefinition {
  return baseFeature(title, subtitle, tabToSegment(tab), tabToBottom(tab), badge, [
    { label: "市场", value: market },
    { label: "状态", value: badge },
    { label: "结算", value: settlement }
  ], [
    { label: "价格", value: "71.28" },
    { label: "24h", value: "+2.56%" },
    { label: "费用", value: "5,000" },
    { label: "风险", value: "已评估" }
  ]);
}

function opsFeature(
  title: string,
  subtitle: string,
  tab: "DPoS" | "合约" | "账户",
  badge: string,
  valueA: string,
  valueB: string
): FeatureDefinition {
  return baseFeature(title, subtitle, tabToSegment(tab), tabToBottom(tab), badge, [
    { label: "状态", value: badge },
    { label: "指标", value: valueA },
    { label: "实时", value: valueB }
  ], [
    { label: "健康", value: "正常" },
    { label: "高度", value: "1,180" },
    { label: "延迟", value: "32ms" },
    { label: "风险", value: "低" }
  ]);
}

function utilityFeature(
  title: string,
  subtitle: string,
  tab: "资产" | "合约" | "账户",
  badge: string,
  valueA: string,
  valueB: string
): FeatureDefinition {
  return baseFeature(title, subtitle, tabToSegment(tab), tabToBottom(tab), badge, [
    { label: "摘要", value: valueA },
    { label: "状态", value: badge },
    { label: "范围", value: valueB }
  ], [
    { label: "记录", value: "实时" },
    { label: "权限", value: "本地" },
    { label: "同步", value: "正常" },
    { label: "风险", value: "低" }
  ]);
}

function baseFeature(
  title: string,
  subtitle: string,
  activeSegment: TopSegment,
  bottomTab: BottomTabKey,
  badge: string,
  heroRows: readonly InfoRowItem[],
  metrics: readonly MetricItem[]
): FeatureDefinition {
  return {
    title,
    subtitle,
    activeSegment,
    bottomTab,
    badge,
    heroRows,
    metrics,
    filters: ["全部", "进行中", "已确认", "风险"],
    sections: [
      {
        title: "核心信息",
        subtitle: "按统一字段展示状态、签名、权限和费用。",
        rows: [
          { label: "签名 / Hash", value: "5k9...aP2", copyable: true },
          { label: "账户 / 合约", value: "3GT9...T5S", copyable: true },
          { label: "区块 / Slot", value: "606 / 1,184" },
          { label: "权限边界", value: "本地签名，RPC 不接触私钥" }
        ]
      },
      {
        title: "风险与费用",
        rows: [
          { label: "网络费", value: "5,000 lamports" },
          { label: "Compute", value: "12,420 / 200,000" },
          { label: "状态写集", value: "3 项" },
          { label: "风险", value: "已评估" }
        ]
      }
    ],
    listRows: [
      { title: "链上回执", subtitle: "Confirmed · slot 1,184", value: "查看", badge: "确认" },
      { title: "相关交易", subtitle: "Signature 5k9...aP2", value: "详情" },
      { title: "状态变更", subtitle: "写入账户、合约状态和费用", value: "3 项" }
    ],
    primaryAction: "刷新状态",
    secondaryAction: "复制详情"
  };
}

function tabToSegment(tab: "资产" | "合约" | "DPoS" | "账户"): TopSegment {
  return tab === "合约" ? "contracts" : "assets";
}

function tabToBottom(tab: "资产" | "合约" | "DPoS" | "账户"): BottomTabKey {
  if (tab === "合约") {
    return "contracts";
  }
  if (tab === "DPoS") {
    return "dpos";
  }
  if (tab === "账户") {
    return "account";
  }
  return "assets";
}
