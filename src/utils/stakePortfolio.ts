import type { DelegationInfo, ValidatorInfo } from "../api/jsonRpcClient";

export type SelfStakePosition = {
  readonly validatorAddress: string;
  readonly validatorId: string;
  readonly status: string;
  readonly activeLamports: bigint;
  readonly pendingLamports: bigint;
  readonly unlockingLamports: bigint;
  readonly totalLamports: bigint;
  readonly rewardLamports: bigint;
  readonly commissionRewardLamports: bigint;
  readonly commissionBps: number;
};

export type DelegatedStakePosition = {
  readonly validatorAddress: string;
  readonly validatorId: string;
  readonly status: string;
  readonly activeLamports: bigint;
  readonly pendingLamports: bigint;
  readonly unlockingLamports: bigint;
  readonly totalLamports: bigint;
  readonly rewardLamports: bigint;
};

export type StakePortfolio = {
  readonly selfActiveLamports: bigint;
  readonly selfPendingLamports: bigint;
  readonly selfUnlockingLamports: bigint;
  readonly selfTotalLamports: bigint;
  readonly selfRewardLamports: bigint;
  readonly commissionRewardLamports: bigint;
  readonly delegatedActiveLamports: bigint;
  readonly delegatedPendingLamports: bigint;
  readonly delegatedUnlockingLamports: bigint;
  readonly delegatedTotalLamports: bigint;
  readonly delegatedRewardLamports: bigint;
  readonly totalStakeLamports: bigint;
  readonly totalRewardLamports: bigint;
  readonly selfPositions: readonly SelfStakePosition[];
  readonly delegatedPositions: readonly DelegatedStakePosition[];
};

export function buildStakePortfolio(
  validators: readonly ValidatorInfo[],
  walletAddress: string
): StakePortfolio {
  const normalizedWalletAddress = walletAddress.trim();
  const selfPositions: SelfStakePosition[] = [];
  const delegatedPositions: DelegatedStakePosition[] = [];

  if (!normalizedWalletAddress) {
    return summarizeStakePortfolio(selfPositions, delegatedPositions);
  }

  for (const validator of validators) {
    if (validator.staker_address?.trim() === normalizedWalletAddress) {
      selfPositions.push(selfStakePosition(validator));
    }
    for (const delegation of validator.delegations ?? []) {
      if (delegation.delegator_address.trim() === normalizedWalletAddress) {
        delegatedPositions.push(delegatedStakePosition(validator, delegation));
      }
    }
  }

  return summarizeStakePortfolio(selfPositions, delegatedPositions);
}

function selfStakePosition(validator: ValidatorInfo): SelfStakePosition {
  const activeLamports = lamportsToBigInt(validator.self_stake_lamports);
  const pendingLamports = lamportsToBigInt(validator.self_pending_stake_lamports);
  const unlockingLamports = lamportsToBigInt(validator.self_unlocking_stake_lamports);
  return {
    validatorAddress: validator.account_address,
    validatorId: validator.validator_id,
    status: validator.status,
    activeLamports,
    pendingLamports,
    unlockingLamports,
    totalLamports: activeLamports + pendingLamports + unlockingLamports,
    rewardLamports: lamportsToBigInt(validator.self_reward_lamports),
    commissionRewardLamports: lamportsToBigInt(validator.commission_reward_lamports),
    commissionBps: validator.commission_bps
  };
}

function delegatedStakePosition(
  validator: ValidatorInfo,
  delegation: DelegationInfo
): DelegatedStakePosition {
  const activeLamports = lamportsToBigInt(delegation.active_stake_lamports);
  const pendingLamports = lamportsToBigInt(delegation.pending_stake_lamports);
  const unlockingLamports = lamportsToBigInt(delegation.unlocking_stake_lamports);
  return {
    validatorAddress: validator.account_address,
    validatorId: validator.validator_id,
    status: validator.status,
    activeLamports,
    pendingLamports,
    unlockingLamports,
    totalLamports: activeLamports + pendingLamports + unlockingLamports,
    rewardLamports: lamportsToBigInt(delegation.reward_lamports)
  };
}

function summarizeStakePortfolio(
  selfPositions: readonly SelfStakePosition[],
  delegatedPositions: readonly DelegatedStakePosition[]
): StakePortfolio {
  const selfActiveLamports = sumBigInt(selfPositions.map((position) => position.activeLamports));
  const selfPendingLamports = sumBigInt(selfPositions.map((position) => position.pendingLamports));
  const selfUnlockingLamports = sumBigInt(selfPositions.map((position) => position.unlockingLamports));
  const selfTotalLamports = sumBigInt(selfPositions.map((position) => position.totalLamports));
  const selfRewardLamports = sumBigInt(selfPositions.map((position) => position.rewardLamports));
  const commissionRewardLamports = sumBigInt(selfPositions.map((position) => position.commissionRewardLamports));
  const delegatedActiveLamports = sumBigInt(delegatedPositions.map((position) => position.activeLamports));
  const delegatedPendingLamports = sumBigInt(delegatedPositions.map((position) => position.pendingLamports));
  const delegatedUnlockingLamports = sumBigInt(delegatedPositions.map((position) => position.unlockingLamports));
  const delegatedTotalLamports = sumBigInt(delegatedPositions.map((position) => position.totalLamports));
  const delegatedRewardLamports = sumBigInt(delegatedPositions.map((position) => position.rewardLamports));
  return {
    selfActiveLamports,
    selfPendingLamports,
    selfUnlockingLamports,
    selfTotalLamports,
    selfRewardLamports,
    commissionRewardLamports,
    delegatedActiveLamports,
    delegatedPendingLamports,
    delegatedUnlockingLamports,
    delegatedTotalLamports,
    delegatedRewardLamports,
    totalStakeLamports: selfTotalLamports + delegatedTotalLamports,
    totalRewardLamports: selfRewardLamports + commissionRewardLamports + delegatedRewardLamports,
    selfPositions,
    delegatedPositions
  };
}

function sumBigInt(values: readonly bigint[]): bigint {
  let total = 0n;
  for (const value of values) {
    total += value;
  }
  return total;
}

function lamportsToBigInt(value: number | string | null | undefined): bigint {
  if (value === null || value === undefined) {
    return 0n;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value) || !Number.isInteger(value) || value < 0) {
      return 0n;
    }
    return BigInt(value);
  }
  const normalizedValue = value.trim();
  if (!/^\d+$/.test(normalizedValue)) {
    return 0n;
  }
  return BigInt(normalizedValue);
}
