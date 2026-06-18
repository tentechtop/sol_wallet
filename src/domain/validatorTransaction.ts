import bs58 from "bs58";
import { sha256 } from "@noble/hashes/sha256";
import { utf8ToBytes } from "@noble/hashes/utils";
import nacl from "tweetnacl";

const PUBLIC_KEY_BYTES = 32;
const SIGNATURE_BYTES = 64;
const UINT64_MAX = BigInt("18446744073709551615");
const STAKE_PROGRAM_ID = "Stake11111111111111111111111111111111111111";

type AccountMeta = {
  readonly publicKey: Uint8Array;
  readonly isSigner: boolean;
  readonly isWritable: boolean;
};

type CompiledInstruction = {
  readonly programIdIndex: number;
  readonly accountIndexes: readonly number[];
  readonly data: Uint8Array;
};

type StakeTransactionInput = {
  readonly stakerSeed: string;
  readonly validatorAddress: string;
  readonly recentBlockhash: string;
  readonly lamports: bigint;
};

type RegisterValidatorTransactionInput = StakeTransactionInput & {
  readonly consensusPublicKey: string;
  readonly blsPublicKey: string;
  readonly peerId: string;
};

export function buildSignedRegisterValidatorTransaction(input: RegisterValidatorTransactionInput): string {
  const stakerKeyPair = keyPairFromSeed(input.stakerSeed);
  const instructionData = encodeStakeInstruction({
    type: 0,
    consensusPublicKey: publicKeyFromBase58(input.consensusPublicKey, "consensus public key"),
    peerId: input.peerId,
    commissionBps: 0,
    amount: input.lamports,
    unlockEpoch: 0n,
    blsPublicKey: sizedBytesFromBase58(input.blsPublicKey, "bls public key", 128)
  });
  return signStakeTransaction({
    stakerPublicKey: stakerKeyPair.publicKey,
    stakerSecretKey: stakerKeyPair.secretKey,
    validatorPublicKey: publicKeyFromBase58(input.validatorAddress, "validator address"),
    recentBlockhash: hashFromBase58(input.recentBlockhash),
    instructionData
  });
}

export function buildSignedStakeTransaction(input: StakeTransactionInput): string {
  return buildSignedStakeLikeTransaction(input, 1);
}

export function buildSignedDelegateTransaction(input: StakeTransactionInput): string {
  return buildSignedStakeLikeTransaction(input, 7);
}

function buildSignedStakeLikeTransaction(input: StakeTransactionInput, instructionType: number): string {
  const stakerKeyPair = keyPairFromSeed(input.stakerSeed);
  const instructionData = encodeStakeInstruction({
    type: instructionType,
    consensusPublicKey: new Uint8Array(PUBLIC_KEY_BYTES),
    peerId: "",
    commissionBps: 0,
    amount: input.lamports,
    unlockEpoch: 0n,
    blsPublicKey: new Uint8Array()
  });
  return signStakeTransaction({
    stakerPublicKey: stakerKeyPair.publicKey,
    stakerSecretKey: stakerKeyPair.secretKey,
    validatorPublicKey: publicKeyFromBase58(input.validatorAddress, "validator address"),
    recentBlockhash: hashFromBase58(input.recentBlockhash),
    instructionData
  });
}

function signStakeTransaction(input: {
  readonly stakerPublicKey: Uint8Array;
  readonly stakerSecretKey: Uint8Array;
  readonly validatorPublicKey: Uint8Array;
  readonly recentBlockhash: Uint8Array;
  readonly instructionData: Uint8Array;
}): string {
  const message = encodeMessage({
    accounts: [
      { publicKey: input.stakerPublicKey, isSigner: true, isWritable: true },
      { publicKey: input.validatorPublicKey, isSigner: false, isWritable: true },
      { publicKey: publicKeyFromBase58(STAKE_PROGRAM_ID, "stake program id"), isSigner: false, isWritable: false }
    ],
    recentBlockhash: input.recentBlockhash,
    instructions: [
      {
        programIdIndex: 2,
        accountIndexes: [0, 1],
        data: input.instructionData
      }
    ]
  });
  const signature = nacl.sign.detached(message, input.stakerSecretKey);
  if (signature.length !== SIGNATURE_BYTES) {
    throw new Error("签名长度异常");
  }
  return base64FromBytes(concatBytes([encodeShortVecLength(1), signature, message]));
}

function encodeMessage(input: {
  readonly accounts: readonly AccountMeta[];
  readonly recentBlockhash: Uint8Array;
  readonly instructions: readonly CompiledInstruction[];
}): Uint8Array {
  const requiredSignatures = input.accounts.filter((account) => account.isSigner).length;
  const readonlySignedAccounts = input.accounts.filter((account) => account.isSigner && !account.isWritable).length;
  const readonlyUnsignedAccounts = input.accounts.filter((account) => !account.isSigner && !account.isWritable).length;
  return concatBytes([
    Uint8Array.from([requiredSignatures, readonlySignedAccounts, readonlyUnsignedAccounts]),
    encodeShortVecLength(input.accounts.length),
    ...input.accounts.map((account) => account.publicKey),
    input.recentBlockhash,
    encodeShortVecLength(input.instructions.length),
    ...input.instructions.map(encodeCompiledInstruction)
  ]);
}

