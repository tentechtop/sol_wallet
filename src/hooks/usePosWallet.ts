import bs58 from "bs58";
import { sha256 } from "@noble/hashes/sha256";
import { utf8ToBytes } from "@noble/hashes/utils";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  JsonRpcClient,
  type AccountTransactionRecordResult,
  type AccountTypeResult,
  type ContractProgramResult,
  type HealthResult,
  isMethodUnavailableError,
  type LocalValidatorIdentityResult,
  type NodeStatusResult,
  type PrivacyAuditResult,
  type PeerNetworkResult,
  type PrivacyBalanceResult,
  type PrivacyStateResult,
  type TransactionDetailResult,
  type ValidatorSetResult
} from "../api/jsonRpcClient";
import type { LoadedDeployRequest } from "../domain/deployRequest";
import { postDeployRequestResult } from "../domain/deployRequest";
import {
  buildSignedDeployContractTransaction,
  type SignedDeployContractTransaction
} from "../domain/deployTransaction";
import { deriveWalletAccount, type WalletAccount } from "../domain/wallet";
import { parseProtocolAddress, stripProtocolPrefix, toPrivacyAddress, toTransparentAddress } from "../utils/addressProtocol";
import { auditPrivacyStateLocally } from "../utils/privacyAudit";
import { logError } from "../utils/logger";
import {
  selectSpendablePrivacyNoteForAmount,
  sumSpendablePrivacyNoteLamports,
  validatePrivateNoteSpendCapacity
} from "../utils/privacyNote";
import {
  buildSignedDelegateTransaction,
  buildSignedRegisterValidatorTransaction,
  buildSignedStakeTransaction
} from "../domain/validatorTransaction";
import { parseLamports, validatePublicKey, validateRpcUrl, validateSeed } from "../utils/validation";

export type WalletSuccessNotice = {
  readonly title: string;
  readonly message: string;
};

export type WalletState = {
  readonly account: WalletAccount;
  readonly balance: bigint | null;
  readonly health: HealthResult | null;
  readonly nodeStatus: NodeStatusResult | null;
  readonly peerNetwork: PeerNetworkResult | null;
  readonly localValidatorIdentity: LocalValidatorIdentityResult | null;
  readonly privacyState: PrivacyStateResult | null;
  readonly privacyBalance: PrivacyBalanceResult | null;
  readonly validatorSet: ValidatorSetResult;
  readonly contractPrograms: readonly ContractProgramResult[];
  readonly transactions: readonly AccountTransactionRecordResult[];
  readonly transactionHistoryScope: string;
  readonly transactionsHasMore: boolean;
  readonly isBusy: boolean;
  readonly busyScope: BusyScope | "";
  readonly errorMessage: string;
  readonly successNotice: WalletSuccessNotice | null;
  readonly nodeDiagnosticsMessage: string;
  readonly routeInspectionMessage: string;
  readonly canRequestAirdrop: boolean;
};

export type WalletActions = {
  readonly refreshWallet: (silent?: boolean) => Promise<void>;
  readonly refreshNodeDiagnostics: (silent?: boolean) => Promise<void>;
  readonly refreshPrivacyState: (stateAddress: string, silent?: boolean) => Promise<void>;
  readonly loadMoreTransactions: () => Promise<void>;
  readonly inspectTransaction: (signature: string) => Promise<TransactionDetailResult>;
  readonly requestTestAirdrop: () => Promise<void>;
  readonly submitTransfer: (destination: string, lamports: string) => Promise<void>;
  readonly registerLocalValidator: (stakeLamports: string) => Promise<void>;
  readonly stakeValidator: (validatorAddress: string, lamports: string) => Promise<void>;
  readonly inspectAutoTransferRoute: (params: AutoTransferParams) => Promise<void>;
  readonly submitAutoPrivacyAwareTransfer: (params: AutoTransferParams) => Promise<void>;
  readonly submitPrivacyAudit: (
    stateAddress: string,
    commitment: string,
    auditor: string,
    auditSecret: string,
    scope: string,
    expiresAtSlot: string
  ) => Promise<void>;
  readonly auditPrivacyState: (
    stateAddress: string,
    auditSecret: string,
    scope: string,
    commitment: string
  ) => Promise<PrivacyAuditResult>;
  readonly submitDeployRequest: (request: LoadedDeployRequest) => Promise<SignedDeployContractTransaction & { readonly signature: string }>;
  readonly clearError: () => void;
  readonly clearSuccessNotice: () => void;
};

export type AutoTransferParams = {
  readonly privacyStateSeed: string;
  readonly privacyStateAddress: string;
  readonly sourceCommitment: string;
  readonly destinationAddress: string;
  readonly lamports: string;
  readonly nullifier: string;
  readonly auditor: string;
  readonly auditSecret: string;
  readonly expiresAtSlot: string;
};

type TransferRoute =
  | "transparent_to_transparent"
  | "transparent_to_private"
  | "private_to_transparent"
  | "private_to_private";

type BusyScope =
  | "wallet"
  | "node"
  | "privacy_refresh"
  | "history"
  | "airdrop"
  | "transfer"
  | "validator"
  | "route_inspect"
  | "privacy_transfer"
  | "deploy"
  | "audit"
  | "audit_query";

type ResolvedRouteSubmission = {
  readonly signature: string;
  readonly destination: string;
  readonly privacyStateAddress: string;
  readonly refreshStateAddresses: readonly string[];
  readonly changeCommitment: string;
  readonly changeLamports: string;
};

const TEST_AIRDROP_TARGET_LAMPORTS = 10_000_000n;
const MINIMUM_VALIDATOR_STAKE_LAMPORTS = 10_000_000n;
const ADDRESS_HISTORY_PAGE_SIZE = 20;
const CONTRACT_PROGRAM_PAGE_SIZE = 50;
const TRANSACTION_CONFIRMATION_ATTEMPTS = 120;
const TRANSACTION_CONFIRMATION_INTERVAL_MILLIS = 250;

