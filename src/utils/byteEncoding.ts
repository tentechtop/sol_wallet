const BASE64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
const BASE64_LOOKUP = buildBase64Lookup();

export function bytesFromBase64(value: string): Uint8Array {
  const normalizedValue = value.replace(/\s/g, "");
  if (normalizedValue.length === 0 || normalizedValue.length % 4 !== 0) {
    throw new Error("base64 数据长度非法");
  }
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(normalizedValue)) {
    throw new Error("base64 数据包含非法字符");
  }

  const paddingLength = normalizedValue.endsWith("==") ? 2 : normalizedValue.endsWith("=") ? 1 : 0;
  const outputLength = normalizedValue.length / 4 * 3 - paddingLength;
  const output = new Uint8Array(outputLength);
  let outputOffset = 0;

  for (let index = 0; index < normalizedValue.length; index += 4) {
    const first = decodeBase64Char(normalizedValue[index], "base64 第 1 字节");
    const second = decodeBase64Char(normalizedValue[index + 1], "base64 第 2 字节");
    const third = normalizedValue[index + 2] === "=" ? 0 : decodeBase64Char(normalizedValue[index + 2], "base64 第 3 字节");
    const fourth = normalizedValue[index + 3] === "=" ? 0 : decodeBase64Char(normalizedValue[index + 3], "base64 第 4 字节");
    const triple = (first << 18) | (second << 12) | (third << 6) | fourth;

    if (outputOffset < outputLength) {
      output[outputOffset] = (triple >>> 16) & 0xff;
      outputOffset += 1;
    }
    if (outputOffset < outputLength) {
      output[outputOffset] = (triple >>> 8) & 0xff;
      outputOffset += 1;
    }
    if (outputOffset < outputLength) {
      output[outputOffset] = triple & 0xff;
      outputOffset += 1;
    }
  }

  return output;
}

export function base64FromBytes(bytes: Uint8Array): string {
  let output = "";
  for (let index = 0; index < bytes.length; index += 3) {
    const first = bytes[index] ?? 0;
    const second = bytes[index + 1] ?? 0;
    const third = bytes[index + 2] ?? 0;
    const triple = (first << 16) | (second << 8) | third;
    output += BASE64_ALPHABET[(triple >>> 18) & 0x3f];
    output += BASE64_ALPHABET[(triple >>> 12) & 0x3f];
    output += index + 1 < bytes.length ? BASE64_ALPHABET[(triple >>> 6) & 0x3f] : "=";
    output += index + 2 < bytes.length ? BASE64_ALPHABET[triple & 0x3f] : "=";
  }
  return output;
}

function buildBase64Lookup(): Record<string, number> {
  const lookup: Record<string, number> = {};
  for (let index = 0; index < BASE64_ALPHABET.length; index += 1) {
    const char = BASE64_ALPHABET[index];
    if (char !== undefined) {
      lookup[char] = index;
    }
  }
  return lookup;
}

function decodeBase64Char(value: string | undefined, fieldName: string): number {
  if (value === undefined || BASE64_LOOKUP[value] === undefined) {
    throw new Error(`${fieldName} 非法`);
  }
  return BASE64_LOOKUP[value];
}
