import test from "node:test";
import assert from "node:assert/strict";
import { buildStakePortfolio } from "./stakePortfolio";
import type { ValidatorInfo } from "../api/jsonRpcClient";

test("stake portfolio groups self stake and delegated stake for current wallet", () => {
  const validators: readonly ValidatorInfo[] = [
    {
      validator_id: "validator-a-id",
      account_address: "validator-a",
      staker_address: "wallet-a",
      consensus_public_key: "consensus-a",
      p2p_peer_id: "peer-a",
      stake_lamports: 30_000,
      self_stake_lamports: 10_000,
      self_pending_stake_lamports: 2_000,
      self_unlocking_stake_lamports: 1_000,
      self_reward_lamports: 300,
      commission_reward_lamports: 55,
      delegated_lamports: 5_000,
      delegator_count: 1,
      status: "active",
      commission_bps: 500,
      delegations: [
        {
          delegator_address: "wallet-b",
          active_stake_lamports: 5_000,
          pending_stake_lamports: 0,
          unlocking_stake_lamports: 0,
          reward_lamports: 40,
          activation_epoch: 1,
          deactivation_epoch: 0,
          unlock_epoch: 0
        }
      ]
    },
    {
      validator_id: "validator-b-id",
      account_address: "validator-b",
      consensus_public_key: "consensus-b",
      p2p_peer_id: "peer-b",
      stake_lamports: 20_000,
      self_stake_lamports: 20_000,
      status: "active",
      commission_bps: 0,
      delegations: [
        {
          delegator_address: "wallet-a",
          active_stake_lamports: 7_000,
          pending_stake_lamports: 3_000,
          unlocking_stake_lamports: 1_000,
          reward_lamports: 88,
          activation_epoch: 2,
          deactivation_epoch: 0,
          unlock_epoch: 0
        }
      ]
    }
  ];

  const portfolio = buildStakePortfolio(validators, "wallet-a");

  assert.equal(portfolio.selfTotalLamports, 13_000n);
  assert.equal(portfolio.selfRewardLamports, 300n);
  assert.equal(portfolio.commissionRewardLamports, 55n);
  assert.equal(portfolio.delegatedTotalLamports, 11_000n);
  assert.equal(portfolio.delegatedRewardLamports, 88n);
  assert.equal(portfolio.totalStakeLamports, 24_000n);
  assert.equal(portfolio.totalRewardLamports, 443n);
  assert.equal(portfolio.selfPositions.length, 1);
  assert.equal(portfolio.delegatedPositions.length, 1);
});

test("stake portfolio returns zero summary without wallet address", () => {
  const portfolio = buildStakePortfolio([], "");

  assert.equal(portfolio.totalStakeLamports, 0n);
  assert.equal(portfolio.totalRewardLamports, 0n);
  assert.equal(portfolio.selfPositions.length, 0);
  assert.equal(portfolio.delegatedPositions.length, 0);
});
