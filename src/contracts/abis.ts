// ============================================================================
// Contract ABIs extracted from the Aragon app dialog utils and onboarding hooks.
// These are the minimal ABI fragments needed for onboarding flows.
// ============================================================================

export const delegateTokensAbi = [
    {
        type: 'function' as const,
        name: 'delegate' as const,
        inputs: [{ name: 'delegatee', type: 'address' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
] as const;

export const veEscrowAbi = [
    {
        type: 'function' as const,
        name: 'createLock' as const,
        inputs: [{ name: 'value', type: 'uint256' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
    {
        type: 'function' as const,
        name: 'beginWithdrawal' as const,
        inputs: [{ name: 'tokenId', type: 'uint256' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
    {
        type: 'function' as const,
        name: 'withdraw' as const,
        inputs: [{ name: '_tokenId', type: 'uint256' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
] as const;

// Read ABIs for onboarding eligibility checks

export const getVotesAbi = [
    {
        type: 'function' as const,
        name: 'getVotes' as const,
        inputs: [{ name: 'account', type: 'address' as const }],
        outputs: [{ name: '', type: 'uint256' as const }],
        stateMutability: 'view' as const,
    },
] as const;

export const balanceOfAbi = [
    {
        type: 'function' as const,
        name: 'balanceOf' as const,
        inputs: [{ name: 'account', type: 'address' as const }],
        outputs: [{ name: '', type: 'uint256' as const }],
        stateMutability: 'view' as const,
    },
] as const;

export const delegatesAbi = [
    {
        type: 'function' as const,
        name: 'delegates' as const,
        inputs: [{ name: 'account', type: 'address' as const }],
        outputs: [{ name: '', type: 'address' as const }],
        stateMutability: 'view' as const,
    },
] as const;

export const decimalsAbi = [
    {
        type: 'function' as const,
        name: 'decimals' as const,
        inputs: [],
        outputs: [{ name: '', type: 'uint8' as const }],
        stateMutability: 'view' as const,
    },
] as const;

export const symbolAbi = [
    {
        type: 'function' as const,
        name: 'symbol' as const,
        inputs: [],
        outputs: [{ name: '', type: 'string' as const }],
        stateMutability: 'view' as const,
    },
] as const;

export const allowanceAbi = [
    {
        type: 'function' as const,
        name: 'allowance' as const,
        inputs: [
            { name: 'owner', type: 'address' as const },
            { name: 'spender', type: 'address' as const },
        ],
        outputs: [{ name: '', type: 'uint256' as const }],
        stateMutability: 'view' as const,
    },
] as const;
