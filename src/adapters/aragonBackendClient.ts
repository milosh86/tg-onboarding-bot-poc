// ============================================================================
// Aragon Backend API client adapter.
// Uses native fetch to query the Aragon backend for DAO data.
// ============================================================================

import type {
    IAragonClient,
    IDao,
    IMember,
    IPaginationParams,
    IPlugin,
    IProposal,
} from '../ports/index.js';

interface IBackendDaoPlugin {
    address: string;
    interfaceType: string;
    votingEscrow?: {
        escrowAddress?: string;
    };
    settings?: {
        pluginAddress?: string;
        token?: {
            address?: string;
            underlying?: string | null;
        };
    };
}

interface IBackendDaoResponse {
    id: string;
    address: string;
    network: string;
    name: string;
    description?: string;
    plugins?: IBackendDaoPlugin[];
}

function mapBackendPlugin(plugin: IBackendDaoPlugin): IPlugin {
    return {
        pluginType: plugin.interfaceType,
        pluginAddress: plugin.address,
        governanceTokenAddress: plugin.settings?.token?.address,
        underlyingTokenAddress: plugin.settings?.token?.underlying ?? undefined,
        votingEscrowAddress: plugin.votingEscrow?.escrowAddress,
        isSupported: (plugin.interfaceType === 'tokenVoting' || plugin.interfaceType === 'gauge')
            && plugin.settings.token?.hasDelegate === true
    };
}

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
        const data = (await response.json()) as IBackendDaoResponse;

        return {
            id: data.id,
            address: data.address,
            network: data.network,
            name: data.name,
            description: data.description,
            plugins: (data.plugins ?? []).map(mapBackendPlugin),
        };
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
