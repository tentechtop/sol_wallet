import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";
import { bytesFromBase64 } from "../utils/byteEncoding";

const DEPLOY_REQUEST_TYPE = "svm_deploy_request";
const DEPLOY_REQUEST_COMPAT_TYPE = "svm_deploy";
const DEPLOY_REQUEST_TIMEOUT_MILLIS = 8000;
const MAX_DEPLOY_REQUEST_BYTES = 768 * 1024;

export type DeployRequestQRCode = {
  readonly type: "svm_deploy_request";
  readonly version: 1;
  readonly requestUrl: string;
  readonly bytecodeHash: string;
  readonly expiresAtUnixMillis: number;
};

export type LoadedDeployRequest = {
  readonly id: string;
  readonly requestUrl: string;
  readonly resultUrl: string;
  readonly rpcUrl: string;
  readonly chainId: string;
  readonly contractName: string;
  readonly bytecodeBase64: string;
  readonly bytecodeHash: string;
  readonly bytecodeLength: number;
  readonly manifest: ContractManifestSummary;
  readonly depositLamports: bigint;
  readonly expiresAtUnixMillis: number;
};

export type ContractManifestSummary = {
  readonly name: string;
  readonly version: string;
  readonly computeUnitLimit: string;
  readonly requiredSyscalls: readonly string[];
  readonly upgradeAuthority: string;
};

export type DeployRequestResult =
  | {
      readonly status: "submitted";
      readonly signature: string;
      readonly programAddress: string;
      readonly walletAddress: string;
      readonly submittedAtUnixMillis: number;
    }
  | {
      readonly status: "rejected";
      readonly walletAddress: string;
      readonly reason: string;
      readonly submittedAtUnixMillis: number;
    }
  | {
      readonly status: "failed";
      readonly walletAddress: string;
      readonly error: string;
      readonly submittedAtUnixMillis: number;
    };

type RawDeployRequest = Record<string, unknown>;

export function parseDeployRequestQRCode(value: string): DeployRequestQRCode | null {
  const trimmedValue = value.trim();
  if (trimmedValue.length === 0) {
    return null;
  }

  const parsedJson = parseJsonObject(trimmedValue);
  if (parsedJson) {
    return parseQRCodeObject(parsedJson);
  }

  if (trimmedValue.startsWith("svm-deploy://")) {
    return parseQRCodeUrl(trimmedValue);
  }

  if (trimmedValue.startsWith("http://") || trimmedValue.startsWith("https://")) {
    return {
      type: DEPLOY_REQUEST_TYPE,
      version: 1,
      requestUrl: trimmedValue,
      bytecodeHash: "",
      expiresAtUnixMillis: 0
    };
  }
  return null;
}

export function isDeployRequestQRCode(value: string): boolean {
  try {
    return parseDeployRequestQRCode(value) !== null;
  } catch {
    return looksLikeDeployRequest(value);
  }
}

export async function loadDeployRequestFromQRCode(value: string): Promise<LoadedDeployRequest> {
  const qrCode = parseDeployRequestQRCode(value);
  if (!qrCode) {
    throw new Error("二维码不是 SVM 合约部署请求");
  }
  const responseText = await fetchTextWithTimeout(qrCode.requestUrl);
  if (responseText.length > MAX_DEPLOY_REQUEST_BYTES) {
    throw new Error("部署请求过大");
  }
  const rawRequest = parseJsonObject(responseText);
  if (!rawRequest) {
    throw new Error("部署请求不是合法 JSON");
  }
  return normalizeDeployRequest(rawRequest, qrCode);
}

export async function postDeployRequestResult(request: LoadedDeployRequest, result: DeployRequestResult): Promise<void> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEPLOY_REQUEST_TIMEOUT_MILLIS);
  try {
    const response = await fetch(request.resultUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toWireDeployResult(result)),
      signal: controller.signal
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
  } finally {
    clearTimeout(timeout);
  }
}

