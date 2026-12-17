export const MAX_HEX_DIGITS = 6;

const ZERO = 0x30;
const UPPER_A = 0x41;
const LOWER_A = 0x61;
// biome-ignore lint/security/noSecrets: This is the public hexadecimal alphabet.
const HEX_DIGITS = '0123456789ABCDEF';

/** Decode the entire token. parseInt would also accept a valid prefix. */
export function readHex(token: string): number {
	let value = 0;
	for (let i = 0; i < token.length; i++) {
		const code = token.charCodeAt(i);
		let digit: number;
		if (code >= ZERO && code <= ZERO + 9) {
			digit = code - ZERO;
		} else if (code >= UPPER_A && code <= UPPER_A + 5) {
			digit = code - UPPER_A + 10;
		} else if (code >= LOWER_A && code <= LOWER_A + 5) {
			digit = code - LOWER_A + 10;
		} else {
			throw new SyntaxError('Invalid hexadecimal digit');
		}
		value = value * 16 + digit;
	}
	return value;
}

export function writeHex(point: number): string {
	let remaining = point;
	let digits = '';
	do {
		// Read one hex digit (four bits) at a time, lowest first.
		digits = HEX_DIGITS[remaining & 0xf] + digits;
		remaining >>>= 4;
	} while (remaining);
	return digits;
}
