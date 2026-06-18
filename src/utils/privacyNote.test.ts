import test from "node:test";
import assert from "node:assert/strict";
import type { PrivacyStateResult } from "../api/jsonRpcClient";
import {
  calculatePrivateNoteChangeLamports,
  findSpendablePrivacyNote,
  privacyNoteAmountToBigInt,
  selectSpendablePrivacyNoteForAmount,
  sumSpendablePrivacyNoteLamports,
  validatePrivateNoteSpendCapacity
} from "./privacyNote";

const privacyState: PrivacyStateResult = {
  address: "state-address",
  version: 1,
  notes: [
    {
      commitment: "source-commitment",
      spend_authority: "owner-address",
      amount: 123456789,
      spent: false,
      spent_slot: 0,
      audit_records: []
    },
    {
      commitment: "spent-commitment",
      spend_authority: "owner-address",
      amount: "100",
      spent: true,
      spent_slot: 8,
      audit_records: []
    },
    {
      commitment: "small-commitment",
      spend_authority: "owner-address",
      amount: "500",
      spent: false,
      spent_slot: 0,
      audit_records: []
    }
  ],
  spent_nullifiers: []
};

test("privacyNoteAmountToBigInt accepts numeric and string amounts", () => {
  assert.equal(privacyNoteAmountToBigInt(123).toString(), "123");
  assert.equal(privacyNoteAmountToBigInt("456").toString(), "456");
});

test("findSpendablePrivacyNote ignores spent notes", () => {
  assert.equal(findSpendablePrivacyNote(privacyState, "owner-address", "spent-commitment"), null);
  assert.equal(findSpendablePrivacyNote(privacyState, "owner-address", "source-commitment")?.amount, 123456789);
});

test("validatePrivateNoteSpendCapacity rejects private note overspend", () => {
  assert.throws(
    () => validatePrivateNoteSpendCapacity(privacyState, "state-address", "owner-address", "source-commitment", 123456790n),
    /余额不足/
  );
});

test("validatePrivateNoteSpendCapacity accepts partial and full private note spend", () => {
  assert.doesNotThrow(() => {
    validatePrivateNoteSpendCapacity(privacyState, "state-address", "owner-address", "source-commitment", 1n);
    validatePrivateNoteSpendCapacity(privacyState, "state-address", "owner-address", "source-commitment", 123456789n);
  });
});

test("calculatePrivateNoteChangeLamports returns private note change amount", () => {
  assert.equal(
    calculatePrivateNoteChangeLamports(privacyState, "state-address", "owner-address", "source-commitment", 123456000n),
    789n
  );
  assert.equal(
    calculatePrivateNoteChangeLamports(privacyState, "state-address", "owner-address", "source-commitment", 123456789n),
    0n
  );
});

test("calculatePrivateNoteChangeLamports skips unknown local state", () => {
  assert.equal(
    calculatePrivateNoteChangeLamports(privacyState, "other-state", "owner-address", "source-commitment", 1n),
    0n
  );
});

test("selectSpendablePrivacyNoteForAmount picks smallest sufficient note", () => {
  assert.equal(
    selectSpendablePrivacyNoteForAmount(privacyState, "state-address", "owner-address", 400n)?.commitment,
    "small-commitment"
  );
  assert.equal(
    selectSpendablePrivacyNoteForAmount(privacyState, "state-address", "owner-address", 501n)?.commitment,
    "source-commitment"
  );
  assert.equal(
    selectSpendablePrivacyNoteForAmount(privacyState, "state-address", "owner-address", 123456790n),
    null
  );
});

test("sumSpendablePrivacyNoteLamports ignores spent and foreign state notes", () => {
  assert.equal(sumSpendablePrivacyNoteLamports(privacyState, "state-address", "owner-address"), 123457289n);
  assert.equal(sumSpendablePrivacyNoteLamports(privacyState, "other-state", "owner-address"), 0n);
});
