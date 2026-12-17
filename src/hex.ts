import { MAX_HEX_DIGITS, readHex, writeHex } from './digits.js';
import { type CodePointRange, isCodePoint, rejectString } from './ranges.js';
import { UnicodeSet } from './set.js';

/** An inclusive pair of hexadecimal strings without prefixes, such as `["41", "5A"]`. */
export type HexRange = readonly [start: string, end: string];

/**
 * Parse a hexadecimal code point.
 *
 * @param value - One to six hexadecimal digits, ignoring case
 * @returns The numeric code point
 * @throws SyntaxError - The input includes a prefix, whitespace, invalid digits or an invalid length.
 * @throws RangeError - The value exceeds U+10FFFF.
 *
 * @example
 * ```typescript
 * import * as hex from '@ayuhito/unicode-set/hex';
 *
 * hex.parse('0041'); // 65
 * hex.parse('1f600'); // 128512
 * ```
 */
export function parse(value: string): number {
	if (
		typeof value !== 'string' ||
		value.length === 0 ||
		value.length > MAX_HEX_DIGITS
	) {
		throw new SyntaxError('Expected one to six hexadecimal digits');
	}
	const point = readHex(value);
	if (!isCodePoint(point)) {
		throw new RangeError('Invalid Unicode code point');
	}
	return point;
}

/**
 * Format a code point as uppercase hexadecimal digits.
 *
 * @param point - Unicode code point to format
 * @returns A hexadecimal string without a prefix
 * @throws RangeError - The point is invalid.
 *
 * @example
 * ```typescript
 * import * as hex from '@ayuhito/unicode-set/hex';
 *
 * hex.format(65); // '41'
 * hex.format(65).padStart(4, '0'); // '0041'
 * ```
 */
export function format(point: number): string {
	if (!isCodePoint(point)) {
		throw new RangeError('Invalid Unicode code point');
	}
	return writeHex(point);
}

function* decodeRanges(
	input: Iterable<HexRange>,
): Generator<number | CodePointRange> {
	for (const pair of input) {
		if (!Array.isArray(pair) || pair.length !== 2) {
			throw new TypeError('Expected a pair of hexadecimal endpoints');
		}
		const first = pair[0];
		const last = pair[1];
		const start = parse(first);
		yield first === last ? start : [start, parse(last)];
	}
}

/**
 * Create a UnicodeSet from hexadecimal ranges.
 *
 * @param input - A finite iterable of inclusive {@link HexRange} pairs
 * @returns A new set with overlapping and adjacent ranges merged
 * @throws TypeError - The input is a string or an item is not a pair.
 * @throws SyntaxError - An endpoint is not a valid hexadecimal string.
 * @throws RangeError - A range is reversed or extends beyond U+10FFFF.
 *
 * @example
 * ```typescript
 * import * as hex from '@ayuhito/unicode-set/hex';
 *
 * const letters = hex.parseRanges([['41', '5A'], ['61', '7A']]);
 * letters.size; // 52
 * ```
 */
export function parseRanges(input: Iterable<HexRange>): UnicodeSet {
	rejectString(input);
	return new UnicodeSet(decodeRanges(input));
}

/**
 * Convert a UnicodeSet to hexadecimal ranges.
 *
 * Single points have identical endpoints. Use {@link parseRanges} to
 * convert the pairs back into a set.
 *
 * @param set - Code points to format
 * @returns Inclusive pairs in ascending order, in uppercase without leading zeros
 *
 * @example
 * ```typescript
 * import { UnicodeSet } from '@ayuhito/unicode-set';
 * import * as hex from '@ayuhito/unicode-set/hex';
 *
 * const points = new UnicodeSet('ABCZ');
 * hex.formatRanges(points); // [['41', '43'], ['5A', '5A']]
 * ```
 */
export function formatRanges(set: UnicodeSet): HexRange[] {
	const pairs: HexRange[] = [];
	for (const [start, end] of set.ranges()) {
		const first = writeHex(start);
		pairs.push([first, start === end ? first : writeHex(end)]);
	}
	return pairs;
}
