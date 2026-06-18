const assert = require("node:assert/strict");
const test = require("node:test");

test("交易详情状态和摘要文案保持稳定", async () => {
  const {
    shortenTransactionValue,
    transactionLocationLabel,
    transactionStatusLabel
  } = await import("../src/utils/transactionDetail.ts");

  assert.equal(transactionStatusLabel("pending"), "待打包");
  assert.equal(transactionStatusLabel("finalized"), "已最终确认");
  assert.equal(transactionLocationLabel("block"), "区块");
  assert.equal(shortenTransactionValue("1234567890abcdefghijklmnopqrstuvwxyz"), "12345678...stuvwxyz");
});