export function usePosWallet(rpcUrl: string, seed: string): WalletState & WalletActions {
  const [balance, setBalance] = useState<bigint | null>(null);
  const [health, setHealth] = useState<HealthResult | null>(null);
  const [nodeStatus, setNodeStatus] = useState<NodeStatusResult | null>(null);
  const [peerNetwork, setPeerNetwork] = useState<PeerNetworkResult | null>(null);
  const [localValidatorIdentity, setLocalValidatorIdentity] = useState<LocalValidatorIdentityResult | null>(null);
  const [privacyState, setPrivacyState] = useState<PrivacyStateResult | null>(null);
  const [privacyBalance, setPrivacyBalance] = useState<PrivacyBalanceResult | null>(null);
  const [validatorSet, setValidatorSet] = useState<ValidatorSetResult>({ validators: [] });
  const [contractPrograms, setContractPrograms] = useState<readonly ContractProgramResult[]>([]);
  const [transactions, setTransactions] = useState<readonly AccountTransactionRecordResult[]>([]);
  const [transactionHistoryScope, setTransactionHistoryScope] = useState("");
  const [transactionCursor, setTransactionCursor] = useState("");
  const [transactionsHasMore, setTransactionsHasMore] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [busyScope, setBusyScope] = useState<BusyScope | "">("");
  const [errorMessage, setErrorMessage] = useState("");
  const [successNotice, setSuccessNotice] = useState<WalletSuccessNotice | null>(null);
  const [nodeDiagnosticsMessage, setNodeDiagnosticsMessage] = useState("");
  const [routeInspectionMessage, setRouteInspectionMessage] = useState("");

  const account = useMemo(() => buildAccount(seed), [seed]);
  const client = useMemo(() => new JsonRpcClient(rpcUrl.trim()), [rpcUrl]);
  const canRequestAirdrop = useMemo(() => isLocalRpcUrl(rpcUrl), [rpcUrl]);
  const transparentAddress = useMemo(() => {
    if (!account.address) {
      return "";
    }
    try {
      return toTransparentAddress(account.address);
    } catch {
      return "";
    }
  }, [account.address]);

  const executeUserTask = useCallback(async (scope: BusyScope, task: () => Promise<void>): Promise<void> => {
    setBusyScope(scope);
    setIsBusy(true);
    setErrorMessage("");
    setSuccessNotice(null);
    try {
      await task();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusyScope("");
      setIsBusy(false);
    }
  }, []);

  const syncWalletSnapshot = useCallback(async (): Promise<void> => {
    if (!account.address || !transparentAddress) {
      return;
    }
    const [nextHealth, nextBalance, nextValidatorSet, nextContracts, nextHistory] = await Promise.all([
      client.getHealth(),
      client.getBalance(account.address),
      client.getValidatorSet(),
      loadContractProgramsSafely(client),
      client.getAddressTransactions(transparentAddress, ADDRESS_HISTORY_PAGE_SIZE)
    ]);

    setHealth(nextHealth);
    setBalance(nextBalance);
    setValidatorSet(nextValidatorSet);
    setContractPrograms(nextContracts);
    setTransactions(nextHistory.records);
    setTransactionHistoryScope(nextHistory.scope);
    setTransactionCursor(nextHistory.next_cursor || "");
    setTransactionsHasMore(nextHistory.has_more);
  }, [account.address, client, transparentAddress]);

  const syncNodeDiagnosticsSnapshot = useCallback(async (): Promise<void> => {
    const [nextHealth, nextValidatorSet, nextNodeStatus] = await Promise.all([
      client.getHealth(),
      client.getValidatorSet(),
      client.getNodeStatus()
    ]);

    setHealth(nextHealth);
    setValidatorSet(nextValidatorSet);
    setNodeStatus(nextNodeStatus);

    try {
      const nextLocalValidatorIdentity = await client.getLocalValidatorIdentity();
      setLocalValidatorIdentity(nextLocalValidatorIdentity);
    } catch (error) {
      setLocalValidatorIdentity(null);
      if (!isMethodUnavailableError(error)) {
        throw error;
      }
    }

    try {
      const nextPeerNetwork = await client.getPeerNetwork();
      setPeerNetwork(nextPeerNetwork);
      setNodeDiagnosticsMessage("");
    } catch (error) {
      setPeerNetwork(null);
      if (isMethodUnavailableError(error)) {
        setNodeDiagnosticsMessage("当前节点版本未暴露 peer 拓扑接口，无法逐个判断验证者是否已连接。");
        return;
      }
      throw error;
    }
  }, [client]);

  const syncPrivacySnapshot = useCallback(async (stateAddress: string): Promise<void> => {
    if (!account.address || !transparentAddress) {
      return;
    }
    const normalizedStateAddress = normalizePrivacyStateAddress(stateAddress);
    const rawStateAddress = stripProtocolPrefix(normalizedStateAddress);
    const [nextPrivacyState, nextPrivacyBalance] = await Promise.all([
      client.getPrivacyState(rawStateAddress),
      client.getPrivacyBalance(rawStateAddress, transparentAddress)
    ]);

    setPrivacyState(nextPrivacyState);
    setPrivacyBalance(nextPrivacyBalance);
  }, [account.address, client, transparentAddress]);

  const refreshWallet = useCallback(async (silent = false): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account);
    if (validationMessage) {
      if (!silent) {
        setErrorMessage(validationMessage);
      }
      return;
    }

    if (silent) {
      try {
        await syncWalletSnapshot();
      } catch (error) {
        logError("wallet silent refresh failed", error, { rpcUrl, address: account.address });
      }
      return;
    }

    await executeUserTask("wallet", syncWalletSnapshot);
  }, [account, executeUserTask, rpcUrl, seed, syncWalletSnapshot]);

  const refreshNodeDiagnostics = useCallback(async (silent = false): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account);
    if (validationMessage) {
      if (!silent) {
        setErrorMessage(validationMessage);
      }
      return;
    }

    if (silent) {
      try {
        await syncNodeDiagnosticsSnapshot();
      } catch (error) {
        logError("node diagnostics silent refresh failed", error, { rpcUrl });
      }
      return;
    }

    await executeUserTask("node", syncNodeDiagnosticsSnapshot);
  }, [account, executeUserTask, rpcUrl, seed, syncNodeDiagnosticsSnapshot]);

  const refreshPrivacyState = useCallback(async (stateAddress: string, silent = false): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAddressInput(stateAddress, "隐私状态地址");
    if (validationMessage) {
      if (!silent) {
        setErrorMessage(validationMessage);
      }
      return;
    }

    if (silent) {
      try {
        await syncPrivacySnapshot(stateAddress);
      } catch (error) {
        logError("privacy silent refresh failed", error, { rpcUrl, stateAddress });
      }
      return;
    }

    await executeUserTask("privacy_refresh", async () => {
      await syncPrivacySnapshot(stateAddress);
    });
  }, [account, executeUserTask, rpcUrl, seed, syncPrivacySnapshot]);

  const loadMoreTransactions = useCallback(async (): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }
    if (!transparentAddress || !transactionCursor || !transactionsHasMore) {
      return;
    }

    await executeUserTask("history", async () => {
      const nextHistoryPage = await client.getAddressTransactions(
        transparentAddress,
        ADDRESS_HISTORY_PAGE_SIZE,
        transactionCursor
      );
      setTransactions((currentTransactions) => mergeHistoryRecords(currentTransactions, nextHistoryPage.records));
      setTransactionHistoryScope(nextHistoryPage.scope);
      setTransactionCursor(nextHistoryPage.next_cursor || "");
      setTransactionsHasMore(nextHistoryPage.has_more);
    });
  }, [
    account,
    client,
    executeUserTask,
    rpcUrl,
    seed,
    transactionCursor,
    transactionsHasMore,
    transparentAddress
  ]);

  const inspectTransaction = useCallback(async (signature: string): Promise<TransactionDetailResult> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateTransactionSignature(signature);
    if (validationMessage) {
      throw new Error(validationMessage);
    }
    return client.getTransaction(signature.trim());
  }, [account, client, rpcUrl, seed]);

  const requestTestAirdrop = useCallback(async (): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }
    if (!canRequestAirdrop) {
      setErrorMessage("领取测试币仅允许本地 RPC 使用");
      return;
    }

    await executeUserTask("airdrop", async () => {
      const currentBalance = await client.getBalance(account.address);
      if (currentBalance >= TEST_AIRDROP_TARGET_LAMPORTS) {
        throw new Error(`测试币余额已足够：当前 ${currentBalance.toString()} lamports`);
      }

      const airdropLamports = TEST_AIRDROP_TARGET_LAMPORTS - currentBalance;
      const result = await client.treasuryTransfer(account.address, airdropLamports);
      confirmTransactionInBackground(client, result.signature, syncWalletSnapshot, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        "领取已提交",
        `已提交 ${airdropLamports.toString()} lamports，确认后自动刷新余额\n地址: ${shortValue(account.address)}\n签名: ${shortValue(result.signature)}`
      );
    });
  }, [account, canRequestAirdrop, client, executeUserTask, rpcUrl, seed, syncWalletSnapshot]);

  const submitTransfer = useCallback(async (destination: string, lamports: string): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateTransferInputs(destination, lamports);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    await executeUserTask("transfer", async () => {
      const lamportsValue = parseLamports(lamports);
      const rawDestination = stripProtocolPrefix(destination);
      validateSpendableTransfer(account.address, balance, rawDestination, lamportsValue);

      const result = await client.transfer(account.seed, rawDestination, lamportsValue);
      confirmTransactionInBackground(client, result.signature, syncWalletSnapshot, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        "转账已提交",
        `已提交 ${lamportsValue.toString()} lamports，确认后自动刷新余额\n收款地址: ${shortValue(destination)}\n签名: ${shortValue(result.signature)}`
      );
    });
  }, [account, balance, client, executeUserTask, rpcUrl, seed, syncWalletSnapshot]);

  const registerLocalValidator = useCallback(async (stakeLamports: string): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateStakeLamportsText(stakeLamports);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    await executeUserTask("validator", async () => {
      const latestIdentity = await client.getLocalValidatorIdentity();
      const lamportsValue = parseLamports(stakeLamports);
      validateSpendableBalance(balance, lamportsValue);
      const latestBlockhash = await client.getLatestBlockhash();
      const encodedTransaction = buildSignedRegisterValidatorTransaction({
        stakerSeed: account.seed,
        validatorAddress: latestIdentity.validator_address,
        consensusPublicKey: latestIdentity.consensus_public_key,
        blsPublicKey: latestIdentity.bls_public_key,
        peerId: latestIdentity.p2p_peer_id,
        recentBlockhash: latestBlockhash.blockhash,
        lamports: lamportsValue
      });
      const result = await client.sendTransaction(encodedTransaction);
      setLocalValidatorIdentity(latestIdentity);
      confirmTransactionInBackground(client, result.signature, async () => {
        await syncNodeDiagnosticsSnapshot();
        await syncWalletSnapshot();
      }, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        "验证者注册已提交",
        `质押: ${lamportsValue.toString()} lamports\n节点: ${shortValue(latestIdentity.validator_address)}\n签名: ${shortValue(result.signature)}`
      );
    });
  }, [account, balance, client, executeUserTask, rpcUrl, seed, syncNodeDiagnosticsSnapshot, syncWalletSnapshot]);

  const stakeValidator = useCallback(async (validatorAddress: string, lamports: string): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAddressInput(validatorAddress, "验证者地址")
      || validateStakeLamportsText(lamports);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    const rawValidatorAddress = stripProtocolPrefix(validatorAddress);
    await executeUserTask("validator", async () => {
      const lamportsValue = parseLamports(lamports);
      validateSpendableBalance(balance, lamportsValue);
      validateStakeTarget(rawValidatorAddress, validatorSet, peerNetwork);
      const latestBlockhash = await client.getLatestBlockhash();
      const encodedTransaction = buildSignedDelegateTransaction({
        stakerSeed: account.seed,
        validatorAddress: rawValidatorAddress,
        recentBlockhash: latestBlockhash.blockhash,
        lamports: lamportsValue
      });
      const result = await client.sendTransaction(encodedTransaction);
      confirmTransactionInBackground(client, result.signature, async () => {
        await syncNodeDiagnosticsSnapshot();
        await syncWalletSnapshot();
      }, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        "委托质押已提交",
        `质押: ${lamportsValue.toString()} lamports\n验证者: ${shortValue(rawValidatorAddress)}\n签名: ${shortValue(result.signature)}`
      );
    });
  }, [account, balance, client, executeUserTask, peerNetwork, rpcUrl, seed, syncNodeDiagnosticsSnapshot, syncWalletSnapshot, validatorSet]);

  const inspectAutoTransferRoute = useCallback(async (params: AutoTransferParams): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAutoTransferInputs(params);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    await executeUserTask("route_inspect", async () => {
      const lamportsValue = parseLamports(params.lamports);
      const effectiveParams = resolveAutoPrivacySourceParams(params, privacyState, account.address, lamportsValue);
      const destinationType = await client.getAccountType(accountTypeLookupAddress(effectiveParams.destinationAddress));
      const route = resolveTransferRoute(effectiveParams, destinationType);
      setRouteInspectionMessage(formatRouteMessage(route, destinationType));
    });
  }, [account, client, executeUserTask, privacyState, rpcUrl, seed]);

  const submitAutoPrivacyAwareTransfer = useCallback(async (params: AutoTransferParams): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAutoTransferInputs(params);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    await executeUserTask("privacy_transfer", async () => {
      const lamportsValue = parseLamports(params.lamports);
      const effectiveParams = resolveAutoPrivacySourceParams(params, privacyState, account.address, lamportsValue);
      const destinationType = await client.getAccountType(accountTypeLookupAddress(effectiveParams.destinationAddress));
      const route = resolveTransferRoute(effectiveParams, destinationType);
      const result = await submitResolvedRoute(
        client,
        account,
        balance,
        route,
        effectiveParams,
        privacyState,
        destinationType
      );

      setRouteInspectionMessage(formatRouteMessage(route, destinationType));
      confirmTransactionInBackground(client, result.signature, async () => {
        for (const stateAddress of result.refreshStateAddresses) {
          await syncPrivacySnapshot(stateAddress);
        }
        await syncWalletSnapshot();
      }, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        routeToSubmittedTitle(route),
        formatSubmittedTransferMessage(lamportsValue, effectiveParams.destinationAddress, result)
      );
    });
  }, [account, balance, client, executeUserTask, privacyState, rpcUrl, seed, syncPrivacySnapshot, syncWalletSnapshot]);

  const submitPrivacyAudit = useCallback(async (
    stateAddress: string,
    commitment: string,
    auditor: string,
    auditSecret: string,
    scope: string,
    expiresAtSlot: string
  ): Promise<void> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAddressInput(stateAddress, "隐私状态地址")
      || validateHashText(commitment, "commitment")
      || validateAddressInput(auditor, "审计方地址")
      || validateSeedText(auditSecret, "审计密钥")
      || validateScope(scope);
    if (validationMessage) {
      setErrorMessage(validationMessage);
      return;
    }

    await executeUserTask("audit", async () => {
      const result = await client.privacyAuthorizeAudit(
        account.seed,
        stripProtocolPrefix(stateAddress),
        commitment.trim(),
        stripProtocolPrefix(auditor),
        auditSecret.trim(),
        Number(scope),
        parseOptionalSlot(expiresAtSlot)
      );
      confirmTransactionInBackground(client, result.signature, async () => {
        await syncPrivacySnapshot(result.privacy_state);
      }, setErrorMessage);
      publishSuccess(
        setSuccessNotice,
        "审计授权已提交",
        `状态地址: ${shortValue(stateAddress)}\ncommitment: ${shortValue(commitment)}\n签名: ${shortValue(result.signature)}`
      );
    });
  }, [account, client, executeUserTask, rpcUrl, seed, syncPrivacySnapshot]);

  const auditPrivacyState = useCallback(async (
    stateAddress: string,
    auditSecret: string,
    scope: string,
    commitment: string
  ): Promise<PrivacyAuditResult> => {
    const validationMessage = validateWalletInputs(rpcUrl, seed, account)
      || validateAddressInput(stateAddress, "隐私状态地址")
      || validateSeedText(auditSecret, "审计密钥")
      || validateScope(scope)
      || validateOptionalHashText(commitment, "commitment");
    if (validationMessage) {
      throw new Error(validationMessage);
    }

    const rawStateAddress = stripProtocolPrefix(stateAddress);
    const [nextHealth, nextPrivacyState] = await Promise.all([
      client.getHealth(),
      client.getPrivacyState(rawStateAddress)
    ]);
    return auditPrivacyStateLocally(
      nextPrivacyState,
      account.address,
      auditSecret,
      Number(scope),
      commitment,
      nextHealth.head_slot
    );
  }, [account, client, rpcUrl, seed]);

  const submitDeployRequest = useCallback(async (
    request: LoadedDeployRequest
  ): Promise<SignedDeployContractTransaction & { readonly signature: string }> => {
    const walletValidationMessage = validateWalletInputs(rpcUrl, seed, account);
    if (walletValidationMessage) {
      throw new Error(walletValidationMessage);
    }

    const deployClient = new JsonRpcClient(request.rpcUrl);
    setBusyScope("deploy");
    setIsBusy(true);
    setErrorMessage("");
    setSuccessNotice(null);

    try {
      const latestBlockhash = await deployClient.getLatestBlockhash();
      const signedTransaction = buildSignedDeployContractTransaction({
        payerSeed: account.seed,
        recentBlockhash: latestBlockhash.blockhash,
        bytecodeBase64: request.bytecodeBase64,
        bytecodeHash: request.bytecodeHash,
        depositLamports: request.depositLamports,
        requestId: request.id
      });
      const deployBalance = await deployClient.getBalance(account.address);
      validateSpendableBalance(deployBalance, signedTransaction.programLamports + signedTransaction.estimatedFeeLamports);
      const sendResult = await deployClient.sendTransaction(signedTransaction.encodedTransaction);

      try {
        await postDeployRequestResult(request, {
          status: "submitted",
          signature: sendResult.signature,
          programAddress: signedTransaction.programAddress,
          walletAddress: account.address,
          submittedAtUnixMillis: Date.now()
        });
      } catch (error) {
        logError("deploy request result callback failed", error, { requestId: request.id });
      }

      confirmTransactionInBackground(deployClient, sendResult.signature, async () => {
        if (request.rpcUrl.trim() === rpcUrl.trim()) {
          await syncWalletSnapshot();
        }
      }, setErrorMessage);
      return {
        ...signedTransaction,
        signature: sendResult.signature
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      try {
        await postDeployRequestResult(request, {
          status: "failed",
          walletAddress: account.address,
          error: message,
          submittedAtUnixMillis: Date.now()
        });
      } catch (callbackError) {
        logError("deploy request failure callback failed", callbackError, { requestId: request.id });
      }
      throw new Error(message);
    } finally {
      setBusyScope("");
      setIsBusy(false);
    }
  }, [account, rpcUrl, seed, syncWalletSnapshot]);

  const clearError = useCallback((): void => {
    setErrorMessage("");
  }, []);

  const clearSuccessNotice = useCallback((): void => {
    setSuccessNotice(null);
  }, []);

  useEffect(() => {
    setBalance(null);
    setHealth(null);
    setNodeStatus(null);
    setPeerNetwork(null);
    setLocalValidatorIdentity(null);
    setPrivacyState(null);
    setPrivacyBalance(null);
    setValidatorSet({ validators: [] });
    setContractPrograms([]);
    setTransactions([]);
    setTransactionHistoryScope("");
    setTransactionCursor("");
    setTransactionsHasMore(false);
    setNodeDiagnosticsMessage("");
    setRouteInspectionMessage("");
    setErrorMessage("");
    setSuccessNotice(null);
  }, [account.address, rpcUrl]);

  return {
    account,
    balance,
    health,
    nodeStatus,
    peerNetwork,
    localValidatorIdentity,
    privacyState,
    privacyBalance,
    validatorSet,
    contractPrograms,
    transactions,
    transactionHistoryScope,
    transactionsHasMore,
    isBusy,
    busyScope,
    errorMessage,
    successNotice,
    nodeDiagnosticsMessage,
    routeInspectionMessage,
    canRequestAirdrop,
    refreshWallet,
    refreshNodeDiagnostics,
    refreshPrivacyState,
    loadMoreTransactions,
    inspectTransaction,
    requestTestAirdrop,
    submitTransfer,
    registerLocalValidator,
    stakeValidator,
    inspectAutoTransferRoute,
    submitAutoPrivacyAwareTransfer,
    submitPrivacyAudit,
    auditPrivacyState,
    submitDeployRequest,
    clearError,
    clearSuccessNotice
  };
}

