// ============================================================================
// Network definitions extracted from the Aragon app.
// Maps Network enum values to viem chain IDs.
// ============================================================================

import {
    arbitrum,
    avalanche,
    base,
    type Chain,
    chiliz,
    katana,
    mainnet,
    optimism,
    peaq,
    polygon,
    sepolia,
    zksync,
    zksyncSepoliaTestnet,
} from 'viem/chains';

export enum Network {
    ETHEREUM_MAINNET = 'ethereum-mainnet',
    ETHEREUM_SEPOLIA = 'ethereum-sepolia',
    POLYGON_MAINNET = 'polygon-mainnet',
    BASE_MAINNET = 'base-mainnet',
    ARBITRUM_MAINNET = 'arbitrum-mainnet',
    ZKSYNC_MAINNET = 'zksync-mainnet',
    ZKSYNC_SEPOLIA = 'zksync-sepolia',
    PEAQ_MAINNET = 'peaq-mainnet',
    OPTIMISM_MAINNET = 'optimism-mainnet',
    CHILIZ_MAINNET = 'chiliz-mainnet',
    AVAX_MAINNET = 'avax-mainnet',
    KATANA_MAINNET = 'katana-mainnet',
}

export const networkToChain: Record<Network, Chain> = {
    [Network.ETHEREUM_MAINNET]: mainnet,
    [Network.ETHEREUM_SEPOLIA]: sepolia,
    [Network.POLYGON_MAINNET]: polygon,
    [Network.BASE_MAINNET]: base,
    [Network.ARBITRUM_MAINNET]: arbitrum,
    [Network.ZKSYNC_MAINNET]: zksync,
    [Network.ZKSYNC_SEPOLIA]: zksyncSepoliaTestnet,
    [Network.PEAQ_MAINNET]: peaq,
    [Network.OPTIMISM_MAINNET]: optimism,
    [Network.CHILIZ_MAINNET]: chiliz,
    [Network.AVAX_MAINNET]: avalanche,
    [Network.KATANA_MAINNET]: katana,
};

export const networkToChainId = (network: Network): number =>
    networkToChain[network].id;

export const chainIdToNetwork = (chainId: number): Network | undefined => {
    const entry = Object.entries(networkToChain).find(
        ([, chain]) => chain.id === chainId,
    );
    return entry ? (entry[0] as Network) : undefined;
};
