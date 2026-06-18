import bs58 from "bs58";

export type AddressProtocol = "transparent" | "privacy_state" | "privacy_receive" | "raw";

export type ParsedAddress = {
  readonly protocol: AddressProtocol;
  readonly rawAddress: string;
  readonly hasPrefix: boolean;
  readonly stateAddress?: string;
  readonly spendAuthority?: string;
};

const TRANSPARENT_TYPE_BYTE = 0x00;
const PRIVACY_STATE_TYPE_BYTE = 0x01;
const PRIVACY_RECEIVE_TYPE_BYTE = 0x02;
const RAW_PUBLIC_KEY_BYTES = 32;
const PROTOCOL_ADDRESS_BYTES = RAW_PUBLIC_KEY_BYTES + 1;
const PRIVACY_RECEIVE_ADDRESS_BYTES = RAW_PUBLIC_KEY_BYTES * 2 + 1;

export function parseProtocolAddress(value: string): ParsedAddress {
  const address = value.trim();
  if (address.length === 0) {
    throw new Error("地址不能为空");
  }

  const prefix = address.charAt(0);
  const hasPrefix = prefix === "t" || prefix === "z";
  const encodedBody = hasPrefix ? address.slice(1) : address;
  const decodedBody = bs58.decode(encodedBody);

  if (decodedBody.length === PROTOCOL_ADDRESS_BYTES) {
    return parseTypedAddress(prefix, hasPrefix, decodedBody);
  }
  if (decodedBody.length === PRIVACY_RECEIVE_ADDRESS_BYTES) {
    return parsePrivacyReceiveAddress(prefix, hasPrefix, decodedBody);
  }
  if (decodedBody.length === RAW_PUBLIC_KEY_BYTES && !hasPrefix) {
    return { protocol: "raw", rawAddress: bs58.encode(decodedBody), hasPrefix: false };
  }
  throw new Error("地址载荷长度不合法");
}

export function stripProtocolPrefix(value: string): string {
  return parseProtocolAddress(value).rawAddress;
}

export function toTransparentAddress(rawAddress: string): string {
  return encodeTypedAddress(rawAddress, TRANSPARENT_TYPE_BYTE, "t");
}

export function toPrivacyAddress(rawAddress: string): string {
  return encodeTypedAddress(rawAddress, PRIVACY_STATE_TYPE_BYTE, "z");
}

export function toPrivacyReceiveAddress(stateAddress: string, spendAuthority: string): string {
  const stateBytes = publicKeyBytesFromAddress(stateAddress, "隐私状态账户");
  const spendAuthorityBytes = publicKeyBytesFromAddress(spendAuthority, "Spend Authority");
  const encodedBytes = new Uint8Array(PRIVACY_RECEIVE_ADDRESS_BYTES);
  encodedBytes[0] = PRIVACY_RECEIVE_TYPE_BYTE;
  encodedBytes.set(stateBytes, 1);
  encodedBytes.set(spendAuthorityBytes, 1 + RAW_PUBLIC_KEY_BYTES);
  return `z${bs58.encode(encodedBytes)}`;
}

function parseTypedAddress(prefix: string, hasPrefix: boolean, decodedBody: Uint8Array): ParsedAddress {
  const typeByte = decodedBody[0];
  const rawAddress = bs58.encode(decodedBody.slice(1));

  if (typeByte === TRANSPARENT_TYPE_BYTE) {
    validatePrefix(prefix, hasPrefix, "t");
    return { protocol: "transparent", rawAddress, hasPrefix };
  }
  if (typeByte === PRIVACY_STATE_TYPE_BYTE) {
    validatePrefix(prefix, hasPrefix, "z");
    return { protocol: "privacy_state", rawAddress, hasPrefix, stateAddress: rawAddress };
  }
  throw new Error("地址类型字节不支持");
}

function parsePrivacyReceiveAddress(prefix: string, hasPrefix: boolean, decodedBody: Uint8Array): ParsedAddress {
  const typeByte = decodedBody[0];
  if (typeByte !== PRIVACY_RECEIVE_TYPE_BYTE) {
    throw new Error("地址载荷长度与类型不匹配");
  }
  validatePrefix(prefix, hasPrefix, "z");
  const stateAddress = bs58.encode(decodedBody.slice(1, 1 + RAW_PUBLIC_KEY_BYTES));
  const spendAuthority = bs58.encode(decodedBody.slice(1 + RAW_PUBLIC_KEY_BYTES));
  return {
    protocol: "privacy_receive",
    rawAddress: stateAddress,
    hasPrefix,
    stateAddress,
    spendAuthority
  };
}

function validatePrefix(prefix: string, hasPrefix: boolean, expectedPrefix: string): void {
  if (hasPrefix && prefix !== expectedPrefix) {
    throw new Error("地址前缀与二进制类型不一致");
  }
}

function encodeTypedAddress(rawAddress: string, typeByte: number, prefix: "t" | "z"): string {
  const rawBytes = publicKeyBytesFromAddress(rawAddress, "公钥");
  const encodedBytes = new Uint8Array(PROTOCOL_ADDRESS_BYTES);
  encodedBytes[0] = typeByte;
  encodedBytes.set(rawBytes, 1);
  return `${prefix}${bs58.encode(encodedBytes)}`;
}

function publicKeyBytesFromAddress(address: string, label: string): Uint8Array {
  const parsedAddress = parseProtocolAddress(address);
  if (parsedAddress.protocol === "privacy_receive") {
    throw new Error(`${label}不能是完整隐私收款地址`);
  }
  const rawBytes = bs58.decode(parsedAddress.rawAddress);
  if (rawBytes.length !== RAW_PUBLIC_KEY_BYTES) {
    throw new Error(`${label}长度不合法`);
  }
  return rawBytes;
}
