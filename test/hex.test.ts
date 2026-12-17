import { deepStrictEqual, strictEqual } from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import * as hegel from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { expect, test } from 'vitest';
import * as css from '../src/css.js';
import * as hex from '../src/hex.js';
import { UnicodeSet } from '../src/index.js';

test('hex is bare and unpadded; CSS keeps the U+ prefix and padding', () => {
	expect(hex.format(0)).toBe('0');
	expect(hex.format(65)).toBe('41');
	expect(hex.format(0x1f600)).toBe('1F600');
	expect(hex.parse('00fF')).toBe(255);
	expect(hex.parse('10FFFF')).toBe(0x10ffff);
	expect(hex.parse('D800')).toBe(0xd800);
	expect(css.format(new UnicodeSet(hex.parse('41')))).toBe('U+0041');
});

test('hex ranges normalize through the same immutable collection as CSS and text', () => {
	const ranges = hex.parseRanges([
		['1f600', '1F600'],
		['42', '005A'],
		['0041', '43'],
	]);
	expect(hex.formatRanges(ranges)).toEqual([
		['41', '5A'],
		['1F600', '1F600'],
	]);
	const result = ranges
		.difference(new UnicodeSet('😀'))
		.union(css.parse('U+61-7A'))
		.intersection(UnicodeSet.range(0, 127));
	expect(css.format(result)).toBe('U+0041-005A, U+0061-007A');
	expect(ranges.size).toBe(27);
	expect(hex.formatRanges(hex.parseRanges([]))).toEqual([]);
});

test('rejects boxed strings from other realms before reading their iterators', () => {
	const boxed: object = runInNewContext("Object('')");
	Object.defineProperty(boxed, Symbol.iterator, {
		get() {
			throw new Error('should not iterate a string');
		},
	});
	// @ts-expect-error boxed strings are not collections of ranges
	expect(() => hex.parseRanges(boxed)).toThrow(TypeError);
	// @ts-expect-error boxed strings are not collections of sets
	expect(() => UnicodeSet.unionAll(boxed)).toThrow(TypeError);

	// An own length is not enough to identify a string.
	const pairs = Object.assign(new Set<hex.HexRange>(), { length: 0 });
	expect(hex.parseRanges(pairs).size).toBe(0);
	expect(UnicodeSet.unionAll(new Set()).size).toBe(0);
});

test('hex rejects prefixes, invalid digits, partial matches and invalid ranges', () => {
	for (const value of [
		'',
		' G',
		' 41',
		'41 ',
		'0x41',
		'U+41',
		'41Z',
		'-1',
		'FFFFF00',
		'1.0',
		'?',
	]) {
		expect(() => hex.parse(value)).toThrow(SyntaxError);
	}
	for (const point of [
		-1,
		0x110000,
		2 ** 32,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		1.5,
	]) {
		expect(() => hex.format(point)).toThrow(RangeError);
	}
	expect(() => hex.parse('110000')).toThrow(RangeError);
	expect(() => hex.parseRanges([['42', '41']])).toThrow(RangeError);
	// @ts-expect-error even an empty string is not a list of pairs
	expect(() => hex.parseRanges('')).toThrow(TypeError);
	// @ts-expect-error malformed JS input
	expect(() => hex.parseRanges([['41']])).toThrow(TypeError);
	// @ts-expect-error strings are not pairs of endpoints
	expect(() => hex.parseRanges(['41'])).toThrow(TypeError);
	// @ts-expect-error never coerce numbers to hex strings
	expect(() => hex.parse(41)).toThrow(SyntaxError);
});

test('round-trip all code point planes through hex, ranges and CSS', () =>
	hegel.test(
		(tc) => {
			const points = tc.draw(
				gs.arrays(gs.integers({ minValue: 0, maxValue: 0x10ffff }), {
					maxSize: 48,
				}),
			);
			for (const point of points) {
				const digits = hex.format(point);
				strictEqual(digits, point.toString(16).toUpperCase());
				strictEqual(hex.parse(digits.toLowerCase()), point);
			}
			const set = new UnicodeSet(points);
			const normalized = hex.parseRanges(hex.formatRanges(set));
			deepStrictEqual(
				[...css.parse(css.format(normalized))],
				[...new Set(points)].sort((a, b) => a - b),
			);
		},
		{ testCases: 500 },
	));
