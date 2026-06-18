import assert from "node:assert/strict";
import test from "node:test";

import { generateQrMatrix } from "../src/utils/qrCode.ts";

test("二维码矩阵生成正方形静区", () => {
  const matrix = generateQrMatrix("t19m3BHK4XoXVWVGZzYJBKnaP99NLc4PzRt67n1WVQ3fnZ3t");

  assert.ok(matrix.length > 20);
  assert.equal(matrix[0].length, matrix.length);
  assert.equal(matrix[0].some(Boolean), false);
  assert.equal(matrix[matrix.length - 1].some(Boolean), false);
  assert.ok(matrix.some((matrixRow) => matrixRow.some(Boolean)));
});

test("二维码矩阵拒绝空内容", () => {
  assert.throws(() => generateQrMatrix("   "), /二维码内容不能为空/);
});
