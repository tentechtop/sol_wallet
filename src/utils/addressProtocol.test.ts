import test from "node:test";
import assert from "node:assert/strict";
import bs58 from "bs58";
import {
  parseProtocolAddress,
  stripProtocolPrefix,
  toPrivacyAddress,
  toPrivacyReceiveAddress,
  toTransparentAddress
} from "./addressProtocol";

test("privacy receive address carries state and spend authority", () => {
  const stateRaw = testPublicKey(7);
  const spendAuthorityRaw = testPublicKey(9);
  const stateAddress = toPrivacyAddress(stateRaw);
  const spendAuthorityAddress = toTransparentAddress(spendAuthorityRaw);

  const receiveAddress = toPrivacyReceiveAddress(stateAddress, spendAuthorityAddress);
  const parsedAddress = parseProtocolAddress(receiveAddress);

  assert.equal(parsedAddress.protocol, "privacy_receive");
  assert.equal(parsedAddress.rawAddress, stateRaw);
  assert.equal(parsedAddress.stateAddress, stateRaw);
  assert.equal(parsedAddress.spendAuthority, spendAuthorityRaw);
  assert.equal(stripProtocolPrefix(receiveAddress), stateRaw);
});

test("legacy privacy state address is not a receive address", () => {
  const stateAddress = toPrivacyAddress(testPublicKey(11));
  const parsedAddress = parseProtocolAddress(stateAddress);

  assert.equal(parsedAddress.protocol, "privacy_state");
  assert.equal(parsedAddress.stateAddress, stripProtocolPrefix(stateAddress));
  assert.equal(parsedAddress.spendAuthority, undefined);
});

function testPublicKey(lastByte: number): string {
  const bytes = new Uint8Array(32);
  bytes[31] = lastByte;
  return bs58.encode(bytes);
}
