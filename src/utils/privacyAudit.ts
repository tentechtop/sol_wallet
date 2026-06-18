import { gcm } from "@noble/ciphers/aes.js";
import { sha256 } from "@noble/hashes/sha256";
import { utf8ToBytes } from "@noble/hashes/utils";
import bs58 from "bs58";
import type { PrivacyAuditPayloadResult, PrivacyAuditResult, PrivacyStateResult } from "../api/jsonRpcClient";

const AUDIT_PAYLOAD_VERSION = 1;
const AUDIT_NONCE_BYTES = 12;
const AUDIT_TAG_BYTES = 16;
const HASH_BYTES = 32;
const AUDIT_PAYLOAD_BYTES = 2 + 4 + HASH_BYTES * 3 + 8 + 8;
const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function auditPrivacyStateLocally(
  privacyState: PrivacyStateResult,
  auditor: string,
  auditSecret: string,
  scope: number,
  commitment: string,
  currentSlot: number
): PrivacyAuditResult {
  const normalizedAuditor = auditor.trim();
  const normalizedCommitment = commitment.trim();
  const auditKey = sha256(utf8ToBytes(auditSecret.trim()));
  const records: PrivacyAuditPayloadResult[] = [];

  for (const note of privacyState.notes) {
    if (normalizedCommitment && note.commitment !== normalizedCommitment) {
      continue;
    }
    for (const auditRecord of note.audit_records) {
      if (!isActiveAuditRecord(auditRecord.auditor, auditRecord.scope, auditRecord.expires_at_slot, normalizedAuditor, scope, currentSlot)) {
        continue;
      }
      records.push(decryptAuditPayload(note.commitment, auditRecord.expires_at_slot, auditRecord.scope, auditRecord.ciphertext, auditKey));
    }
  }

  return {
    state_address: privacyState.address,
    auditor: normalizedAuditor,
    scope,
    records
  };
}

function isActiveAuditRecord(
  recordAuditor: string,
  recordScope: number,
  expiresAtSlot: number,
  auditor: string,
  scope: number,
  currentSlot: number
): boolean {
  if (recordAuditor !== auditor || recordScope !== scope) {
    return false;
  }
  if (expiresAtSlot !== 0 && expiresAtSlot <= currentSlot) {
    return false;
  }
  return true;
}

function decryptAuditPayload(
  noteCommitment: string,
  expiresAtSlot: number,
  scope: number,
  ciphertextBase64: string,
  auditKey: Uint8Array
): PrivacyAuditPayloadResult {
  const encryptedBytes = decodeBase64(ciphertextBase64);
  if (encryptedBytes.length < AUDIT_NONCE_BYTES + AUDIT_TAG_BYTES) {
    throw new Error("审计密文长度无效");
  }

  const nonce = encryptedBytes.slice(0, AUDIT_NONCE_BYTES);
  const ciphertext = encryptedBytes.slice(AUDIT_NONCE_BYTES);
  let plaintext: Uint8Array;
  try {
    plaintext = gcm(auditKey, nonce).decrypt(ciphertext);
  } catch (error) {
    throw new Error(`审计密钥错误或密文损坏: ${error instanceof Error ? error.message : String(error)}`);
  }

  return parseAuditPayload(noteCommitment, expiresAtSlot, scope, plaintext);
}

