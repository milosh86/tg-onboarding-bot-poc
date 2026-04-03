// ============================================================================
// Transaction builder — production adapter for ITransactionBuilder.
// Extracted from the Aragon app dialog utils, using viem encodeFunctionData.
// ============================================================================

import { encodeFunctionData, erc20Abi } from 'viem';
import type {
    Hex,
    ITransactionBuilder,
    ITransactionRequest,
} from '../ports/index.js';
import {
    delegateTokensAbi,
    erc20WrapperAbi,
    lockManagerAbi,
    veEscrowAbi,
} from './abis.js';

export class ViemTransactionBuilder implements ITransactionBuilder {
    buildApprove(
        token: Hex,
        spender: Hex,
        amount: bigint,
    ): ITransactionRequest {
        return {
            to: token,
            data: encodeFunctionData({
                abi: erc20Abi,
                functionName: 'approve',
                args: [spender, amount],
            }),
            value: 0n,
        };
    }

    buildWrap(
        governanceToken: Hex,
        account: Hex,
        amount: bigint,
    ): ITransactionRequest {
        return {
            to: governanceToken,
            data: encodeFunctionData({
                abi: erc20WrapperAbi,
                functionName: 'depositFor',
                args: [account, amount],
            }),
            value: 0n,
        };
    }

    buildUnwrap(
        governanceToken: Hex,
        account: Hex,
        amount: bigint,
    ): ITransactionRequest {
        return {
            to: governanceToken,
            data: encodeFunctionData({
                abi: erc20WrapperAbi,
                functionName: 'withdrawTo',
                args: [account, amount],
            }),
            value: 0n,
        };
    }

    buildDelegate(token: Hex, delegatee: Hex): ITransactionRequest {
        return {
            to: token,
            data: encodeFunctionData({
                abi: delegateTokensAbi,
                functionName: 'delegate',
                args: [delegatee],
            }),
            value: 0n,
        };
    }

    buildLock(lockManager: Hex, amount: bigint): ITransactionRequest {
        return {
            to: lockManager,
            data: encodeFunctionData({
                abi: lockManagerAbi,
                functionName: 'lock',
                args: [amount],
            }),
            value: 0n,
        };
    }

    buildUnlock(lockManager: Hex): ITransactionRequest {
        return {
            to: lockManager,
            data: encodeFunctionData({
                abi: lockManagerAbi,
                functionName: 'unlock',
                args: [],
            }),
            value: 0n,
        };
    }

    buildCreateLock(escrowContract: Hex, amount: bigint): ITransactionRequest {
        return {
            to: escrowContract,
            data: encodeFunctionData({
                abi: veEscrowAbi,
                functionName: 'createLock',
                args: [amount],
            }),
            value: 0n,
        };
    }
}
