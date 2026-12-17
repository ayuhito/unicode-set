import { MAX_HEX_DIGITS, readHex, writeHex } from './digits.js';
import type { CodePointRange } from './ranges.js';
import { UnicodeSet } from './set.js';

const NON_CSS_WHITESPACE = /[^\S\t\n\r\f ]/u;

function hex(point: number) {
	return writeHex(point).padStart(4, '0');
}

/**
 * Format a set as a CSS `unicode-range` value.
 *
 * For an empty set, skip the entire `@font-face` rule. Omitting just the
 * descriptor allows all code points.
 *
 * @param set - Code points to include
 * @returns Merged ranges in uppercase hexadecimal, or an empty string for an empty set
 *
 * @example
 * ```typescript
 * import { UnicodeSet } from '@ayuhito/unicode-set';
 * import * as css from '@ayuhito/unicode-set/css';
 *
 * const letters = UnicodeSet.range(65, 90);
 * css.format(letters); // 'U+0041-005A'
 * ```
 */
export function format(set: UnicodeSet): string {
	return Array.from(set.ranges(), ([start, end]) =>
		start === end ? `U+${hex(start)}` : `U+${hex(start)}-${hex(end)}`,
	).join(', ');
}

/**
 * Read a CSS `unicode-range` value, not a declaration or stylesheet.
 *
 * @param css - Comma-separated points, intervals or trailing wildcards.
 * @returns A set of all matching points. Empty or CSS whitespace-only input gives an empty set.
 * @throws TypeError - The input is not a string.
 * @throws SyntaxError - A token, separator or whitespace character is invalid.
 * @throws RangeError - A range is reversed or exceeds U+10FFFF.
 *
 * @example
 * ```typescript
 * import * as css from '@ayuhito/unicode-set/css';
 *
 * css.format(css.parse('U+41, U+42-5A, U+4??'));
 * // 'U+0041-005A, U+0400-04FF'
 * ```
 */
export function parse(css: string): UnicodeSet {
	return new UnicodeSet(parseCss(css));
}

function* parseCss(css: string): Generator<number | CodePointRange> {
	if (typeof css !== 'string') {
		throw new TypeError('Expected a unicode-range string');
	}
	// JavaScript trim() and \s accept more whitespace than CSS.
	if (NON_CSS_WHITESPACE.test(css)) {
		throw new SyntaxError('Invalid CSS whitespace');
	}
	if (!css.trim()) {
		return;
	}

	// Sticky matching prevents skipping invalid text between tokens.
	const token =
		/\s*u\+(?:([0-9a-f]{1,6})(?:-([0-9a-f]{1,6}))?|([0-9a-f]{0,5}\?{1,6}))\s*(,|$)/iuy;
	while (true) {
		const offset = token.lastIndex;
		const match = token.exec(css);
		const [, first, last, wildcard, comma] = match ?? [];
		if (!match || wildcard?.length > MAX_HEX_DIGITS) {
			throw new SyntaxError(`Invalid unicode-range at offset ${offset}`);
		}
		if (wildcard) {
			// U+4?? covers every suffix from 00 to FF.
			yield [
				readHex(wildcard.replaceAll('?', '0')),
				readHex(wildcard.replaceAll('?', 'f')),
			];
		} else {
			const start = readHex(first);
			yield last ? [start, readHex(last)] : start;
		}
		if (!comma) {
			return;
		}
	}
}
