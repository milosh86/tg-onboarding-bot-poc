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
import { delegateTokensAbi, veEscrowAbi } from './abis.js';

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
