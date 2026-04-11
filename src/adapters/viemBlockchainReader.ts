// ============================================================================
// Viem-based blockchain reader adapter.
// Uses viem public clients for contract reads and transaction receipts.
// ============================================================================

import { createPublicClient, http, type PublicClient } from 'viem';
import {
    allowanceAbi,
    balanceOfAbi,
    decimalsAbi,
    delegatesAbi,
    getVotesAbi,
    networkToChain,
    symbolAbi,
} from '../contracts/index.js';
import type {
    Hex,
    IBlockchainReader,
    ITransactionReceipt,
} from '../ports/index.js';

export class ViemBlockchainReader implements IBlockchainReader {
    private clients = new Map<number, PublicClient>();

    private getClient(chainId: number): PublicClient {
        const existing = this.clients.get(chainId);
        if (existing) {
            return existing;
        }

        const entry = Object.entries(networkToChain).find(
            ([, chain]) => chain.id === chainId,
        );
        if (!entry) {
            throw new Error(`Unsupported chain ID: ${chainId}`);
        }

        const chain = entry[1];
        const client = createPublicClient({
            chain,
            transport: http(),
        });

        this.clients.set(chainId, client);
        return client;
    }

    async getVotes(chainId: number, token: Hex, account: Hex): Promise<bigint> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: getVotesAbi,
            functionName: 'getVotes',
            args: [account],
        });
        return result as bigint;
    }

    async getBalance(
        chainId: number,
        token: Hex,
        account: Hex,
    ): Promise<bigint> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: balanceOfAbi,
            functionName: 'balanceOf',
            args: [account],
        });
        return result as bigint;
    }

    async getDelegate(chainId: number, token: Hex, account: Hex): Promise<Hex> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: delegatesAbi,
            functionName: 'delegates',
            args: [account],
        });
        return result as Hex;
    }

    async getDecimals(chainId: number, token: Hex): Promise<number> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: decimalsAbi,
            functionName: 'decimals',
            args: [],
        });
        return Number(result);
    }

    async getSymbol(chainId: number, token: Hex): Promise<string> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: symbolAbi,
            functionName: 'symbol',
            args: [],
        });
        return result as string;
    }

    async getAllowance(
        chainId: number,
        token: Hex,
        owner: Hex,
        spender: Hex,
    ): Promise<bigint> {
        const client = this.getClient(chainId);
        const result = await client.readContract({
            address: token,
            abi: allowanceAbi,
            functionName: 'allowance',
            args: [owner, spender],
        });
        return result as bigint;
    }

    async waitForTransaction(
        chainId: number,
        hash: Hex,
    ): Promise<ITransactionReceipt> {
        const client = this.getClient(chainId);
        const receipt = await client.waitForTransactionReceipt({ hash });
        return {
            transactionHash: receipt.transactionHash,
            status: receipt.status,
            blockNumber: receipt.blockNumber,
        };
    }
}
