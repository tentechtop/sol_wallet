import { logError, logInfo } from "../utils/logger";

type JsonRpcError = {
  readonly code: number;
  readonly message: string;
  readonly data?: unknown;
};

type JsonRpcResponse<T> = {
  readonly jsonrpc: "2.0";
  readonly id: number;
  readonly result?: T;
  readonly error?: JsonRpcError;
};

type JsonRpcParam = string | number | boolean | bigint | null;

export type HealthResult = {
  readonly ok: boolean;
  readonly head_height: number;
  readonly head_slot: number;
  readonly finalized_height: number;
  readonly mempool_size: number;
};

export type LatestBlockhashResult = {
  readonly blockhash: string;
  readonly slot: number;
  readonly height: number;
  readonly last_valid_slot: number;
};

export type AccountTypeResult = {
  readonly address: string;
  readonly exists: boolean;
  readonly owner?: string;
  readonly type: "transparent" | "privacy_state" | "stake" | "program" | "unknown";
};

export type ValidatorInfo = {
  readonly validator_id: string;
  readonly account_address: string;
  readonly staker_address?: string;
  readonly consensus_public_key: string;
  readonly p2p_peer_id: string;
  readonly stake_lamports: number;
  readonly self_stake_lamports?: number;
  readonly self_pending_stake_lamports?: number;
  readonly self_unlocking_stake_lamports?: number;
  readonly self_reward_lamports?: number;
  readonly commission_reward_lamports?: number;
  readonly delegated_lamports?: number;
  readonly delegator_count?: number;
  readonly status: string;
  readonly commission_bps: number;
  readonly vote_credits?: number;
  readonly reward_lamports?: number;
  readonly last_rewarded_slot?: number;
  readonly last_reward_epoch?: number;
  readonly delegations?: readonly DelegationInfo[];
};

export type DelegationInfo = {
  readonly delegator_address: string;
  readonly active_stake_lamports: number;
  readonly pending_stake_lamports: number;
  readonly unlocking_stake_lamports: number;
  readonly reward_lamports: number;
  readonly activation_epoch: number;
  readonly deactivation_epoch: number;
  readonly unlock_epoch: number;
};

export type ValidatorSetResult = {
  readonly validators: readonly ValidatorInfo[];
};

export type LocalValidatorIdentityResult = {
  readonly node_name: string;
  readonly staker_address: string;
  readonly validator_address: string;
  readonly consensus_public_key: string;
  readonly bls_public_key: string;
  readonly p2p_peer_id: string;
  readonly recommended_stake_lamports: number;
  readonly registered: boolean;
  readonly status: string;
  readonly active_stake_lamports: number;
  readonly pending_stake_lamports: number;
  readonly unlocking_stake_lamports: number;
  readonly effective_stake_lamports: number;
  readonly activation_epoch: number;
  readonly deactivation_epoch: number;
  readonly current_epoch: number;
  readonly commission_bps: number;
  readonly vote_credits: number;
  readonly reward_lamports: number;
  readonly self_reward_lamports?: number;
  readonly commission_reward_lamports?: number;
  readonly last_rewarded_slot: number;
  readonly last_reward_epoch: number;
};

export type NodeStatusValidator = {
  readonly validator_id: string;
  readonly account_address: string;
  readonly p2p_peer_id: string;
  readonly status: string;
  readonly effective_stake_lamports: number;
  readonly active_stake_lamports: number;
};

export type NodeStatusResult = {
  readonly node_name: string;
  readonly peer_id: string;
  readonly node_mode?: "posnode" | "rpcnode" | string;
  readonly node_role?: "validator" | "public_rpc" | "bootnode" | "full" | string;
  readonly node_roles?: readonly string[];
  readonly node_capabilities?: number;
  readonly node_capability_names?: readonly string[];
  readonly validator_enabled?: boolean;
  readonly consensus_enabled?: boolean;
  readonly rpc_forwarding?: boolean;
  readonly upstream_node_status?: unknown;
  readonly head_height: number;
  readonly head_slot: number;
  readonly finalized_height: number;
  readonly mempool_size: number;
  readonly validator_count: number;
  readonly known_peer_count: number;
  readonly p2p_secure_session: boolean;
  readonly transaction_fast_path: {
    readonly fast_path_available: boolean;
    readonly validator_peer_ids?: readonly string[];
    readonly preferred_peer_ids?: readonly string[];
  };
  readonly consensus: {
    readonly available: boolean;
    readonly validator_count: number;
    readonly validators?: readonly NodeStatusValidator[];
  };
};

