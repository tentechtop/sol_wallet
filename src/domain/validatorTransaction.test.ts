import test from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";

import { deriveWalletAccount } from "./wallet";
import {
  buildSignedDelegateTransaction,
  buildSignedRegisterValidatorTransaction,
  buildSignedStakeTransaction
} from "./validatorTransaction";

test("validator registration transaction is locally signed wire bytes", () => {
  const staker = deriveWalletAccount("validator staker");
  const validator = deriveWalletAccount("validator account");
  const consensus = deriveWalletAccount("validator consensus");
  const blockhash = bs58.encode(new Uint8Array(32).fill(7));
  const blsPublicKey = bs58.encode(new Uint8Array(32).fill(9));

  const encoded = buildSignedRegisterValidatorTransaction({
    stakerSeed: staker.seed,
    validatorAddress: validator.address,
    consensusPublicKey: consensus.address,
    blsPublicKey,
    peerId: "peer-local",
    recentBlockhash: blockhash,
    lamports: 10_000_000n
  });
  const wireBytes = base64ToBytes(encoded);

  assert.equal(wireBytes[0], 1);
  assert.equal(wireBytes[65], 1);
  assert.equal(wireBytes[66], 0);
  assert.equal(wireBytes[67], 1);
  assert.equal(wireBytes[68], 3);
});

test("stake transaction is locally signed wire bytes", () => {
  const staker = deriveWalletAccount("stake staker");
  const validator = deriveWalletAccount("stake validator");
  const blockhash = bs58.encode(new Uint8Array(32).fill(8));

  const encoded = buildSignedStakeTransaction({
    stakerSeed: staker.seed,
    validatorAddress: validator.address,
    recentBlockhash: blockhash,
    lamports: 10_000_000n
  });
  const wireBytes = base64ToBytes(encoded);

  assert.equal(wireBytes[0], 1);
  assert.equal(wireBytes[65], 1);
  assert.equal(wireBytes[68], 3);
});

test("delegate transaction uses dpos instruction type", () => {
  const delegator = deriveWalletAccount("delegate user");
  const validator = deriveWalletAccount("delegate validator");
  const blockhash = bs58.encode(new Uint8Array(32).fill(11));

  const encoded = buildSignedDelegateTransaction({
    stakerSeed: delegator.seed,
    validatorAddress: validator.address,
    recentBlockhash: blockhash,
    lamports: 10_000_000n
  });
  const wireBytes = base64ToBytes(encoded);
  const instructionDataOffset = 1 + 64 + 3 + 1 + 32 * 3 + 32 + 1 + 1 + 1 + 2 + 1;

  assert.equal(wireBytes[0], 1);
  assert.equal(wireBytes[65], 1);
  assert.equal(wireBytes[68], 3);
  assert.equal(wireBytes[instructionDataOffset], 7);
});

function base64ToBytes(value: string): Uint8Array {
  return Uint8Array.from(Buffer.from(value, "base64"));
}
