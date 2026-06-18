const assert = require("node:assert/strict");
const test = require("node:test");

const BASE58_PATTERN = /^[1-9A-HJ-NP-Za-km-z]+$/;

test("seed 派生地址保持确定性", async () => {
  const { deriveWalletAccount } = await import("../src/domain/wallet.ts");
  const first = deriveWalletAccount("alice");
  const second = deriveWalletAccount(" alice ");

  assert.equal(first.address, second.address);
  assert.match(first.address, BASE58_PATTERN);
});

test("地址协议由二进制首字节决定类型", async () => {
  const { deriveWalletAccount } = await import("../src/domain/wallet.ts");
  const { parseProtocolAddress, toPrivacyAddress, toTransparentAddress } = await import("../src/utils/addressProtocol.ts");
  const account = deriveWalletAccount("alice");
  const transparentAddress = toTransparentAddress(account.address);
  const privacyAddress = toPrivacyAddress(account.address);

  assert.equal(transparentAddress.startsWith("t"), true);
  assert.equal(privacyAddress.startsWith("z"), true);
  assert.deepEqual(parseProtocolAddress(transparentAddress), {
    protocol: "transparent",
    rawAddress: account.address,
    hasPrefix: true
  });
  assert.deepEqual(parseProtocolAddress(privacyAddress), {
    protocol: "privacy_state",
    rawAddress: account.address,
    hasPrefix: true,
    stateAddress: account.address
  });
});

test("地址协议拒绝前缀和二进制类型不一致", async () => {
  const { deriveWalletAccount } = await import("../src/domain/wallet.ts");
  const { parseProtocolAddress, toPrivacyAddress } = await import("../src/utils/addressProtocol.ts");
  const account = deriveWalletAccount("alice");
  const privacyAddress = toPrivacyAddress(account.address);
  const forgedAddress = `t${privacyAddress.slice(1)}`;

  assert.throws(() => parseProtocolAddress(forgedAddress), /前缀与二进制类型不一致/);
});

test("创世账户必须通过创世助记词映射", async () => {
  const { deriveWalletAccount } = await import("../src/domain/wallet.ts");
  const { GENESIS_STAKER_MNEMONIC, mnemonicToSeed } = await import("../src/domain/mnemonic.ts");
  const seed = mnemonicToSeed(GENESIS_STAKER_MNEMONIC);
  const account = deriveWalletAccount(seed);

  assert.equal(seed, GENESIS_STAKER_MNEMONIC);
  assert.equal(account.address, "4vgAxQAXeKXhyrJyQ5XDXzr1wR92NaS631GEkDjdhRn9");
});

test("普通助记词不会默认使用创世账户", async () => {
  const { mnemonicToSeed } = await import("../src/domain/mnemonic.ts");
  const mnemonic = "able acid agent anchor april asset balance beacon binary bridge budget canvas";

  assert.equal(mnemonicToSeed(mnemonic), mnemonic);
});

test("生成助记词返回 12 个单词", async () => {
  const { createMnemonic, validateMnemonic } = await import("../src/domain/mnemonic.ts");
  const mnemonic = createMnemonic();

  assert.equal(mnemonic.split(" ").length, 12);
  assert.equal(validateMnemonic(mnemonic), "");
});

test("lamports 只接受 uint64 正整数", async () => {
  const { parseLamports } = await import("../src/utils/validation.ts");

  assert.equal(parseLamports("1"), 1n);
  assert.throws(() => parseLamports("0"), /正整数/);
  assert.throws(() => parseLamports("-1"), /正整数/);
  assert.throws(() => parseLamports("18446744073709551616"), /uint64/);
});

test("地址校验拒绝非法 Base58 字符", async () => {
  const { validatePublicKey } = await import("../src/utils/validation.ts");

  assert.equal(validatePublicKey("O0Il").valid, false);
});

test("RPC 请求保留 uint64 lamports 精度", async () => {
  const { stringifyJsonRpcRequest } = await import("../src/api/jsonRpcClient.ts");
  const request = stringifyJsonRpcRequest(1, "transfer", ["alice", "dest", 18446744073709551615n]);

  assert.match(request, /18446744073709551615/);
  assert.doesNotMatch(request, /"18446744073709551615"/);
});

test("节点拓扑会区分已解析地址和已连接验证者", async () => {
  const { buildValidatorTopologyRows, summarizeValidatorTopology } = await import("../src/utils/nodeTopology.ts");
  const validators = [
    {
      validator_id: "validator-a",
      account_address: "AccountA",
      consensus_public_key: "ConsensusA",
      p2p_peer_id: "PeerA",
      stake_lamports: 12,
      status: "active",
      commission_bps: 0
    },
    {
      validator_id: "validator-b",
      account_address: "AccountB",
      consensus_public_key: "ConsensusB",
      p2p_peer_id: "PeerB",
      stake_lamports: 8,
      status: "active",
      commission_bps: 0
    }
  ];
  const peerNetwork = {
    local_peer_id: "LocalPeer",
    peers: [
      {
        peer_id: "PeerA",
        status: "connected",
        role: "validator",
        validator: true,
        connected: true,
        best_address: "/ip4/192.168.1.10/tcp/5101/p2p/PeerA",
        advertised_addresses: [],
        verified_addresses: [],
        preferred_protocols: ["tcp"],
        latest_slot: 0,
        block_height: 0,
        failure_count: 0,
        last_error: "",
        last_seen_unix_milli: 0,
        last_connected_unix_milli: 1,
        last_disconnected_unix_milli: 0
      },
      {
        peer_id: "PeerB",
        status: "disconnected",
        role: "validator",
        validator: true,
        connected: false,
        best_address: "",
        advertised_addresses: ["/ip4/192.168.1.11/tcp/5101/p2p/PeerB"],
        verified_addresses: [],
        preferred_protocols: ["tcp"],
        latest_slot: 0,
        block_height: 0,
        failure_count: 2,
        last_error: "dial timeout",
        last_seen_unix_milli: 0,
        last_connected_unix_milli: 0,
        last_disconnected_unix_milli: 1
      }
    ]
  };

  const rows = buildValidatorTopologyRows(validators, peerNetwork);
  const summary = summarizeValidatorTopology(rows);

  assert.equal(rows[0].peerId, "PeerA");
  assert.equal(rows[0].connected, true);
  assert.equal(rows[1].discovered, true);
  assert.equal(rows[1].connected, false);
  assert.equal(rows[1].lastError, "dial timeout");
  assert.deepEqual(summary, {
    totalCount: 2,
    discoveredCount: 2,
    connectedCount: 1
  });
});

test("方法未实现错误会被识别成可降级节点能力", async () => {
  const { isMethodUnavailableError } = await import("../src/api/jsonRpcClient.ts");

  assert.equal(isMethodUnavailableError(new Error("RPC getPeerNetwork 错误 -32601: Method not found")), true);
  assert.equal(isMethodUnavailableError(new Error("network timeout")), false);
});