export type PeerNetworkConnection = {
  readonly protocol: string;
  readonly remote_address: string;
  readonly observed_remote_address: string;
  readonly encrypted: boolean;
  readonly connected_at_unix_milli: number;
  readonly last_read_unix_milli: number;
  readonly last_write_unix_milli: number;
  readonly last_heartbeat_unix_milli: number;
  readonly failure_count: number;
};

export type PeerNetworkPeer = {
  readonly peer_id: string;
  readonly status: string;
  readonly role: string;
  readonly roles?: readonly string[];
  readonly capabilities?: number;
  readonly capability_names?: readonly string[];
  readonly validator: boolean;
  readonly connected: boolean;
  readonly best_address?: string;
  readonly advertised_addresses?: readonly string[];
  readonly verified_addresses?: readonly string[];
  readonly preferred_protocols?: readonly string[];
  readonly latest_slot: number;
  readonly block_height: number;
  readonly failure_count: number;
  readonly last_error?: string;
  readonly last_seen_unix_milli: number;
  readonly last_connected_unix_milli: number;
  readonly last_disconnected_unix_milli: number;
  readonly connection?: PeerNetworkConnection;
};

export type PeerNetworkResult = {
  readonly local_peer_id: string;
  readonly peers: readonly PeerNetworkPeer[];
};

export type TransactionDetailResult = {
  readonly signature: string;
  readonly found: boolean;
  readonly location: "mempool" | "block" | "unknown";
  readonly status: "pending" | "confirmed" | "finalized" | "not_found";
  readonly sender?: string;
  readonly recent_blockhash?: string;
  readonly fee_lamports: number;
  readonly base_fee_lamports: number;
  readonly prioritization_fee_lamports: number;
  readonly burned_fee_lamports: number;
  readonly leader_fee_lamports: number;
  readonly leader_address?: string;
  readonly submit_time_unix_milli: number;
  readonly account_addresses?: readonly string[];
  readonly writable_addresses?: readonly string[];
  readonly instruction_count: number;
  readonly block_height: number;
  readonly slot: number;
  readonly blockhash?: string;
  readonly finalized: boolean;
};

export type AccountTransactionRecordResult = {
  readonly signature: string;
  readonly direction: "incoming" | "outgoing";
  readonly kind: "transfer" | "privacy_deposit" | "privacy_withdraw" | "validator_register" | "stake_deposit" | "stake_withdraw" | "slash";
  readonly counterparty?: string;
  readonly amount_lamports: string;
  readonly block_height: number;
  readonly slot: number;
  readonly blockhash: string;
  readonly submit_time_unix_milli: number;
  readonly finalized: boolean;
  readonly status: "confirmed" | "finalized";
  readonly location: "block";
};

export type AccountTransactionHistoryResult = {
  readonly address: string;
  readonly scope: string;
  readonly records: readonly AccountTransactionRecordResult[];
  readonly next_cursor?: string;
  readonly has_more: boolean;
};

export type ContractProgramResult = {
  readonly address: string;
  readonly owner: string;
  readonly executable: boolean;
  readonly lamports: string;
  readonly data_length: number;
  readonly code_hash: string;
  readonly rent_epoch: number;
};

export type ContractProgramListResult = {
  readonly scope: string;
  readonly programs: readonly ContractProgramResult[];
};

export type TransferResult = {
  readonly signature: string;
};

export type PrivacyAuditRecord = {
  readonly auditor: string;
  readonly scope: number;
  readonly expires_at_slot: number;
  readonly ciphertext: string;
};

export type PrivacyNote = {
  readonly commitment: string;
  readonly spend_authority: string;
  readonly amount: number | string;
  readonly spent: boolean;
  readonly spent_slot: number;
  readonly spend_nullifier?: string;
  readonly audit_records: readonly PrivacyAuditRecord[];
};

export type PrivacyStateResult = {
  readonly address: string;
  readonly version: number;
  readonly notes: readonly PrivacyNote[];
  readonly spent_nullifiers: readonly string[];
};

export type PrivacyBalanceResult = {
  readonly state_address: string;
  readonly spend_authority: string;
  readonly available_lamports: string;
  readonly escrow_lamports: string;
  readonly spendable_note_count: number;
  readonly spent_note_count: number;
  readonly owned_note_count: number;
  readonly state_note_count: number;
};