function encodeCompiledInstruction(instruction: CompiledInstruction): Uint8Array {
  return concatBytes([
    Uint8Array.from([instruction.programIdIndex]),
    encodeShortVecLength(instruction.accountIndexes.length),
    Uint8Array.from(instruction.accountIndexes),
    encodeShortVecLength(instruction.data.length),
    instruction.data
  ]);
}

function encodeStakeInstruction(input: {
  readonly type: number;
  readonly consensusPublicKey: Uint8Array;
  readonly peerId: string;
  readonly commissionBps: number;
  readonly amount: bigint;
  readonly unlockEpoch: bigint;
  readonly blsPublicKey: Uint8Array;
}): Uint8Array {
  validateUint64(input.amount, "stake lamports");
  validateUint64(input.unlockEpoch, "unlock epoch");
  if (input.peerId.length > 128) {
    throw new Error("P2P PeerID 不能超过 128 个字符");
  }
  if (input.commissionBps < 0 || input.commissionBps > 10000) {
    throw new Error("commission bps 必须在 0..10000");
  }
  return concatBytes([
    encodeUint32LE(input.type),
    requireSizedBytes(input.consensusPublicKey, PUBLIC_KEY_BYTES, "consensus public key"),
    encodeString(input.peerId),
    encodeUint16LE(input.commissionBps),
    encodeUint64LE(input.amount),
    encodeUint64LE(input.unlockEpoch),
    encodeBytes(input.blsPublicKey)
  ]);
}

function keyPairFromSeed(seedText: string): nacl.SignKeyPair {
  const normalizedSeed = seedText.trim();
  if (normalizedSeed.length === 0) {
    throw new Error("钱包 seed 不能为空");
  }
  return nacl.sign.keyPair.fromSeed(sha256(utf8ToBytes(normalizedSeed)));
}

function publicKeyFromBase58(value: string, fieldName: string): Uint8Array {
  return requireSizedBytes(bs58.decode(value.trim()), PUBLIC_KEY_BYTES, fieldName);
}

function hashFromBase58(value: string): Uint8Array {
  return requireSizedBytes(bs58.decode(value.trim()), PUBLIC_KEY_BYTES, "recent blockhash");
}

function sizedBytesFromBase58(value: string, fieldName: string, maxBytes: number): Uint8Array {
  const decoded = bs58.decode(value.trim());
  if (decoded.length === 0 || decoded.length > maxBytes) {
    throw new Error(`${fieldName} 长度必须是 1..${maxBytes} 字节`);
  }
  return decoded;
}

function requireSizedBytes(value: Uint8Array, size: number, fieldName: string): Uint8Array {
  if (value.length !== size) {
    throw new Error(`${fieldName} 必须是 ${size} 字节`);
  }
  return value;
}

function encodeString(value: string): Uint8Array {
  return encodeBytes(utf8ToBytes(value));
}

function encodeBytes(value: Uint8Array): Uint8Array {
  return concatBytes([encodeUint32LE(value.length), value]);
}

function encodeUint16LE(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) {
    throw new Error("uint16 数值越界");
  }
  return Uint8Array.from([value & 0xff, (value >>> 8) & 0xff]);
}

function encodeUint32LE(value: number): Uint8Array {
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new Error("uint32 数值越界");
  }
  return Uint8Array.from([
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff
  ]);
}

function encodeUint64LE(value: bigint): Uint8Array {
  validateUint64(value, "uint64");
  const encoded = new Uint8Array(8);
  let remaining = value;
  for (let index = 0; index < encoded.length; index += 1) {
    encoded[index] = Number(remaining & 0xffn);
    remaining >>= 8n;
  }
  return encoded;
}

function validateUint64(value: bigint, fieldName: string): void {
  if (value < 0n || value > UINT64_MAX) {
    throw new Error(`${fieldName} 超出 uint64 范围`);
  }
}

function encodeShortVecLength(length: number): Uint8Array {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error("short_vec 长度非法");
  }
  const bytes: number[] = [];
  let remaining = length;
  for (;;) {
    let current = remaining & 0x7f;
    remaining >>= 7;
    if (remaining === 0) {
      bytes.push(current);
      return Uint8Array.from(bytes);
    }
    current |= 0x80;
    bytes.push(current);
  }
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const totalLength = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const result = new Uint8Array(totalLength);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}

function base64FromBytes(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;
    output += alphabet[(triple >>> 18) & 0x3f];
    output += alphabet[(triple >>> 12) & 0x3f];
    output += index + 1 < bytes.length ? alphabet[(triple >>> 6) & 0x3f] : "=";
    output += index + 2 < bytes.length ? alphabet[triple & 0x3f] : "=";
  }
  return output;
}
