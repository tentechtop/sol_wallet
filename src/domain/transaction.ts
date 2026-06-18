export type LocalTransactionKind = "send" | "receive";

export type LocalTransaction = {
  readonly id: string;
  readonly walletAddress: string;
  readonly kind: LocalTransactionKind;
  readonly counterparty: string;
  readonly lamports: bigint;
  readonly signature: string;
  readonly createdAt: string;
};

export function createLocalTransfer(walletAddress: string, destination: string, lamports: bigint, signature: string): LocalTransaction {
  return createLocalTransaction(walletAddress, "send", destination, lamports, signature);
}

export function createLocalAirdrop(walletAddress: string, lamports: bigint, signature: string): LocalTransaction {
  return createLocalTransaction(walletAddress, "receive", walletAddress, lamports, signature);
}

function createLocalTransaction(walletAddress: string, kind: LocalTransactionKind, counterparty: string, lamports: bigint, signature: string): LocalTransaction {
  return {
    id: `${walletAddress}-${signature || Date.now()}`,
    walletAddress,
    kind,
    counterparty,
    lamports,
    signature,
    createdAt: new Date().toLocaleString()
  };
}