export type PrivacyAuditPayloadResult = {
  readonly note_commitment: string;
  readonly version: number;
  readonly transaction_type: "deposit" | "withdraw" | "transfer" | string;
  readonly commitment: string;
  readonly nullifier?: string;
  readonly output_commitment?: string;
  readonly amount_lamports: string;
  readonly slot: number;
  readonly scope: number;
  readonly expires_at_slot: number;
};

export type PrivacyAuditResult = {
  readonly state_address: string;
  readonly auditor: string;
  readonly scope: number;
  readonly records: readonly PrivacyAuditPayloadResult[];
};

export type PrivacyTransactionResult = {
  readonly signature: string;
  readonly privacy_state: string;
  readonly commitment?: string;
  readonly nullifier?: string;
  readonly output_commitment?: string;
  readonly change_commitment?: string;
  readonly change_lamports?: string;
};

export class JsonRpcClient {
  private requestId = 1;

  constructor(private readonly endpoint: string, private readonly timeoutMillis = 8000) {}

  async getHealth(): Promise<HealthResult> {
    return this.call<HealthResult>("getHealth", []);
  }

  async getBalance(address: string): Promise<bigint> {
    const responseText = await this.callRaw("getBalance", [address]);
    return extractBalanceValue(responseText);
  }

  async getAccountType(address: string): Promise<AccountTypeResult> {
    return this.call<AccountTypeResult>("getAccountType", [address]);
  }

  async getLatestBlockhash(): Promise<LatestBlockhashResult> {
    return this.call<LatestBlockhashResult>("getLatestBlockhash", []);
  }

  async sendTransaction(encodedTransaction: string): Promise<TransferResult> {
    const signature = await this.call<string>("sendTransaction", [encodedTransaction]);
    return { signature };
  }

  async getValidatorSet(): Promise<ValidatorSetResult> {
    return this.call<ValidatorSetResult>("getValidatorSet", []);
  }

  async getNodeStatus(): Promise<NodeStatusResult> {
    return this.call<NodeStatusResult>("getNodeStatus", []);
  }

  async getLocalValidatorIdentity(): Promise<LocalValidatorIdentityResult> {
    return this.call<LocalValidatorIdentityResult>("getLocalValidatorIdentity", []);
  }

  async getPeerNetwork(): Promise<PeerNetworkResult> {
    return this.call<PeerNetworkResult>("getPeerNetwork", []);
  }

  async getTransaction(signature: string): Promise<TransactionDetailResult> {
    return this.call<TransactionDetailResult>("getTransaction", [signature]);
  }

  async getAddressTransactions(address: string, limit = 20, cursor = ""): Promise<AccountTransactionHistoryResult> {
    return this.call<AccountTransactionHistoryResult>("getAddressTransactions", [address, limit, cursor]);
  }

  async getContractPrograms(limit = 50): Promise<ContractProgramListResult> {
    return this.call<ContractProgramListResult>("getContractPrograms", [limit]);
  }

  async transfer(sourceSeed: string, destination: string, lamports: bigint): Promise<TransferResult> {
    return this.call<TransferResult>("transfer", [sourceSeed, destination, lamports]);
  }

  async treasuryTransfer(destination: string, lamports: bigint): Promise<TransferResult> {
    return this.call<TransferResult>("treasuryTransfer", [destination, lamports]);
  }

  async getPrivacyState(stateAddress: string): Promise<PrivacyStateResult> {
    return this.call<PrivacyStateResult>("getPrivacyState", [stateAddress]);
  }

  async getPrivacyBalance(stateAddress: string, spendAuthority: string): Promise<PrivacyBalanceResult> {
    return this.call<PrivacyBalanceResult>("getPrivacyBalance", [stateAddress, spendAuthority]);
  }

