export const GENESIS_STAKER_MNEMONIC = "genesis local staker win treasury validator test wallet access phrase backup seed";

const WORDS = [
  "able", "acid", "agent", "anchor", "april", "asset", "balance", "beacon",
  "binary", "bridge", "budget", "canvas", "carbon", "castle", "circle", "client",
  "coffee", "copper", "credit", "delta", "device", "digital", "domain", "dragon",
  "early", "earth", "echo", "energy", "engine", "fabric", "factor", "filter",
  "forest", "future", "galaxy", "garden", "global", "golden", "harbor", "honest",
  "index", "island", "jungle", "kernel", "ladder", "ledger", "limit", "local",
  "market", "matrix", "member", "memory", "mobile", "native", "network", "number",
  "object", "orange", "packet", "planet", "policy", "public", "quantum", "random",
  "record", "region", "rocket", "secure", "signal", "silver", "simple", "stable",
  "system", "token", "travel", "trust", "update", "valid", "vector", "wallet"
] as const;

const MNEMONIC_WORD_COUNT = 12;

export function createMnemonic(): string {
  const randomBytes = createRandomBytes(MNEMONIC_WORD_COUNT);
  const words = Array.from(randomBytes, (value) => WORDS[value % WORDS.length]);
  return words.join(" ");
}

export function normalizeMnemonic(value: string): string {
  return value.trim().toLowerCase().split(/\s+/).filter(Boolean).join(" ");
}

export function validateMnemonic(value: string): string {
  const normalizedMnemonic = normalizeMnemonic(value);
  const words = normalizedMnemonic.split(" ");
  if (words.length !== MNEMONIC_WORD_COUNT) {
    return "助记词必须是 12 个单词";
  }
  if (words.some((word) => !/^[a-z]+$/.test(word))) {
    return "助记词只能包含小写英文单词";
  }
  return "";
}

export function mnemonicToSeed(value: string): string {
  const normalizedMnemonic = normalizeMnemonic(value);
  const validationMessage = validateMnemonic(normalizedMnemonic);
  if (validationMessage) {
    throw new Error(validationMessage);
  }
  return normalizedMnemonic;
}

function createRandomBytes(length: number): Uint8Array {
  const randomBytes = new Uint8Array(length);
  const cryptoSource = globalThis.crypto;
  if (cryptoSource?.getRandomValues) {
    cryptoSource.getRandomValues(randomBytes);
    return randomBytes;
  }

  // 功能目的：避免移动端缺少 WebCrypto 时崩溃；实现原因：当前本地测试钱包优先保证可用，生产版应接入系统安全随机源。
  for (let index = 0; index < randomBytes.length; index += 1) {
    randomBytes[index] = Math.floor(Math.random() * 256);
  }
  return randomBytes;
}