function isLocalRpcUrl(value: string): boolean {
  try {
    const rpcUrl = new URL(value.trim());
    return rpcUrl.hostname === "127.0.0.1" || rpcUrl.hostname === "localhost" || rpcUrl.hostname === "::1";
  } catch {
    return false;
  }
}

async function loadContractProgramsSafely(client: JsonRpcClient): Promise<readonly ContractProgramResult[]> {
  try {
    const result = await client.getContractPrograms(CONTRACT_PROGRAM_PAGE_SIZE);
    return result.programs;
  } catch (error) {
    if (isMethodUnavailableError(error)) {
      return [];
    }
    throw error;
  }
}

function publishSuccess(
  setSuccessNotice: (value: WalletSuccessNotice | null) => void,
  title: string,
  message: string
): void {
  setSuccessNotice({ title, message });
}

function mergeHistoryRecords(
  currentTransactions: readonly AccountTransactionRecordResult[],
  nextTransactions: readonly AccountTransactionRecordResult[]
): readonly AccountTransactionRecordResult[] {
  const mergedTransactions = [...currentTransactions];
  const seenKeys = new Set(currentTransactions.map((transaction) => historyRecordKey(transaction)));

  for (const transaction of nextTransactions) {
    const recordKey = historyRecordKey(transaction);
    if (seenKeys.has(recordKey)) {
      continue;
    }
    mergedTransactions.push(transaction);
    seenKeys.add(recordKey);
  }

  return mergedTransactions;
}