function normalizeDeployRequest(rawRequest: RawDeployRequest, qrCode: DeployRequestQRCode): LoadedDeployRequest {
  const id = requiredString(rawRequest.id, "deploy id");
  const rpcUrl = requiredString(rawRequest.rpc_url ?? rawRequest.rpcUrl, "rpc url");
  const contractName = optionalString(rawRequest.contract_name ?? rawRequest.contractName, "未命名合约");
  const bytecodeBase64 = requiredString(rawRequest.bytecode_base64 ?? rawRequest.bytecodeBase64, "bytecode");
  const bytecodeBytes = bytesFromBase64(bytecodeBase64);
  const actualHash = bytesToHex(sha256(bytecodeBytes));
  const bytecodeHash = requiredString(rawRequest.bytecode_hash ?? rawRequest.bytecodeHash, "bytecode hash").toLowerCase();
  const qrHash = qrCode.bytecodeHash.trim().toLowerCase();
  const expiresAtUnixMillis = numberFromField(
    rawRequest.expires_at_unix_milli ?? rawRequest.expiresAtUnixMillis,
    "expires at"
  );

  validateRpcUrl(rpcUrl);
  validateHash(actualHash, bytecodeHash, "部署请求");
  if (qrHash.length > 0) {
    validateHash(actualHash, qrHash, "二维码");
  }
  if (qrCode.expiresAtUnixMillis > 0 && qrCode.expiresAtUnixMillis !== expiresAtUnixMillis) {
    throw new Error("二维码过期时间与部署请求不一致");
  }
  if (expiresAtUnixMillis <= Date.now()) {
    throw new Error("部署请求已过期");
  }

  return {
    id,
    requestUrl: qrCode.requestUrl,
    resultUrl: optionalString(
      rawRequest.result_url ?? rawRequest.resultUrl,
      `${qrCode.requestUrl.replace(/\/$/, "")}/result`
    ),
    rpcUrl,
    chainId: optionalString(rawRequest.chain_id ?? rawRequest.chainId, ""),
    contractName,
    bytecodeBase64,
    bytecodeHash,
    bytecodeLength: bytecodeBytes.length,
    manifest: normalizeManifest(rawRequest.manifest, rawRequest.manifest_json ?? rawRequest.manifestJson),
    depositLamports: bigintFromField(rawRequest.deposit_lamports ?? rawRequest.depositLamports ?? 0, "deploy deposit"),
    expiresAtUnixMillis
  };
}

function parseQRCodeObject(value: RawDeployRequest): DeployRequestQRCode | null {
  const type = optionalString(value.type, "");
  if (type !== DEPLOY_REQUEST_TYPE && type !== DEPLOY_REQUEST_COMPAT_TYPE) {
    return null;
  }
  const version = numberFromField(value.version ?? 1, "deploy qr version");
  if (version !== 1) {
    throw new Error(`不支持的部署二维码版本 ${version}`);
  }
  return {
    type: DEPLOY_REQUEST_TYPE,
    version: 1,
    requestUrl: requiredString(value.request_url ?? value.requestUrl, "request url"),
    bytecodeHash: optionalString(value.bytecode_hash ?? value.bytecodeHash, "").toLowerCase(),
    expiresAtUnixMillis: numberFromField(value.expires_at_unix_milli ?? value.expiresAtUnixMillis ?? 0, "expires at")
  };
}

function looksLikeDeployRequest(value: string): boolean {
  const trimmedValue = value.trim();
  return trimmedValue.startsWith("svm-deploy://")
    || trimmedValue.includes(DEPLOY_REQUEST_TYPE)
    || trimmedValue.includes(DEPLOY_REQUEST_COMPAT_TYPE);
}

function parseQRCodeUrl(value: string): DeployRequestQRCode {
  const parsedUrl = new URL(value);
  const requestUrl = parsedUrl.searchParams.get("request_url") ?? parsedUrl.searchParams.get("requestUrl") ?? "";
  return {
    type: DEPLOY_REQUEST_TYPE,
    version: 1,
    requestUrl: requiredString(requestUrl, "request url"),
    bytecodeHash: optionalString(parsedUrl.searchParams.get("bytecode_hash") ?? parsedUrl.searchParams.get("bytecodeHash"), "").toLowerCase(),
    expiresAtUnixMillis: numberFromField(parsedUrl.searchParams.get("expires_at_unix_milli") ?? parsedUrl.searchParams.get("expiresAtUnixMillis") ?? 0, "expires at")
  };
}

