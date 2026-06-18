import { parseProtocolAddress } from "./addressProtocol";

export type ValidationResult = {
  readonly valid: boolean;
  readonly message: string;
};

const HTTP_URL_PATTERN = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export function validateRpcUrl(value: string): ValidationResult {
  const rpcUrl = value.trim();
  if (!HTTP_URL_PATTERN.test(rpcUrl)) {
    return { valid: false, message: "RPC 地址必须是 http 或 https URL" };
  }
  return { valid: true, message: "" };
}

export function validateSeed(value: string): ValidationResult {
  if (value.trim().length < 3) {
    return { valid: false, message: "钱包 seed 至少 3 个字符" };
  }
  if (value.length > 256) {
    return { valid: false, message: "钱包 seed 不能超过 256 个字符" };
  }
  return { valid: true, message: "" };
}

export function validatePublicKey(value: string): ValidationResult {
  try {
    parseProtocolAddress(value);
    return { valid: true, message: "" };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { valid: false, message: `地址格式不合法: ${message}` };
  }
}

export function parseLamports(value: string): bigint {
  const trimmedValue = value.trim();
  if (!/^[1-9][0-9]*$/.test(trimmedValue)) {
    throw new Error("lamports 必须是正整数");
  }

  const lamports = BigInt(trimmedValue);
  if (lamports > BigInt("18446744073709551615")) {
    throw new Error("lamports 超出 uint64 上限");
  }
  return lamports;
}
