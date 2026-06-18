import type { PeerNetworkPeer, PeerNetworkResult, ValidatorInfo } from "../api/jsonRpcClient";

export type ValidatorTopologyRow = {
  readonly validatorId: string;
  readonly accountAddress: string;
  readonly peerId: string;
  readonly chainStatus: string;
  readonly stakeLamports: number;
  readonly selfStakeLamports: number;
  readonly delegatedLamports: number;
  readonly delegatorCount: number;
  readonly commissionBps: number;
  readonly voteCredits: number;
  readonly rewardLamports: number;
  readonly lastRewardedSlot: number;
  readonly lastRewardEpoch: number;
  readonly discovered: boolean;
  readonly connected: boolean;
  readonly bestAddress: string;
  readonly peerRole: string;
  readonly peerRoles: readonly string[];
  readonly peerCapabilities: number;
  readonly peerCapabilityNames: readonly string[];
  readonly peerStatus: string;
  readonly lastError: string;
  readonly stakeEligible: boolean;
  readonly stakeBlockedReason: string;
};

export type ValidatorTopologySummary = {
  readonly totalCount: number;
  readonly discoveredCount: number;
  readonly connectedCount: number;
};

export function buildValidatorTopologyRows(
  validators: readonly ValidatorInfo[],
  peerNetwork: PeerNetworkResult | null
): readonly ValidatorTopologyRow[] {
  const peerMap = new Map<string, PeerNetworkPeer>();
  for (const peer of peerNetwork?.peers ?? []) {
    peerMap.set(peer.peer_id, peer);
  }

  return [...validators]
    .map((validator) => buildValidatorTopologyRow(validator, peerMap.get(validator.p2p_peer_id)))
    .sort(compareValidatorTopologyRows);
}

export function summarizeValidatorTopology(rows: readonly ValidatorTopologyRow[]): ValidatorTopologySummary {
  let discoveredCount = 0;
  let connectedCount = 0;

  for (const row of rows) {
    if (row.discovered) {
      discoveredCount += 1;
    }
    if (row.connected) {
      connectedCount += 1;
    }
  }

  return {
    totalCount: rows.length,
    discoveredCount,
    connectedCount
  };
}

export function filterStakeEligibleValidatorRows(
  rows: readonly ValidatorTopologyRow[]
): readonly ValidatorTopologyRow[] {
  return rows.filter((row) => row.stakeEligible);
}

export function isStakeEligibleValidatorRow(row: ValidatorTopologyRow): boolean {
  return row.stakeEligible;
}

function buildValidatorTopologyRow(
  validator: ValidatorInfo,
  peer: PeerNetworkPeer | undefined
): ValidatorTopologyRow {
  const bestAddress = resolveBestAddress(peer);
  const discovered = bestAddress.length > 0 || Boolean(peer);
  const peerCapabilities = peer?.capabilities ?? 0;
  const peerCapabilityNames = peer?.capability_names ?? [];
  const peerRoles = peer?.roles ?? [];
  const stakeEligibility = resolveStakeEligibility(validator, peer);
  return {
    validatorId: validator.validator_id,
    accountAddress: validator.account_address,
    peerId: validator.p2p_peer_id,
    chainStatus: validator.status,
    stakeLamports: validator.stake_lamports,
    selfStakeLamports: validator.self_stake_lamports ?? 0,
    delegatedLamports: validator.delegated_lamports ?? 0,
    delegatorCount: validator.delegator_count ?? 0,
    commissionBps: validator.commission_bps,
    voteCredits: validator.vote_credits ?? 0,
    rewardLamports: validator.reward_lamports ?? 0,
    lastRewardedSlot: validator.last_rewarded_slot ?? 0,
    lastRewardEpoch: validator.last_reward_epoch ?? 0,
    discovered,
    connected: peer?.connected ?? false,
    bestAddress,
    peerRole: peer?.role ?? "unknown",
    peerRoles,
    peerCapabilities,
    peerCapabilityNames,
    peerStatus: peer?.status ?? "unknown",
    lastError: peer?.last_error ?? "",
    stakeEligible: stakeEligibility.eligible,
    stakeBlockedReason: stakeEligibility.reason
  };
}

function compareValidatorTopologyRows(left: ValidatorTopologyRow, right: ValidatorTopologyRow): number {
  if (left.stakeEligible !== right.stakeEligible) {
    return left.stakeEligible ? -1 : 1;
  }
  if (left.connected !== right.connected) {
    return left.connected ? -1 : 1;
  }
  if (left.discovered !== right.discovered) {
    return left.discovered ? -1 : 1;
  }
  if (left.stakeLamports !== right.stakeLamports) {
    return right.stakeLamports - left.stakeLamports;
  }
  return left.validatorId.localeCompare(right.validatorId);
}

function resolveStakeEligibility(
  validator: ValidatorInfo,
  peer: PeerNetworkPeer | undefined
): { readonly eligible: boolean; readonly reason: string } {
  if (!isActiveValidatorStatus(validator.status)) {
    return { eligible: false, reason: "validator_not_active" };
  }
  if (!peer) {
    return { eligible: true, reason: "" };
  }
  if (isValidatorPeer(peer)) {
    return { eligible: true, reason: "" };
  }
  return { eligible: false, reason: "peer_role_not_validator" };
}

function isActiveValidatorStatus(status: string): boolean {
  const normalizedStatus = status.trim().toLowerCase();
  return normalizedStatus === "active" || normalizedStatus === "activated" || normalizedStatus === "registered";
}

function isValidatorPeer(peer: PeerNetworkPeer): boolean {
  if (peer.validator) {
    return true;
  }
  if (normalizedPeerRole(peer.role) === "validator") {
    return true;
  }
  if ((peer.roles ?? []).some((role) => normalizedPeerRole(role) === "validator")) {
    return true;
  }
  if ((peer.capabilities ?? 0) & 4) {
    return true;
  }
  return (peer.capability_names ?? []).some((name) => normalizedPeerRole(name) === "validator");
}

function normalizedPeerRole(value: string): string {
  return value.trim().toLowerCase().replaceAll("-", "_");
}

function resolveBestAddress(peer: PeerNetworkPeer | undefined): string {
  if (!peer) {
    return "";
  }
  if (peer.best_address?.trim().length) {
    return peer.best_address;
  }
  if (peer.verified_addresses?.[0]) {
    return peer.verified_addresses[0];
  }
  if (peer.advertised_addresses?.[0]) {
    return peer.advertised_addresses[0];
  }
  return peer.connection?.remote_address ?? "";
}
