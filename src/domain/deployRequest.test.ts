import test from "node:test";
import assert from "node:assert/strict";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex } from "@noble/hashes/utils";

import {
  loadDeployRequestFromQRCode,
  parseDeployRequestQRCode,
  postDeployRequestResult
} from "./deployRequest";
import { base64FromBytes } from "../utils/byteEncoding";

test("deploy request qr payload is parsed and bytecode hash is verified", async () => {
  const bytecode = Uint8Array.from([83, 86, 77, 49, 2, 0, 2, 0, 1, 2, 3, 4]);
  const bytecodeHash = bytesToHex(sha256(bytecode));
  const requestUrl = "http://127.0.0.1:39000/v1/deploy-requests/request-1";
  const expiresAtUnixMillis = Date.now() + 60_000;
  const qrPayload = JSON.stringify({
    type: "svm_deploy_request",
    version: 1,
    request_url: requestUrl,
    bytecode_hash: bytecodeHash,
    expires_at_unix_milli: expiresAtUnixMillis
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({
    id: "request-1",
    rpc_url: "http://101.35.87.31:8899",
    contract_name: "POP",
    bytecode_base64: base64FromBytes(bytecode),
    bytecode_hash: bytecodeHash,
    deposit_lamports: "50000",
    expires_at_unix_milli: expiresAtUnixMillis,
    manifest: {
      name: "pop",
      version: "1.0.0",
      compute_unit_limit: "100000",
      required_syscalls: ["asset_execute"]
    }
  }));

  try {
    const parsedQRCode = parseDeployRequestQRCode(qrPayload);
    const request = await loadDeployRequestFromQRCode(qrPayload);

    assert.equal(parsedQRCode?.requestUrl, requestUrl);
    assert.equal(request.id, "request-1");
    assert.equal(request.bytecodeLength, bytecode.length);
    assert.equal(request.depositLamports, 50_000n);
    assert.deepEqual(request.manifest.requiredSyscalls, ["asset_execute"]);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("deploy request callback posts normalized result body", async () => {
  const postedBodies: unknown[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (_url, init) => {
    postedBodies.push(JSON.parse(String(init?.body)));
    return new Response("{}", { status: 200 });
  };

  try {
    await postDeployRequestResult({
      id: "request-2",
      requestUrl: "http://127.0.0.1:39000/v1/deploy-requests/request-2",
      resultUrl: "http://127.0.0.1:39000/v1/deploy-requests/request-2/result",
      rpcUrl: "http://101.35.87.31:8899",
      chainId: "",
      contractName: "POP",
      bytecodeBase64: "",
      bytecodeHash: "0".repeat(64),
      bytecodeLength: 0,
      manifest: {
        name: "",
        version: "",
        computeUnitLimit: "",
        requiredSyscalls: [],
        upgradeAuthority: ""
      },
      depositLamports: 0n,
      expiresAtUnixMillis: Date.now() + 60_000
    }, {
      status: "submitted",
      signature: "sig",
      programAddress: "program",
      walletAddress: "wallet",
      submittedAtUnixMillis: 123
    });

    assert.deepEqual(postedBodies[0], {
      status: "submitted",
      wallet_address: "wallet",
      submitted_at_unix_milli: 123,
      signature: "sig",
      program_address: "program"
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
