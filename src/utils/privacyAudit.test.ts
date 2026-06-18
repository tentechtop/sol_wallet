import test from "node:test";
import assert from "node:assert/strict";
import { gcm } from "@noble/ciphers/aes.js";
import { sha256 } from "@noble/hashes/sha256";
import { utf8ToBytes } from "@noble/hashes/utils";
import bs58 from "bs58";
import type { PrivacyStateResult } from "../api/jsonRpcClient";
import { auditPrivacyStateLocally } from "./privacyAudit";

const auditSecret = "audit-secret";
const auditor = "auditor-address";
const commitmentBytes = new Uint8Array(32).fill(7);
const commitment = bs58.encode(commitmentBytes);

test("auditPrivacyStateLocally decrypts authorized audit payload", () => {
  const privacyState = buildPrivacyState(buildAuditCiphertext(auditSecret));
  const result = auditPrivacyStateLocally(privacyState, auditor, auditSecret, 3, "", 10);

  assert.equal(result.records.length, 1);
  const record = result.records[0];
  if (!record) {
    throw new Error("missing audit record");
  }
  assert.equal(record.transaction_type, "deposit");
  assert.equal(record.amount_lamports, "456");
  assert.equal(record.commitment, commitment);
  assert.equal(record.slot, 9);
});

test("auditPrivacyStateLocally rejects wrong audit secret", () => {
  const privacyState = buildPrivacyState(buildAuditCiphertext(auditSecret));
  assert.throws(
    () => auditPrivacyStateLocally(privacyState, auditor, "wrong-secret", 3, "", 10),
    /审计密钥错误/
  );
});

test("auditPrivacyStateLocally filters expired audit records", () => {
  const privacyState = buildPrivacyState(buildAuditCiphertext(auditSecret), 9);
  const result = auditPrivacyStateLocally(privacyState, auditor, auditSecret, 3, "", 10);
  assert.equal(result.records.length, 0);
});

function buildPrivacyState(ciphertext: string, expiresAtSlot = 0): PrivacyStateResult {
  return {
    address: "state-address",
    version: 1,
    spent_nullifiers: [],
    notes: [
      {
        commitment,
        spend_authority: "owner-address",
        amount: "456",
        spent: false,
        spent_slot: 0,
        audit_records: [
          {
            auditor,
            scope: 3,
            expires_at_slot: expiresAtSlot,
            ciphertext
          }
        ]
      }
    ]
  };
}

function buildAuditCiphertext(secret: string): string {
  const key = sha256(utf8ToBytes(secret));
  const nonce = new Uint8Array(12).fill(3);
  const ciphertext = gcm(key, nonce).encrypt(buildAuditPayload());
  return Buffer.from([...nonce, ...ciphertext]).toString("base64");
}

function buildAuditPayload(): Uint8Array {
  const payload = new Uint8Array(118);
  let offset = 0;
  offset = writeUint16(payload, offset, 1);
  offset = writeUint32(payload, offset, 0);
  payload.set(commitmentBytes, offset);
  offset += 32;
  offset += 32;
  offset += 32;
  offset = writeUint64(payload, offset, 456n);
  writeUint64(payload, offset, 9n);
  return payload;
}

function writeUint16(target: Uint8Array, offset: number, value: number): number {
  target[offset] = value & 255;
  target[offset + 1] = (value >> 8) & 255;
  return offset + 2;
}

function writeUint32(target: Uint8Array, offset: number, value: number): number {
  target[offset] = value & 255;
  target[offset + 1] = (value >> 8) & 255;
  target[offset + 2] = (value >> 16) & 255;
  target[offset + 3] = (value >> 24) & 255;
  return offset + 4;
}

function writeUint64(target: Uint8Array, offset: number, value: bigint): number {
  for (let index = 0; index < 8; index += 1) {
    target[offset + index] = Number((value >> BigInt(index * 8)) & 255n);
  }
  return offset + 8;
}
