import test from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

import { deriveWalletAccount } from "./wallet";
import {
  buildSignedDeployContractTransaction,
  minimumBalanceForRentExemption
} from "./deployTransaction";
import { base64FromBytes } from "../utils/byteEncoding";

test("deploy contract transaction is a double-signed loader transaction", () => {
  const payer = deriveWalletAccount("deploy payer");
  const blockhash = bs58.encode(new Uint8Array(32).fill(12));
  const bytecode = Uint8Array.from([83, 86, 77, 49, 1, 0, 2, 0, 9, 8, 7]);
  const bytecodeHash = bytesToHex(sha256(bytecode));

  const signedTransaction = buildSignedDeployContractTransaction({
    payerSeed: payer.seed,
    recentBlockhash: blockhash,
    bytecodeBase64: base64FromBytes(bytecode),
    bytecodeHash,
    depositLamports: 50_000n,
    requestId: "request-1",
    programSeedSalt: "stable-test-salt"
  });
  const wireBytes = Uint8Array.from(Buffer.from(signedTransaction.encodedTransaction, "base64"));
  const messageOffset = 1 + 64 * 2;

  assert.equal(wireBytes[0], 2);
  assert.equal(wireBytes[messageOffset], 2);
  assert.equal(wireBytes[messageOffset + 1], 0);
  assert.equal(wireBytes[messageOffset + 2], 2);
  assert.equal(wireBytes[messageOffset + 3], 4);
  assert.equal(signedTransaction.rentLamports, minimumBalanceForRentExemption(bytecode.length));
  assert.equal(signedTransaction.programLamports, signedTransaction.rentLamports + 50_000n);
  assert.equal(bs58.decode(signedTransaction.programAddress).length, 32);
});

test("deploy bytecode hash mismatch is rejected before signing", () => {
  const payer = deriveWalletAccount("deploy payer mismatch");
  const blockhash = bs58.encode(new Uint8Array(32).fill(13));
  const bytecode = Uint8Array.from([83, 86, 77, 49, 1, 0, 2, 0]);

  assert.throws(
    () => buildSignedDeployContractTransaction({
      payerSeed: payer.seed,
      recentBlockhash: blockhash,
      bytecodeBase64: base64FromBytes(bytecode),
      bytecodeHash: "0".repeat(64),
      depositLamports: 0n,
      requestId: "request-2",
      programSeedSalt: "stable-test-salt"
    }),
    /哈希/
  );
});

test("rent exemption formula matches chain constants", () => {
  assert.equal(minimumBalanceForRentExemption(0), 128n * 3480n * 2n);
  assert.equal(minimumBalanceForRentExemption(50), 178n * 3480n * 2n);
});
