import type {
  AccountTransactionRecordResult,
  TransactionDetailResult
} from "../api/jsonRpcClient";

export function transactionStatusLabel(status: TransactionDetailResult["status"]): string {
  if (status === "pending") {
    return "待打包";
  }
  if (status === "confirmed") {
    return "已确认";
  }
  if (status === "finalized") {
    return "已最终确认";
  }
  return "未找到";
}

export function transactionLocationLabel(location: TransactionDetailResult["location"]): string {
  if (location === "mempool") {
    return "内存池";
  }
  if (location === "block") {
    return "区块";
  }
  return "未知";
}

export function transactionHistoryTitle(record: AccountTransactionRecordResult): string {
  if (record.kind === "transfer") {
    return record.direction === "incoming" ? "收款" : "转账";
  }
  if (record.kind === "privacy_deposit") {
    return "转入隐私";
  }
  if (record.kind === "privacy_withdraw") {
    return "转出隐私";
  }
  if (record.kind === "validator_register") {
    return record.direction === "incoming" ? "收到验证者注册" : "验证者注册";
  }
  if (record.kind === "stake_deposit") {
    return record.direction === "incoming" ? "收到质押" : "发起质押";
  }
  if (record.kind === "stake_withdraw") {
    return record.direction === "incoming" ? "收到解质押" : "发起解质押";
  }
  if (record.kind === "slash") {
    return "罚没";
  }
  return record.direction === "incoming" ? "收入" : "支出";
}

export function transactionHistoryKindLabel(record: AccountTransactionRecordResult): string {
  if (record.kind === "transfer") {
    return "透明转账";
  }
  if (record.kind === "privacy_deposit") {
    return "透明转入隐私";
  }
  if (record.kind === "privacy_withdraw") {
    return "隐私转出透明";
  }
  if (record.kind === "validator_register") {
    return "验证者注册";
  }
  if (record.kind === "stake_deposit") {
    return "质押";
  }
  if (record.kind === "stake_withdraw") {
    return "解质押";
  }
  if (record.kind === "slash") {
    return "罚没";
  }
  return "链上变更";
}

export function transactionHistoryDirectionLabel(direction: AccountTransactionRecordResult["direction"]): string {
  return direction === "incoming" ? "收入" : "支出";
}

export function transactionHistorySignedAmount(record: AccountTransactionRecordResult): string {
  const prefix = record.direction === "incoming" ? "+" : "-";
  return `${prefix}${record.amount_lamports}`;
}

export function shortenTransactionValue(value: string): string {
  const trimmedValue = value.trim();
  if (trimmedValue.length <= 20) {
    return trimmedValue;
  }
  return `${trimmedValue.slice(0, 8)}...${trimmedValue.slice(-8)}`;
}

export function formatTransactionUnixTime(unixMillis: number): string {
  if (!Number.isFinite(unixMillis) || unixMillis <= 0) {
    return "--";
  }
  return new Date(unixMillis).toLocaleString();
}
