// ============================================================================
// Contract ABIs extracted from the Aragon app dialog utils and onboarding hooks.
// These are the minimal ABI fragments needed for onboarding flows.
// ============================================================================

export const erc20WrapperAbi = [
    {
        type: 'function' as const,
        name: 'depositFor' as const,
        inputs: [
            { name: 'account', type: 'address' as const },
            { name: 'value', type: 'uint256' as const },
        ],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
    {
        type: 'function' as const,
        name: 'withdrawTo' as const,
        inputs: [
            { name: 'account', type: 'address' as const },
            { name: 'value', type: 'uint256' as const },
        ],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
] as const;

export const delegateTokensAbi = [
    {
        type: 'function' as const,
        name: 'delegate' as const,
        inputs: [{ name: 'delegatee', type: 'address' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
] as const;

export const lockManagerAbi = [
    {
        type: 'function' as const,
        name: 'lock' as const,
        inputs: [{ name: 'amount', type: 'uint256' as const }],
        outputs: [],
        stateMutability: 'nonpayable' as const,
    },
    {
        type: 'function' as const,
        name: 'unlock' as const,
        inputs: [],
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

export const getLockedBalanceAbi = [
    {
        type: 'function' as const,
        name: 'getLockedBalance' as const,
        inputs: [{ name: 'account', type: 'address' as const }],
        outputs: [{ type: 'uint256' as const }],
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