function historyRecordKey(transaction: AccountTransactionRecordResult): string {
  return [
    transaction.signature,
    transaction.direction,
    transaction.kind,
    transaction.counterparty || "",
    transaction.amount_lamports,
    String(transaction.slot),
    String(transaction.block_height)
  ].join("|");
}

function resolveTransferRoute(params: AutoTransferParams, destinationType: AccountTypeResult): TransferRoute {
  const sourceIsPrivate = params.sourceCommitment.trim().length > 0;
  const parsedDestination = parseProtocolAddress(params.destinationAddress);

  if (!sourceIsPrivate && parsedDestination.protocol === "transparent") {
    return "transparent_to_transparent";
  }
  if (!sourceIsPrivate && parsedDestination.protocol === "raw") {
    return "transparent_to_transparent";
  }
  if (!sourceIsPrivate && parsedDestination.protocol === "privacy_receive") {
    return "transparent_to_private";
  }
  if (!sourceIsPrivate && parsedDestination.protocol === "privacy_state") {
    throw new Error("隐私收款必须使用完整隐私收款地址，不能只填隐私状态账户");
  }
  if (sourceIsPrivate && parsedDestination.protocol === "transparent") {
    return "private_to_transparent";
  }
  if (sourceIsPrivate && parsedDestination.protocol === "raw") {
    return "private_to_transparent";
  }
  if (sourceIsPrivate && parsedDestination.protocol === "privacy_receive") {
    return "private_to_private";
  }
  if (sourceIsPrivate && parsedDestination.protocol === "privacy_state") {
    throw new Error("隐私到隐私必须使用完整隐私收款地址，不能只填隐私状态账户");
  }
  if (!sourceIsPrivate && destinationType.type === "privacy_state") {
    throw new Error("隐私收款必须使用完整隐私收款地址，不能只填状态账户地址");
  }
  if (!sourceIsPrivate) {
    return "transparent_to_transparent";
  }
  if (destinationType.type === "transparent" || destinationType.type === "stake" || destinationType.type === "program") {
    return "private_to_transparent";
  }
  if (destinationType.type === "privacy_state") {
    throw new Error("隐私到隐私的收款地址必须是接收方 spend authority 公钥，不能是 privacy state 账户");
  }
  return "private_to_private";
}

