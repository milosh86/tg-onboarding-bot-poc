// ============================================================================
// Aragon Backend API client adapter.
// Uses native fetch to query the Aragon backend for DAO data.
// ============================================================================

import type {
    IAragonClient,
    IDao,
    IMember,
    IPaginationParams,
    IProposal,
} from '../ports/index.js';

export class AragonBackendClient implements IAragonClient {
    private baseUrl: string;

    constructor(baseUrl: string) {
        this.baseUrl = baseUrl.replace(/\/$/, '');
    }

    async getDao(daoId: string): Promise<IDao> {
        const response = await fetch(`${this.baseUrl}/daos/${daoId}`);
        if (!response.ok) {
            throw new Error(
                `Failed to fetch DAO ${daoId}: ${response.statusText}`,
            );
        }
        return response.json() as Promise<IDao>;
    }

    async getProposals(
        daoId: string,
        params: IPaginationParams,
    ): Promise<IProposal[]> {
        const searchParams = new URLSearchParams();
        if (params.page != null) {
            searchParams.set('page', String(params.page));
        }
        if (params.limit != null) {
            searchParams.set('limit', String(params.limit));
        }

        const response = await fetch(
            `${this.baseUrl}/daos/${daoId}/proposals?${searchParams.toString()}`,
        );
        if (!response.ok) {
            throw new Error(
                `Failed to fetch proposals: ${response.statusText}`,
            );
        }
        return response.json() as Promise<IProposal[]>;
    }

    async getMembers(
        pluginAddress: string,
        params: IPaginationParams,
    ): Promise<IMember[]> {
        const searchParams = new URLSearchParams();
        if (params.page != null) {
            searchParams.set('page', String(params.page));
        }
        if (params.limit != null) {
            searchParams.set('limit', String(params.limit));
        }

        const response = await fetch(
            `${this.baseUrl}/plugins/${pluginAddress}/members?${searchParams.toString()}`,
        );
        if (!response.ok) {
            throw new Error(`Failed to fetch members: ${response.statusText}`);
        }
        return response.json() as Promise<IMember[]>;
    }
}
