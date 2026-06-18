import AsyncStorage from "@react-native-async-storage/async-storage";
import { deriveWalletAccount } from "../domain/wallet";

export type StoredWalletRecord = {
  readonly address: string;
  readonly seed: string;
  readonly updatedAt: number;
};

const ACTIVE_WALLET_KEY = "asset-console.active-wallet-seed";
const WALLET_LIST_KEY = "asset-console.wallet-records";
const MAX_STORED_WALLETS = 8;

export async function loadActiveWalletSeed(): Promise<string> {
  try {
    return (await AsyncStorage.getItem(ACTIVE_WALLET_KEY)) || "";
  } catch (error) {
    throw new Error(`读取当前钱包失败: ${formatStorageError(error)}`);
  }
}

export async function loadStoredWallets(): Promise<StoredWalletRecord[]> {
  try {
    return normalizeStoredWallets(await AsyncStorage.getItem(WALLET_LIST_KEY));
  } catch (error) {
    throw new Error(`读取钱包列表失败: ${formatStorageError(error)}`);
  }
}

export async function rememberActiveWallet(seed: string): Promise<StoredWalletRecord[]> {
  const normalizedSeed = seed.trim();
  if (!normalizedSeed) {
    throw new Error("钱包 seed 不能为空");
  }

  try {
    const account = deriveWalletAccount(normalizedSeed);
    const currentRecords = await loadStoredWallets();
    const nextRecord: StoredWalletRecord = {
      address: account.address,
      seed: normalizedSeed,
      updatedAt: Date.now()
    };
    const nextRecords = [
      nextRecord,
      ...currentRecords.filter((record) => record.address !== account.address)
    ].slice(0, MAX_STORED_WALLETS);

    await Promise.all([
      AsyncStorage.setItem(ACTIVE_WALLET_KEY, normalizedSeed),
      AsyncStorage.setItem(WALLET_LIST_KEY, JSON.stringify(nextRecords))
    ]);
    return nextRecords;
  } catch (error) {
    throw new Error(`保存钱包失败: ${formatStorageError(error)}`);
  }
}

export async function setActiveWalletSeed(seed: string): Promise<void> {
  const normalizedSeed = seed.trim();
  if (!normalizedSeed) {
    throw new Error("钱包 seed 不能为空");
  }

  try {
    await AsyncStorage.setItem(ACTIVE_WALLET_KEY, normalizedSeed);
  } catch (error) {
    throw new Error(`切换钱包失败: ${formatStorageError(error)}`);
  }
}

export async function forgetWallet(address: string): Promise<StoredWalletRecord[]> {
  const targetAddress = address.trim();
  if (!targetAddress) {
    throw new Error("钱包地址不能为空");
  }

  try {
    const currentRecords = await loadStoredWallets();
    const nextRecords = currentRecords.filter((record) => record.address !== targetAddress);
    const activeSeed = await loadActiveWalletSeed();
    const activeAddress = activeSeed ? deriveWalletAccount(activeSeed).address : "";
    await AsyncStorage.setItem(WALLET_LIST_KEY, JSON.stringify(nextRecords));
    if (activeAddress === targetAddress && nextRecords[0]) {
      await AsyncStorage.setItem(ACTIVE_WALLET_KEY, nextRecords[0].seed);
    }
    if (activeAddress === targetAddress && !nextRecords[0]) {
      await AsyncStorage.removeItem(ACTIVE_WALLET_KEY);
    }
    return nextRecords;
  } catch (error) {
    throw new Error(`删除钱包失败: ${formatStorageError(error)}`);
  }
}

export async function clearActiveWalletSeed(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACTIVE_WALLET_KEY);
  } catch (error) {
    throw new Error(`退出钱包失败: ${formatStorageError(error)}`);
  }
}

function normalizeStoredWallets(rawValue: string | null): StoredWalletRecord[] {
  if (!rawValue) {
    return [];
  }

  const parsedValue = JSON.parse(rawValue);
  if (!Array.isArray(parsedValue)) {
    return [];
  }

  return parsedValue
    .filter(isStoredWalletRecord)
    .slice(0, MAX_STORED_WALLETS);
}

function isStoredWalletRecord(value: unknown): value is StoredWalletRecord {
  if (!value || typeof value !== "object") {
    return false;
  }

  const candidate = value as Partial<StoredWalletRecord>;
  return typeof candidate.address === "string"
    && typeof candidate.seed === "string"
    && typeof candidate.updatedAt === "number";
}

function formatStorageError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
