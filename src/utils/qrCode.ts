import QRCode, { type BitMatrix } from "qrcode";

export type QrMatrix = readonly (readonly boolean[])[];

const QR_QUIET_ZONE_MODULES = 4;

export function generateQrMatrix(value: string): QrMatrix {
  const qrValue = value.trim();
  if (!qrValue) {
    throw new Error("二维码内容不能为空");
  }

  try {
    const qrCode = QRCode.create(qrValue, { errorCorrectionLevel: "M" });
    const sourceSize = qrCode.modules.size;
    const targetSize = sourceSize + QR_QUIET_ZONE_MODULES * 2;
    const matrix: boolean[][] = [];

    for (let rowIndex = 0; rowIndex < targetSize; rowIndex += 1) {
      const matrixRow = buildQrMatrixRow(qrCode.modules, rowIndex, targetSize);
      matrix.push(matrixRow);
    }

    return matrix;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`生成二维码失败: ${message}`);
  }
}

function buildQrMatrixRow(
  modules: BitMatrix,
  targetRowIndex: number,
  targetSize: number
): boolean[] {
  const matrixRow: boolean[] = [];
  const sourceRowIndex = targetRowIndex - QR_QUIET_ZONE_MODULES;

  for (let columnIndex = 0; columnIndex < targetSize; columnIndex += 1) {
    const sourceColumnIndex = columnIndex - QR_QUIET_ZONE_MODULES;
    const inSourceBounds = isQrSourceCoordinate(sourceRowIndex, sourceColumnIndex, modules.size);
    matrixRow.push(inSourceBounds ? modules.get(sourceRowIndex, sourceColumnIndex) === 1 : false);
  }

  return matrixRow;
}

function isQrSourceCoordinate(rowIndex: number, columnIndex: number, sourceSize: number): boolean {
  if (rowIndex < 0 || columnIndex < 0) {
    return false;
  }
  return rowIndex < sourceSize && columnIndex < sourceSize;
}
