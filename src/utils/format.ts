// ============================================================================
// Formatting utilities for Telegram messages.
// ============================================================================

const SEED_PHRASE_REGEX = /\b(\w+\s+){11,23}\w+\b/;

export const formatUnits = (value: bigint, decimals: number): string => {
    const str = value.toString().padStart(decimals + 1, '0');
    const integerPart = str.slice(0, str.length - decimals) || '0';
    const decimalPart = str.slice(str.length - decimals);

    // Trim trailing zeros, keep up to 4 decimal places
    const trimmed = decimalPart.slice(0, 4).replace(/0+$/, '');
    return trimmed ? `${integerPart}.${trimmed}` : integerPart;
};

export const truncateAddress = (address: string): string =>
    `${address.slice(0, 6)}...${address.slice(-4)}`;

export const containsSeedPhrase = (text: string): boolean =>
    SEED_PHRASE_REGEX.test(text);

// Escape the characters Telegram's legacy Markdown parser treats as entities.
// Use on user-controlled strings before embedding them in parse_mode: 'Markdown'.
export const escapeMarkdown = (text: string): string =>
    text.replace(/[_*`[]/g, '\\$&');