  async privacyDeposit(
    sourceSeed: string,
    stateSeed: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyDeposit", [
      sourceSeed,
      stateSeed,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyDepositToState(
    sourceSeed: string,
    stateAddress: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyDepositToState", [
      sourceSeed,
      stateAddress,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyDepositToReceiver(
    sourceSeed: string,
    stateAddress: string,
    spendAuthority: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyDepositToReceiver", [
      sourceSeed,
      stateAddress,
      spendAuthority,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyWithdraw(
    authoritySeed: string,
    stateAddress: string,
    destination: string,
    commitment: string,
    nullifier: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyWithdraw", [
      authoritySeed,
      stateAddress,
      commitment,
      nullifier,
      destination,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyTransfer(
    authoritySeed: string,
    stateAddress: string,
    commitment: string,
    nullifier: string,
    recipient: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyTransfer", [
      authoritySeed,
      stateAddress,
      commitment,
      nullifier,
      recipient,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyTransferToReceiver(
    authoritySeed: string,
    sourceStateAddress: string,
    commitment: string,
    nullifier: string,
    destinationStateAddress: string,
    destinationSpendAuthority: string,
    lamports: bigint,
    auditor: string,
    auditSecret: string,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyTransferToReceiver", [
      authoritySeed,
      sourceStateAddress,
      commitment,
      nullifier,
      destinationStateAddress,
      destinationSpendAuthority,
      lamports,
      auditor,
      auditSecret,
      expiresAtSlot
    ]);
  }

  async privacyAuthorizeAudit(
    authoritySeed: string,
    stateAddress: string,
    commitment: string,
    auditor: string,
    auditSecret: string,
    scope: number,
    expiresAtSlot: number
  ): Promise<PrivacyTransactionResult> {
    return this.call<PrivacyTransactionResult>("privacyAuthorizeAudit", [
      authoritySeed,
      stateAddress,
      commitment,
      auditor,
      auditSecret,
      scope,
      expiresAtSlot
    ]);
  }

  private async call<T>(method: string, params: readonly JsonRpcParam[]): Promise<T> {
    const responseText = await this.callRaw(method, params);
    return this.decodeResponse<T>(responseText, method);
  }

  private async callRaw(method: string, params: readonly JsonRpcParam[]): Promise<string> {
    const id = this.requestId;
    this.requestId += 1;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMillis);
    const startedAt = Date.now();

    try {
      const response = await fetch(this.endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: stringifyJsonRpcRequest(id, method, params),
        signal: controller.signal
      });
      const body = await this.readResponseText(response, id, method);
      logInfo("rpc request completed", { method, duration_ms: Date.now() - startedAt });
      return body;
    } catch (error) {
      logError("rpc request failed", error, { method, endpoint: this.endpoint });
      throw this.wrapError(method, error);
    } finally {
      clearTimeout(timeout);
    }
  }

  private async readResponseText(response: Response, id: number, method: string): Promise<string> {
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const responseText = await response.text();
    const decoded = JSON.parse(responseText) as JsonRpcResponse<unknown>;
    if (decoded.id !== id) {
      throw new Error(`RPC ${method} 返回 id 不匹配`);
    }
    if (decoded.error) {
      throw new Error(formatRpcError(method, decoded.error));
    }
    return responseText;
  }

  private decodeResponse<T>(responseText: string, method: string): T {
    const decoded = JSON.parse(responseText) as JsonRpcResponse<T>;
    if (decoded.result === undefined) {
      throw new Error(`RPC ${method} 缺少 result`);
    }
    return decoded.result;
  }

  private wrapError(method: string, error: unknown): Error {
    if (error instanceof Error) {
      return new Error(`调用 ${method} 失败: ${error.message}`);
    }
    return new Error(`调用 ${method} 失败: ${String(error)}`);
  }
}

export function stringifyJsonRpcRequest(id: number, method: string, params: readonly JsonRpcParam[]): string {
  const encodedParams = params.map((param) => encodeJsonRpcParam(param)).join(",");
  return `{"jsonrpc":"2.0","id":${id},"method":${JSON.stringify(method)},"params":[${encodedParams}]}`;
}

export function isMethodUnavailableError(error: unknown): boolean {
  const errorMessage = error instanceof Error ? error.message : String(error);
  return errorMessage.includes("-32601")
    || /method not found/i.test(errorMessage)
    || /method unavailable/i.test(errorMessage);
}

function encodeJsonRpcParam(param: JsonRpcParam): string {
  if (typeof param === "bigint") {
    return param.toString();
  }
  return JSON.stringify(param);
}

function extractBalanceValue(responseText: string): bigint {
  const matched = /"result"\s*:\s*\{\s*"value"\s*:\s*([0-9]+)/.exec(responseText);
  if (!matched?.[1]) {
    throw new Error("RPC getBalance 缺少 result.value");
  }
  return BigInt(matched[1]);
}

function formatRpcError(method: string, error: JsonRpcError): string {
  const detail = typeof error.data === "string" && error.data.trim().length > 0 ? `: ${error.data}` : "";
  return `RPC ${method} 错误 ${error.code}: ${error.message}${detail}`;
}
