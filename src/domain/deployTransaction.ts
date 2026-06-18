import bs58 from "bs58";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils";
import nacl from "tweetnacl";
import { base64FromBytes, bytesFromBase64 } from "../utils/byteEncoding";

const PUBLIC_KEY_BYTES = 32;
const SIGNATURE_BYTES = 64;
const UINT64_MAX = BigInt("18446744073709551615");
const MAX_PROGRAM_DATA_BYTES = 256 * 1024;
const SYSTEM_PROGRAM_ID = "11111111111111111111111111111111";
const BPF_LOADER_PROGRAM_ID = "BPFLoader2111111111111111111111111111111111";
const SVM_BYTECODE_HEADER = "SVM1";
const SYSTEM_INSTRUCTION_CREATE_ACCOUNT = 0;
const BPF_LOADER_INSTRUCTION_DEPLOY = 2;
const RENT_ACCOUNT_STORAGE_OVERHEAD_BYTES = 128n;
const RENT_LAMPORTS_PER_BYTE_YEAR = 3480n;
const RENT_EXEMPTION_THRESHOLD_YEARS = 2n;
export const DEPLOY_CONTRACT_ESTIMATED_FEE_LAMPORTS = 10_000n;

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

export type DeployContractTransactionInput = {
  readonly payerSeed: string;
  readonly recentBlockhash: string;
  readonly bytecodeBase64: string;
  readonly bytecodeHash: string;
  readonly depositLamports: bigint;
  readonly requestId: string;
  readonly programSeedSalt?: string;
};

export type SignedDeployContractTransaction = {
  readonly encodedTransaction: string;
  readonly programAddress: string;
  readonly programLamports: bigint;
  readonly rentLamports: bigint;
  readonly depositLamports: bigint;
  readonly bytecodeLength: number;
  readonly estimatedFeeLamports: bigint;
};

export function buildSignedDeployContractTransaction(input: DeployContractTransactionInput): SignedDeployContractTransaction {
  const bytecode = bytesFromBase64(input.bytecodeBase64);
  validateDeployBytecode(bytecode, input.bytecodeHash);
  validateUint64(input.depositLamports, "deploy deposit lamports");

  const payerKeyPair = keyPairFromSeed(input.payerSeed);
  const programKeyPair = programKeyPairFromDeployRequest(input);
  const rentLamports = minimumBalanceForRentExemption(bytecode.length);
  const programLamports = checkedAddUint64(rentLamports, input.depositLamports, "program lamports");
  const createAccountData = encodeCreateAccountInstruction(programLamports, BigInt(bytecode.length));
  const deployData = encodeBpfLoaderDeployInstruction(bytecode);
  const message = encodeMessage({
    accounts: [
      { publicKey: payerKeyPair.publicKey, isSigner: true, isWritable: true },
      { publicKey: programKeyPair.publicKey, isSigner: true, isWritable: true },
      { publicKey: publicKeyFromBase58(SYSTEM_PROGRAM_ID, "system program id"), isSigner: false, isWritable: false },
      { publicKey: publicKeyFromBase58(BPF_LOADER_PROGRAM_ID, "bpf loader program id"), isSigner: false, isWritable: false }
    ],
    recentBlockhash: hashFromBase58(input.recentBlockhash),
    instructions: [
      {
        programIdIndex: 2,
        accountIndexes: [0, 1],
        data: createAccountData
      },
      {
        programIdIndex: 3,
        accountIndexes: [1],
        data: deployData
      }
    ]
  });
  const payerSignature = signMessage(message, payerKeyPair.secretKey);
  const programSignature = signMessage(message, programKeyPair.secretKey);

  return {
    encodedTransaction: base64FromBytes(concatBytes([encodeShortVecLength(2), payerSignature, programSignature, message])),
    programAddress: bs58.encode(programKeyPair.publicKey),
    programLamports,
    rentLamports,
    depositLamports: input.depositLamports,
    bytecodeLength: bytecode.length,
    estimatedFeeLamports: DEPLOY_CONTRACT_ESTIMATED_FEE_LAMPORTS
  };
}