function formatRouteMessage(route: TransferRoute, destinationType: AccountTypeResult): string {
  const routeTextMap: Record<TransferRoute, string> = {
    transparent_to_transparent: "透明到透明",
    transparent_to_private: "透明到隐私",
    private_to_transparent: "隐私到透明",
    private_to_private: "隐私到隐私"
  };
  const existsText = destinationType.exists ? "已存在" : "未创建";
  const protocolText = route === "transparent_to_transparent" || route === "private_to_transparent"
    ? "透明地址"
    : "隐私地址";
  return `协议识别：${protocolText}，链上账户：${accountTypeText(destinationType.type)}，账户状态：${existsText}，自动路由：${routeTextMap[route]}`;
}

function accountTypeText(type: AccountTypeResult["type"]): string {
  const typeTextMap: Record<AccountTypeResult["type"], string> = {
    transparent: "透明账户",
    privacy_state: "隐私状态账户",
    stake: "质押账户",
    program: "程序账户",
    unknown: "未知地址"
  };
  return typeTextMap[type];
}

function accountTypeLookupAddress(address: string): string {
  const parsedAddress = parseProtocolAddress(address);
  return parsedAddress.rawAddress;
}

function resolveActivePrivacyStateAddress(params: AutoTransferParams): string {
  const address = stripProtocolPrefix(params.privacyStateAddress);
  if (address.length > 0) {
    return address;
  }
  return deriveWalletAccount(params.privacyStateSeed).address;
}

