import test from "node:test";
import assert from "node:assert/strict";
import type { AccountTransactionRecordResult } from "../api/jsonRpcClient";
import {
  transactionHistoryDirectionLabel,
  transactionHistoryKindLabel,
  transactionHistorySignedAmount,
  transactionHistoryTitle
} from "./transactionDetail";

function buildRecord(overrides: Partial<AccountTransactionRecordResult>): AccountTransactionRecordResult {
  return {
    signature: "sig-1",
    direction: "outgoing",
    kind: "transfer",
    counterparty: "counterparty",
    amount_lamports: "25",
    block_height: 12,
    slot: 34,
    blockhash: "blockhash",
    submit_time_unix_milli: 1000,
    finalized: false,
    status: "confirmed",
    location: "block",
    ...overrides
  };
}

test("transactionHistoryTitle maps transparent and privacy records", () => {
  assert.equal(transactionHistoryTitle(buildRecord({ direction: "incoming", kind: "transfer" })), "收款");
  assert.equal(transactionHistoryTitle(buildRecord({ direction: "outgoing", kind: "transfer" })), "转账");
  assert.equal(transactionHistoryTitle(buildRecord({ kind: "privacy_deposit" })), "转入隐私");
  assert.equal(transactionHistoryTitle(buildRecord({ kind: "privacy_withdraw", direction: "incoming" })), "转出隐私");
  assert.equal(transactionHistoryTitle(buildRecord({ kind: "slash" })), "罚没");
});

test("transactionHistoryKindLabel maps chain history kinds", () => {
  assert.equal(transactionHistoryKindLabel(buildRecord({ kind: "transfer" })), "透明转账");
  assert.equal(transactionHistoryKindLabel(buildRecord({ kind: "privacy_deposit" })), "透明转入隐私");
  assert.equal(transactionHistoryKindLabel(buildRecord({ kind: "privacy_withdraw" })), "隐私转出透明");
  assert.equal(transactionHistoryKindLabel(buildRecord({ kind: "stake_deposit" })), "质押");
});

test("transactionHistorySignedAmount and direction use record direction", () => {
  assert.equal(transactionHistoryDirectionLabel("incoming"), "收入");
  assert.equal(transactionHistoryDirectionLabel("outgoing"), "支出");
  assert.equal(transactionHistorySignedAmount(buildRecord({ direction: "incoming", amount_lamports: "99" })), "+99");
  assert.equal(transactionHistorySignedAmount(buildRecord({ direction: "outgoing", amount_lamports: "99" })), "-99");
});