export function minimumBalanceForRentExemption(dataLength: number): bigint {
  if (!Number.isSafeInteger(dataLength) || dataLength < 0 || dataLength > MAX_PROGRAM_DATA_BYTES) {
    throw new Error(`程序字节码长度必须在 0..${MAX_PROGRAM_DATA_BYTES} 字节`);
  }
  return (BigInt(dataLength) + RENT_ACCOUNT_STORAGE_OVERHEAD_BYTES)
    * RENT_LAMPORTS_PER_BYTE_YEAR
    * RENT_EXEMPTION_THRESHOLD_YEARS;
}

export function validateDeployBytecode(bytecode: Uint8Array, expectedHash: string): void {
  if (bytecode.length === 0) {
    throw new Error("合约字节码不能为空");
  }
  if (bytecode.length > MAX_PROGRAM_DATA_BYTES) {
    throw new Error(`合约字节码不能超过 ${MAX_PROGRAM_DATA_BYTES} 字节`);
  }
  const header = String.fromCharCode(...bytecode.slice(0, SVM_BYTECODE_HEADER.length));
  if (header !== SVM_BYTECODE_HEADER) {
    throw new Error("合约字节码不是 SVM1 格式");
  }
  const actualHash = bytesToHex(sha256(bytecode));
  if (actualHash !== expectedHash.trim().toLowerCase()) {
    throw new Error("合约字节码哈希与部署请求不一致");
  }
}

function encodeCreateAccountInstruction(lamports: bigint, space: bigint): Uint8Array {
  return concatBytes([
    encodeUint32LE(SYSTEM_INSTRUCTION_CREATE_ACCOUNT),
    encodeUint64LE(lamports),
    encodeUint64LE(space),
    publicKeyFromBase58(BPF_LOADER_PROGRAM_ID, "bpf loader program id")
  ]);
}

function encodeBpfLoaderDeployInstruction(bytecode: Uint8Array): Uint8Array {
  return concatBytes([
    encodeUint32LE(BPF_LOADER_INSTRUCTION_DEPLOY),
    encodeUint32LE(0),
    encodeBytes(bytecode)
  ]);
}

function programKeyPairFromDeployRequest(input: DeployContractTransactionInput): nacl.SignKeyPair {
  const saltText = input.programSeedSalt ?? `${Date.now()}-${Math.random()}`;
  const seedText = [
    input.payerSeed.trim(),
    "svm-program",
    input.requestId.trim(),
    input.bytecodeHash.trim().toLowerCase(),
    saltText
  ].join("|");
  return nacl.sign.keyPair.fromSeed(sha256(utf8ToBytes(seedText)));
}

function keyPairFromSeed(seedText: string): nacl.SignKeyPair {
  const normalizedSeed = seedText.trim();
  if (normalizedSeed.length === 0) {
    throw new Error("钱包 seed 不能为空");
  }
  return nacl.sign.keyPair.fromSeed(sha256(utf8ToBytes(normalizedSeed)));
}

function signMessage(message: Uint8Array, secretKey: Uint8Array): Uint8Array {
  const signature = nacl.sign.detached(message, secretKey);
  if (signature.length !== SIGNATURE_BYTES) {
    throw new Error("签名长度异常");
  }
  return signature;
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

function publicKeyFromBase58(value: string, fieldName: string): Uint8Array {
  return requireSizedBytes(bs58.decode(value.trim()), PUBLIC_KEY_BYTES, fieldName);
}

function hashFromBase58(value: string): Uint8Array {
  return requireSizedBytes(bs58.decode(value.trim()), PUBLIC_KEY_BYTES, "recent blockhash");
}

function requireSizedBytes(value: Uint8Array, size: number, fieldName: string): Uint8Array {
  if (value.length !== size) {
    throw new Error(`${fieldName} 必须是 ${size} 字节`);
  }
  return value;
}

function encodeBytes(value: Uint8Array): Uint8Array {
  return concatBytes([encodeUint32LE(value.length), value]);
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

function checkedAddUint64(left: bigint, right: bigint, fieldName: string): bigint {
  const value = left + right;
  validateUint64(value, fieldName);
  return value;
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