function parseAuditPayload(
  noteCommitment: string,
  expiresAtSlot: number,
  scope: number,
  payload: Uint8Array
): PrivacyAuditPayloadResult {
  if (payload.length !== AUDIT_PAYLOAD_BYTES) {
    throw new Error(`审计明文长度无效: ${payload.length}`);
  }

  const reader = new BinaryReader(payload);
  const version = reader.readUint16();
  const transactionType = reader.readUint32();
  const commitment = reader.readHash();
  const nullifier = reader.readHash();
  const outputCommitment = reader.readHash();
  const amountLamports = reader.readUint64String();
  const slot = reader.readUint64Number();

  if (version !== AUDIT_PAYLOAD_VERSION) {
    throw new Error(`审计负载版本不支持: ${version}`);
  }
  if (amountLamports === "0" || slot === 0) {
    throw new Error("审计负载金额或 slot 无效");
  }

  return {
    note_commitment: noteCommitment,
    version,
    transaction_type: transactionTypeText(transactionType),
    commitment,
    nullifier: zeroHashString(nullifier),
    output_commitment: zeroHashString(outputCommitment),
    amount_lamports: amountLamports,
    slot,
    scope,
    expires_at_slot: expiresAtSlot
  };
}

function transactionTypeText(value: number): string {
  if (value === 0) {
    return "deposit";
  }
  if (value === 1) {
    return "withdraw";
  }
  if (value === 2) {
    return "transfer";
  }
  return `unknown_${value}`;
}

function zeroHashString(value: string): string {
  const zeroHash = "11111111111111111111111111111111";
  return value === zeroHash ? "" : value;
}

function decodeBase64(value: string): Uint8Array {
  const normalizedValue = value.replace(/\s/g, "");
  if (normalizedValue.length === 0 || normalizedValue.length % 4 === 1) {
    throw new Error("审计密文 Base64 格式无效");
  }

  const bytes: number[] = [];
  for (let index = 0; index < normalizedValue.length; index += 4) {
    appendBase64Chunk(bytes, normalizedValue.slice(index, index + 4));
  }
  return new Uint8Array(bytes);
}

function appendBase64Chunk(bytes: number[], chunk: string): void {
  const values = [...chunk.padEnd(4, "=")].map((char) => base64Value(char));
  const firstValue = values[0] ?? 0;
  const secondValue = values[1] ?? 0;
  const thirdValue = values[2] ?? 0;
  const fourthValue = values[3] ?? 0;
  const combined = (firstValue << 18) | (secondValue << 12) | ((thirdValue & 63) << 6) | (fourthValue & 63);
  bytes.push((combined >> 16) & 255);
  if (chunk[2] !== "=" && chunk.length > 2) {
    bytes.push((combined >> 8) & 255);
  }
  if (chunk[3] !== "=" && chunk.length > 3) {
    bytes.push(combined & 255);
  }
}

function base64Value(char: string): number {
  if (char === "=") {
    return 0;
  }
  const value = BASE64_ALPHABET.indexOf(char);
  if (value < 0) {
    throw new Error("审计密文 Base64 字符无效");
  }
  return value;
}

class BinaryReader {
  private offset = 0;

  constructor(private readonly data: Uint8Array) {}

  readUint16(): number {
    const value = this.byteAt(this.offset) | (this.byteAt(this.offset + 1) << 8);
    this.offset += 2;
    return value;
  }

  readUint32(): number {
    const value = this.byteAt(this.offset)
      | (this.byteAt(this.offset + 1) << 8)
      | (this.byteAt(this.offset + 2) << 16)
      | (this.byteAt(this.offset + 3) << 24);
    this.offset += 4;
    return value >>> 0;
  }

  readHash(): string {
    const value = bs58.encode(this.data.slice(this.offset, this.offset + HASH_BYTES));
    this.offset += HASH_BYTES;
    return value;
  }

  readUint64String(): string {
    const value = this.readUint64BigInt();
    return value.toString();
  }

  readUint64Number(): number {
    const value = this.readUint64BigInt();
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error("审计 slot 超出安全整数范围");
    }
    return Number(value);
  }

  private readUint64BigInt(): bigint {
    let value = 0n;
    for (let index = 0; index < 8; index += 1) {
      value |= BigInt(this.byteAt(this.offset + index)) << BigInt(index * 8);
    }
    this.offset += 8;
    return value;
  }

  private byteAt(index: number): number {
    return this.data[index] ?? 0;
  }
}
