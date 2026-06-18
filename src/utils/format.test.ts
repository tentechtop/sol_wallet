import test from "node:test";
import assert from "node:assert/strict";
import {
  formatGroupedInteger,
  formatRelativeTime,
  formatRpcEndpoint,
  formatShortValue,
  sumLamports
} from "./format";

test("formatGroupedInteger formats bigint and string values", () => {
  assert.equal(formatGroupedInteger(45000001n), "45,000,001");
  assert.equal(formatGroupedInteger("123456789"), "123,456,789");
  assert.equal(formatGroupedInteger(null), "--");
});

test("sumLamports aggregates numeric-like values", () => {
  assert.equal(sumLamports(10n, "20", 30)?.toString(), "60");
  assert.equal(sumLamports(null, undefined), null);
});

test("formatRelativeTime returns human friendly relative text", () => {
  const nowMillis = 10_000_000;
  assert.equal(formatRelativeTime(nowMillis - 30_000, nowMillis), "刚刚");
  assert.equal(formatRelativeTime(nowMillis - 120_000, nowMillis), "2 分钟前");
  assert.equal(formatRelativeTime(nowMillis - 7_200_000, nowMillis), "2 小时前");
});

test("formatRpcEndpoint extracts host and port", () => {
  assert.equal(formatRpcEndpoint("http://101.35.87.31:8899"), "101.35.87.31:8899");
  assert.equal(formatRpcEndpoint("not-a-url"), "not-a-url");
});

test("formatShortValue keeps head and tail when input is long", () => {
  assert.equal(formatShortValue("1234567890abcdefghij", 4, 4), "1234...ghij");
});