function buildAccount(seed: string): WalletAccount {
  try {
    return deriveWalletAccount(seed);
  } catch {
    return { seed: "", address: "" };
  }
}

function validateWalletInputs(rpcUrl: string, seed: string, account: WalletAccount): string {
  const rpcValidation = validateRpcUrl(rpcUrl);
  if (!rpcValidation.valid) {
    return rpcValidation.message;
  }

  const seedValidation = validateSeed(seed);
  if (!seedValidation.valid) {
    return seedValidation.message;
  }

  if (!account.address) {
    return "seed 无法派生地址";
  }
  return "";
}

async function waitForConfirmedTransaction(client: JsonRpcClient, signature: string): Promise<TransactionDetailResult> {
	let latestDetail: TransactionDetailResult | null = null;
	for (let attempt = 0; attempt < TRANSACTION_CONFIRMATION_ATTEMPTS; attempt += 1) {
		latestDetail = await client.getTransaction(signature);
		if (latestDetail.location === "block" && (latestDetail.status === "confirmed" || latestDetail.status === "finalized")) {
			return latestDetail;
		}
		await sleep(TRANSACTION_CONFIRMATION_INTERVAL_MILLIS);
	}

	const latestStatus = latestDetail ? `${latestDetail.location}/${latestDetail.status}` : "unknown";
	throw new Error(`交易已提交但未进入区块：${shortValue(signature)}，当前状态 ${latestStatus}`);
}

function confirmTransactionInBackground(
  client: JsonRpcClient,
  signature: string,
  onConfirmed: () => Promise<void>,
  onFailed: (message: string) => void
): void {
  void (async () => {
    try {
      await waitForConfirmedTransaction(client, signature);
      await onConfirmed();
    } catch (error) {
      logError("transaction background confirmation failed", error, { signature });
      onFailed(error instanceof Error ? error.message : String(error));
    }
  })();
}

function sleep(milliseconds: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, milliseconds);
  });
}

function validateAutoTransferInputs(params: AutoTransferParams): string {
  return validateSeedText(params.privacyStateSeed, "隐私状态 seed")
    || validateAddressInput(params.destinationAddress, "收款地址")
    || validateOptionalHashText(params.sourceCommitment, "来源 commitment")
    || validateOptionalHashText(params.nullifier, "nullifier")
    || validateAuditInputs(params.auditor, params.auditSecret)
    || validateLamportsText(params.lamports);
}

function validateTransferInputs(destination: string, lamports: string): string {
  return validateAddressInput(destination, "收款地址")
    || validateLamportsText(lamports);
}

function validateAddressInput(address: string, label: string): string {
  const validation = validatePublicKey(address);
  if (!validation.valid) {
    return `${label}: ${validation.message}`;
  }
  return "";
}

