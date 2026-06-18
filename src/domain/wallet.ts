import bs58 from "bs58";
import { sha256 } from "@noble/hashes/sha256";
import { utf8ToBytes } from "@noble/hashes/utils";
import nacl from "tweetnacl";

export type WalletAccount = {
  readonly seed: string;
  readonly address: string;
};

export function deriveWalletAccount(seedText: string): WalletAccount {
  const normalizedSeed = seedText.trim();
  if (normalizedSeed.length === 0) {
    throw new Error("seed 不能为空");
  }

  const seedHash = sha256(utf8ToBytes(normalizedSeed));
  const keyPair = nacl.sign.keyPair.fromSeed(seedHash);
  return {
    seed: normalizedSeed,
    address: bs58.encode(keyPair.publicKey)
  };
}
