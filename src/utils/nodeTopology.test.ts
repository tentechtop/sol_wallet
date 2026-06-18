import test from "node:test";
import assert from "node:assert/strict";
import {
  buildValidatorTopologyRows,
  filterStakeEligibleValidatorRows
} from "./nodeTopology";
import type { PeerNetworkResult, ValidatorInfo } from "../api/jsonRpcClient";

test("stake eligible rows exclude rpc gateway peer even when chain validator set contains it", () => {
  const validators: readonly ValidatorInfo[] = [
    validator("validator-account", "validator-peer", "active"),
    validator("rpc-account", "rpc-peer", "active")
  ];
  const peerNetwork: PeerNetworkResult = {
    local_peer_id: "local-peer",
    peers: [
      peer("validator-peer", "validator", 4, true),
      peer("rpc-peer", "public_rpc", 17, false)
    ]
  };

  const rows = buildValidatorTopologyRows(validators, peerNetwork);
  const eligibleRows = filterStakeEligibleValidatorRows(rows);

  assert.deepEqual(eligibleRows.map((row) => row.accountAddress), ["validator-account"]);
  const rpcRow = rows.find((row) => row.accountAddress === "rpc-account");
  assert.equal(rpcRow?.stakeEligible, false);
  assert.equal(rpcRow?.stakeBlockedReason, "peer_role_not_validator");
});

test("stake eligible rows require active chain status", () => {
  const validators: readonly ValidatorInfo[] = [
    validator("inactive-account", "validator-peer", "inactive")
  ];
  const peerNetwork: PeerNetworkResult = {
    local_peer_id: "local-peer",
    peers: [peer("validator-peer", "validator", 4, true)]
  };

  const rows = buildValidatorTopologyRows(validators, peerNetwork);

  assert.equal(rows[0]?.stakeEligible, false);
  assert.equal(rows[0]?.stakeBlockedReason, "validator_not_active");
});

test("stake eligible rows accept validator from role array", () => {
  const validators: readonly ValidatorInfo[] = [
    validator("validator-account", "validator-peer", "active")
  ];
  const peerNetwork: PeerNetworkResult = {
    local_peer_id: "local-peer",
    peers: [peer("validator-peer", "full", 1, false, ["full", "validator"])]
  };

  const rows = buildValidatorTopologyRows(validators, peerNetwork);

  assert.equal(rows[0]?.stakeEligible, true);
  assert.deepEqual(rows[0]?.peerRoles, ["full", "validator"]);
});

test("validator reward counters are preserved in topology rows", () => {
  const validators: readonly ValidatorInfo[] = [
    {
      ...validator("validator-account", "validator-peer", "active"),
      vote_credits: 9,
      reward_lamports: 12_345,
      last_rewarded_slot: 77,
      last_reward_epoch: 4
    }
  ];

  const rows = buildValidatorTopologyRows(validators, null);

  assert.equal(rows[0]?.voteCredits, 9);
  assert.equal(rows[0]?.rewardLamports, 12_345);
  assert.equal(rows[0]?.lastRewardedSlot, 77);
  assert.equal(rows[0]?.lastRewardEpoch, 4);
});

function validator(accountAddress: string, peerId: string, status: string): ValidatorInfo {
  return {
    validator_id: accountAddress,
    account_address: accountAddress,
    consensus_public_key: `${accountAddress}-consensus`,
    p2p_peer_id: peerId,
    stake_lamports: 10_000_000,
    self_stake_lamports: 10_000_000,
    delegated_lamports: 0,
    delegator_count: 0,
    status,
    commission_bps: 0
  };
}

function peer(
  peerId: string,
  role: string,
  capabilities: number,
  validatorFlag: boolean,
  roles: readonly string[] = []
) {
  return {
    peer_id: peerId,
    status: "connected",
    role,
    roles,
    capabilities,
    capability_names: capabilities & 4 ? ["validator"] : ["relay", "dht"],
    validator: validatorFlag,
    connected: true,
    latest_slot: 1,
    block_height: 1,
    failure_count: 0,
    last_seen_unix_milli: 1,
    last_connected_unix_milli: 1,
    last_disconnected_unix_milli: 0
  };
}