function validateLamportsText(lamports: string): string {
  try {
    parseLamports(lamports);
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function validateStakeLamportsText(lamports: string): string {
  try {
    const lamportsValue = parseLamports(lamports);
    if (lamportsValue < MINIMUM_VALIDATOR_STAKE_LAMPORTS) {
      return `质押金额不能低于 ${MINIMUM_VALIDATOR_STAKE_LAMPORTS.toString()} lamports`;
    }
    return "";
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function validateTransactionSignature(signature: string): string {
  if (signature.trim().length === 0) {
    return "Transaction signature is required";
  }
  return "";
}

function validateSeedText(value: string, label: string): string {
  if (value.trim().length === 0) {
    return `${label}不能为空`;
  }
  return "";
}

function validateHashText(value: string, label: string): string {
  if (value.trim().length < 32) {
    return `${label} 必须是 Base58 哈希`;
  }
  return "";
}

function validateOptionalHashText(value: string, label: string): string {
  if (value.trim().length === 0) {
    return "";
  }
  return validateHashText(value, label);
}

function validateAuditInputs(auditor: string, auditSecret: string): string {
  if (auditor.trim() === "" && auditSecret.trim() === "") {
    return "";
  }
  if (auditor.trim() === "" || auditSecret.trim() === "") {
    return "审计方地址和审计密钥必须同时填写";
  }
  return validateAddressInput(auditor, "审计方地址");
}

function validateScope(scope: string): string {
  if (scope !== "1" && scope !== "2" && scope !== "3") {
    return "审计范围必须是 1、2 或 3";
  }
  return "";
}

function parseOptionalSlot(value: string): number {
  const trimmedValue = value.trim();
  if (trimmedValue.length === 0) {
    return 0;
  }

  const parsedValue = Number(trimmedValue);
  if (!Number.isSafeInteger(parsedValue) || parsedValue < 0) {
    throw new Error("过期 slot 必须是非负整数");
  }
  return parsedValue;
}

function ensureNullifier(value: string): string {
  const trimmedValue = value.trim();
  if (trimmedValue.length > 0) {
    return trimmedValue;
  }
  const seedText = `${Date.now()}-${Math.random()}`;
  return bs58.encode(sha256(utf8ToBytes(seedText)));
}

function routeToSubmittedTitle(route: TransferRoute): string {
  const titleMap: Record<TransferRoute, string> = {
    transparent_to_transparent: "透明转账已提交",
    transparent_to_private: "转入隐私已提交",
    private_to_transparent: "转出隐私已提交",
    private_to_private: "隐私转账已提交"
  };
  return titleMap[route];
}

function shortValue(value: string): string {
  const trimmedValue = value.trim();
  if (trimmedValue.length <= 18) {
    return trimmedValue;
  }
  return `${trimmedValue.slice(0, 8)}...${trimmedValue.slice(-8)}`;
}

function normalizePrivacyStateAddress(value: string): string {
  return toPrivacyAddress(stripProtocolPrefix(value));
}

function validateSpendableTransfer(
  sourceAddress: string,
  balance: bigint | null,
  destinationAddress: string,
  lamportsValue: bigint
): void {
  if (destinationAddress === sourceAddress) {
    throw new Error("收款地址不能等于当前钱包地址");
  }
  validateSpendableBalance(balance, lamportsValue);
}

function validateSpendableBalance(balance: bigint | null, lamportsValue: bigint): void {
  if (balance !== null && balance < lamportsValue) {
    throw new Error(`余额不足：当前 ${balance.toString()} lamports，需要 ${lamportsValue.toString()} lamports`);
  }
}

function validateStakeTarget(
  validatorAddress: string,
  validatorSet: ValidatorSetResult,
  peerNetwork: PeerNetworkResult | null
): void {
  const validator = validatorSet.validators.find((item) => item.account_address === validatorAddress);
  if (!validator) {
    throw new Error("只能委托给当前链上验证者列表中的账户");
  }
  if (!isActiveValidatorStatus(validator.status)) {
    throw new Error(`只能委托给 active 验证者，当前状态: ${validator.status || "unknown"}`);
  }
  const peer = peerNetwork?.peers.find((item) => item.peer_id === validator.p2p_peer_id);
  if (peer && !isStakeCapablePeer(peer)) {
    throw new Error("该节点是 RPC/引导节点，不是验证者，不能作为委托质押目标");
  }
}

function isActiveValidatorStatus(status: string): boolean {
  const normalizedStatus = status.trim().toLowerCase();
  return normalizedStatus === "active" || normalizedStatus === "activated" || normalizedStatus === "registered";
}

function isStakeCapablePeer(peer: PeerNetworkResult["peers"][number]): boolean {
  if (peer.validator) {
    return true;
  }
  if (normalizeNodeRole(peer.role) === "validator") {
    return true;
  }
  if ((peer.roles ?? []).some((role) => normalizeNodeRole(role) === "validator")) {
    return true;
  }
  if ((peer.capabilities ?? 0) & 4) {
    return true;
  }
  return (peer.capability_names ?? []).some((name) => normalizeNodeRole(name) === "validator");
}

function normalizeNodeRole(value: string): string {
  return value.trim().toLowerCase().replaceAll("-", "_");
}

function createResolvedRouteSubmission(
  signature: string,
  destination: string,
  privacyStateAddress: string,
  refreshStateAddresses: readonly string[],
  changeCommitment: string,
  changeLamports: string
): ResolvedRouteSubmission {
  return {
    signature,
    destination,
    privacyStateAddress,
    refreshStateAddresses: uniqueNonEmptyValues(refreshStateAddresses),
    changeCommitment,
    changeLamports
  };
}

function uniqueNonEmptyValues(values: readonly string[]): readonly string[] {
  const result: string[] = [];
  const seenValues = new Set<string>();
  for (const value of values) {
    const normalizedValue = value.trim();
    if (!normalizedValue || seenValues.has(normalizedValue)) {
      continue;
    }
    result.push(normalizedValue);
    seenValues.add(normalizedValue);
  }
  return result;
}

function formatSubmittedTransferMessage(
  lamportsValue: bigint,
  destinationAddress: string,
  result: ResolvedRouteSubmission
): string {
  const lines = [
    `数量: ${lamportsValue.toString()} lamports，确认后自动刷新余额`,
    `目标: ${shortValue(destinationAddress)}`,
    `签名: ${shortValue(result.signature)}`
  ];

  if (result.changeLamports) {
    lines.push(`找零: ${result.changeLamports} lamports`);
  }
  if (result.changeCommitment) {
    lines.push(`找零 commitment: ${shortValue(result.changeCommitment)}`);
  }
  return lines.join("\n");
}

async function submitResolvedRoute(
  client: JsonRpcClient,
  account: WalletAccount,
  balance: bigint | null,
  route: TransferRoute,
  params: AutoTransferParams,
  privacyState: PrivacyStateResult | null,
  destinationType: AccountTypeResult
): Promise<ResolvedRouteSubmission> {
  const lamportsValue = parseLamports(params.lamports);
  const activeStateAddress = resolveActivePrivacyStateAddress(params);

  if (route === "transparent_to_transparent") {
    const rawDestination = stripProtocolPrefix(params.destinationAddress);
    validateSpendableTransfer(account.address, balance, rawDestination, lamportsValue);
    const result = await client.transfer(account.seed, rawDestination, lamportsValue);
    return createResolvedRouteSubmission(result.signature, rawDestination, "", [], "", "");
  }

  if (route === "transparent_to_private") {
    const receiver = parsePrivacyReceiverAddress(params.destinationAddress);
    validateSpendableBalance(balance, lamportsValue);

    if (receiver.stateAddress === deriveWalletAccount(params.privacyStateSeed).address && receiver.spendAuthority === account.address) {
      const result = await client.privacyDeposit(
        account.seed,
        params.privacyStateSeed.trim(),
        lamportsValue,
        stripProtocolPrefixOrEmpty(params.auditor),
        params.auditSecret.trim(),
        parseOptionalSlot(params.expiresAtSlot)
      );
      return createResolvedRouteSubmission(result.signature, result.privacy_state, result.privacy_state, [result.privacy_state], "", "");
    }

    if (destinationType.type !== "privacy_state") {
      throw new Error("接收方隐私状态账户尚未创建，需接收方先激活隐私状态");
    }
    const result = await client.privacyDepositToReceiver(
      account.seed,
      receiver.stateAddress,
      receiver.spendAuthority,
      lamportsValue,
      stripProtocolPrefixOrEmpty(params.auditor),
      params.auditSecret.trim(),
      parseOptionalSlot(params.expiresAtSlot)
    );
    return createResolvedRouteSubmission(result.signature, result.privacy_state, result.privacy_state, [result.privacy_state], "", "");
  }

  if (route === "private_to_transparent") {
    const rawDestination = stripProtocolPrefix(params.destinationAddress);
    validatePrivateNoteSpendCapacity(privacyState, activeStateAddress, account.address, params.sourceCommitment, lamportsValue);
    const result = await client.privacyWithdraw(
      account.seed,
      activeStateAddress,
      rawDestination,
      params.sourceCommitment.trim(),
      ensureNullifier(params.nullifier),
      lamportsValue,
      stripProtocolPrefixOrEmpty(params.auditor),
      params.auditSecret.trim(),
      parseOptionalSlot(params.expiresAtSlot)
    );
    return createResolvedRouteSubmission(
      result.signature,
      rawDestination,
      result.privacy_state,
      [activeStateAddress],
      normalizeOptionalResultText(result.change_commitment),
      normalizeOptionalResultText(result.change_lamports)
    );
  }

  const receiver = parsePrivacyReceiverAddress(params.destinationAddress);
  if (destinationType.type !== "privacy_state") {
    throw new Error("接收方隐私状态账户尚未创建，无法接收隐私 note");
  }
  validatePrivateNoteSpendCapacity(privacyState, activeStateAddress, account.address, params.sourceCommitment, lamportsValue);
  const result = await client.privacyTransferToReceiver(
    account.seed,
    activeStateAddress,
    params.sourceCommitment.trim(),
    ensureNullifier(params.nullifier),
    receiver.stateAddress,
    receiver.spendAuthority,
    lamportsValue,
    stripProtocolPrefixOrEmpty(params.auditor),
    params.auditSecret.trim(),
    parseOptionalSlot(params.expiresAtSlot)
  );
  return createResolvedRouteSubmission(
    result.signature,
    result.output_commitment || receiver.stateAddress,
    result.privacy_state,
    [activeStateAddress],
    normalizeOptionalResultText(result.change_commitment),
    normalizeOptionalResultText(result.change_lamports)
  );
}

function normalizeOptionalResultText(value: string | undefined): string {
  return value === undefined ? "" : value.trim();
}

function resolveAutoPrivacySourceParams(
  params: AutoTransferParams,
  privacyState: PrivacyStateResult | null,
  spendAuthority: string,
  lamportsValue: bigint
): AutoTransferParams {
  if (params.sourceCommitment.trim().length > 0) {
    return params;
  }

  const activeStateAddress = resolveActivePrivacyStateAddress(params);
  const selectedNote = selectSpendablePrivacyNoteForAmount(
    privacyState,
    activeStateAddress,
    spendAuthority,
    lamportsValue
  );
  if (selectedNote) {
    return { ...params, sourceCommitment: selectedNote.commitment };
  }

  const totalSpendableLamports = sumSpendablePrivacyNoteLamports(privacyState, activeStateAddress, spendAuthority);
  if (totalSpendableLamports >= lamportsValue) {
    throw new Error("当前隐私协议暂不支持一笔交易输入多个 note；请先选择单个足额 note，或分多笔发送");
  }
  return params;
}

function parsePrivacyReceiverAddress(address: string): { stateAddress: string; spendAuthority: string } {
  const parsedAddress = parseProtocolAddress(address);
  if (parsedAddress.protocol !== "privacy_receive" || !parsedAddress.stateAddress || !parsedAddress.spendAuthority) {
    throw new Error("请填写完整隐私收款地址");
  }
  return {
    stateAddress: parsedAddress.stateAddress,
    spendAuthority: parsedAddress.spendAuthority
  };
}

function stripProtocolPrefixOrEmpty(value: string): string {
  if (value.trim() === "") {
    return "";
  }
  return stripProtocolPrefix(value);
}