function normalizeManifest(rawManifest: unknown, rawManifestJson: unknown): ContractManifestSummary {
  const manifest = objectFromManifest(rawManifest, rawManifestJson);
  return {
    name: optionalString(manifest.name, ""),
    version: optionalString(manifest.version, ""),
    computeUnitLimit: optionalString(manifest.compute_unit_limit ?? manifest.computeUnitLimit, ""),
    requiredSyscalls: stringArrayFromField(manifest.required_syscalls ?? manifest.requiredSyscalls),
    upgradeAuthority: optionalString(manifest.upgrade_authority ?? manifest.upgradeAuthority, "")
  };
}

function objectFromManifest(rawManifest: unknown, rawManifestJson: unknown): RawDeployRequest {
  if (isObject(rawManifest)) {
    return rawManifest;
  }
  if (typeof rawManifestJson === "string" && rawManifestJson.trim().length > 0) {
    return parseJsonObject(rawManifestJson) ?? {};
  }
  return {};
}

function fetchTextWithTimeout(url: string): Promise<string> {
  validateRequestUrl(url);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), DEPLOY_REQUEST_TIMEOUT_MILLIS);
  return fetch(url, { method: "GET", signal: controller.signal })
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      return response.text();
    })
    .finally(() => clearTimeout(timeout));
}

function validateRequestUrl(value: string): void {
  const parsedUrl = new URL(value);
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("部署请求 URL 仅支持 http/https");
  }
}

function validateRpcUrl(value: string): void {
  const parsedUrl = new URL(value.trim());
  if (parsedUrl.protocol !== "http:" && parsedUrl.protocol !== "https:") {
    throw new Error("RPC URL 仅支持 http/https");
  }
}

function validateHash(actualHash: string, expectedHash: string, label: string): void {
  if (!/^[0-9a-f]{64}$/.test(expectedHash)) {
    throw new Error(`${label} bytecode hash 必须是 64 位十六进制`);
  }
  if (actualHash !== expectedHash) {
    throw new Error(`${label} bytecode hash 校验失败`);
  }
}

function parseJsonObject(value: string): RawDeployRequest | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    return isObject(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function isObject(value: unknown): value is RawDeployRequest {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, fieldName: string): string {
  const stringValue = optionalString(value, "");
  if (stringValue.length === 0) {
    throw new Error(`部署请求缺少 ${fieldName}`);
  }
  return stringValue;
}

function optionalString(value: unknown, fallback: string): string {
  if (typeof value === "string") {
    return value.trim();
  }
  if (typeof value === "number" || typeof value === "bigint") {
    return String(value);
  }
  return fallback;
}

function numberFromField(value: unknown, fieldName: string): number {
  const numberValue = typeof value === "number" ? value : Number(optionalString(value, ""));
  if (!Number.isSafeInteger(numberValue) || numberValue < 0) {
    throw new Error(`${fieldName} 必须是非负整数`);
  }
  return numberValue;
}

function bigintFromField(value: unknown, fieldName: string): bigint {
  if (typeof value === "bigint") {
    return value;
  }
  const stringValue = optionalString(value, "");
  if (!/^[0-9]+$/.test(stringValue)) {
    throw new Error(`${fieldName} 必须是非负整数`);
  }
  return BigInt(stringValue);
}

function stringArrayFromField(value: unknown): readonly string[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value
    .map((item) => optionalString(item, ""))
    .filter((item) => item.length > 0);
}

function toWireDeployResult(result: DeployRequestResult): Record<string, string | number> {
  const base = {
    status: result.status,
    wallet_address: result.walletAddress,
    submitted_at_unix_milli: result.submittedAtUnixMillis
  };
  if (result.status === "submitted") {
    return {
      ...base,
      signature: result.signature,
      program_address: result.programAddress
    };
  }
  if (result.status === "rejected") {
    return {
      ...base,
      reason: result.reason
    };
  }
  return {
    ...base,
    error: result.error
  };
}
