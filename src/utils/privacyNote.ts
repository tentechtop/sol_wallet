import type { PrivacyNote, PrivacyStateResult } from "../api/jsonRpcClient";

export function privacyNoteAmountToBigInt(amount: PrivacyNote["amount"]): bigint {
  if (typeof amount === "number") {
    if (!Number.isSafeInteger(amount) || amount < 0) {
      throw new Error("隐私 note 金额无效，请刷新隐私状态");
    }
    return BigInt(amount);
  }

  const normalizedAmount = amount.trim();
  if (!/^\d+$/.test(normalizedAmount)) {
    throw new Error("隐私 note 金额无效，请刷新隐私状态");
  }
  return BigInt(normalizedAmount);
}

export function calculatePrivateNoteChangeLamports(
  privacyState: PrivacyStateResult | null,
  privacyStateAddress: string,
  spendAuthority: string,
  sourceCommitment: string,
  lamportsValue: bigint
): bigint {
  if (!privacyState || privacyState.address !== privacyStateAddress) {
    return 0n;
  }

  const sourceNote = findSpendablePrivacyNote(privacyState, spendAuthority, sourceCommitment);
  if (!sourceNote) {
    return 0n;
  }

  const sourceNoteAmount = privacyNoteAmountToBigInt(sourceNote.amount);
  if (sourceNoteAmount <= lamportsValue) {
    return 0n;
  }
  return sourceNoteAmount - lamportsValue;
}

export function findSpendablePrivacyNote(
  privacyState: PrivacyStateResult,
  spendAuthority: string,
  sourceCommitment: string
): PrivacyNote | null {
  const normalizedCommitment = sourceCommitment.trim();
  if (normalizedCommitment.length === 0) {
    return null;
  }

  return privacyState.notes.find((note) =>
    note.commitment === normalizedCommitment
    && note.spend_authority === spendAuthority
    && !note.spent
  ) || null;
}

export function selectSpendablePrivacyNoteForAmount(
  privacyState: PrivacyStateResult | null,
  privacyStateAddress: string,
  spendAuthority: string,
  lamportsValue: bigint
): PrivacyNote | null {
  if (!privacyState || privacyState.address !== privacyStateAddress) {
    return null;
  }

  let selectedNote: PrivacyNote | null = null;
  let selectedAmount = 0n;
  for (const note of privacyState.notes) {
    if (note.spend_authority !== spendAuthority || note.spent) {
      continue;
    }

    const noteAmount = privacyNoteAmountToBigInt(note.amount);
    if (noteAmount < lamportsValue) {
      continue;
    }
    if (!selectedNote || noteAmount < selectedAmount) {
      selectedNote = note;
      selectedAmount = noteAmount;
    }
  }
  return selectedNote;
}

export function sumSpendablePrivacyNoteLamports(
  privacyState: PrivacyStateResult | null,
  privacyStateAddress: string,
  spendAuthority: string
): bigint {
  if (!privacyState || privacyState.address !== privacyStateAddress) {
    return 0n;
  }

  let totalLamports = 0n;
  for (const note of privacyState.notes) {
    if (note.spend_authority !== spendAuthority || note.spent) {
      continue;
    }
    totalLamports += privacyNoteAmountToBigInt(note.amount);
  }
  return totalLamports;
}

export function validatePrivateNoteSpendCapacity(
  privacyState: PrivacyStateResult | null,
  privacyStateAddress: string,
  spendAuthority: string,
  sourceCommitment: string,
  lamportsValue: bigint
): void {
  const normalizedCommitment = sourceCommitment.trim();
  if (normalizedCommitment.length === 0) {
    throw new Error("隐私转账必须选择来源 note");
  }
  if (!privacyState || privacyState.address !== privacyStateAddress) {
    return;
  }

  const sourceNote = findSpendablePrivacyNote(privacyState, spendAuthority, normalizedCommitment);
  if (!sourceNote) {
    throw new Error("当前隐私状态未找到可花费的来源 note，请刷新隐私状态后重试");
  }

  const sourceNoteAmount = privacyNoteAmountToBigInt(sourceNote.amount);
  if (sourceNoteAmount < lamportsValue) {
    throw new Error(`隐私 note 余额不足：所选 note 金额为 ${sourceNoteAmount.toString()} lamports，发送金额为 ${lamportsValue.toString()} lamports`);
  }
}
