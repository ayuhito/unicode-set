import { deepStrictEqual, ok, strictEqual } from 'node:assert/strict';
import * as hegel from '@hegeldev/hegel';
import * as gs from '@hegeldev/hegel/generators';
import { test } from 'vitest';
import * as css from '../src/css.js';
import { type CodePointRange, UnicodeSet } from '../src/index.js';

const point = gs.integers({ minValue: 0, maxValue: 0x10ffff });
// Keep the native Set oracle cheap while generating frequent overlaps.
const small = gs.integers({ minValue: 0, maxValue: 255 });
const ranges = gs.arrays(
	gs.composite((tc) => {
		const a = tc.draw(small);
		const b = tc.draw(small);
		return [Math.min(a, b), Math.max(a, b)] as const;
	}),
	{ maxSize: 16 },
);

function expand(input: CodePointRange[]) {
	const points = new Set<number>();
	for (const [start, end] of input) {
		for (let value = start; value <= end; value++) {
			points.add(value);
		}
	}
	return points;
}

function check(actual: UnicodeSet, expected: Set<number>) {
	strictEqual(actual.size, expected.size);
	deepStrictEqual(
		[...actual],
		[...expected].sort((a, b) => a - b),
	);
	let previous = Number.NEGATIVE_INFINITY;
	for (const [start, end] of actual.ranges()) {
		ok(start > previous + 1 && start <= end);
		previous = end;
	}
}

test('interval algebra matches native Set, including overlapping and adjacent inputs', () =>
	hegel.test(
		(tc) => {
			const leftRanges = tc.draw(ranges);
			const rightRanges = tc.draw(ranges);
			const left = new UnicodeSet(leftRanges);
			const right = new UnicodeSet(rightRanges);
			const expectedLeft = expand(leftRanges);
			const expectedRight = expand(rightRanges);

			check(left.union(right), expectedLeft.union(expectedRight));
			check(
				UnicodeSet.unionAll([right, left, right]),
				expectedLeft.union(expectedRight),
			);
			check(left.intersection(right), expectedLeft.intersection(expectedRight));
			check(left.difference(right), expectedLeft.difference(expectedRight));
			check(
				left.symmetricDifference(right),
				expectedLeft.symmetricDifference(expectedRight),
			);
			strictEqual(
				left.isSubsetOf(right),
				expectedLeft.isSubsetOf(expectedRight),
			);
			strictEqual(
				left.isSupersetOf(right),
				expectedLeft.isSupersetOf(expectedRight),
			);
			strictEqual(
				left.isDisjointFrom(right),
				expectedLeft.isDisjointFrom(expectedRight),
			);
			strictEqual(
				left.equals(right),
				expectedLeft.size === expectedRight.size &&
					expectedLeft.isSubsetOf(expectedRight),
			);
			check(left, expectedLeft);
			check(right, expectedRight);
		},
		{ testCases: 1000 },
	));

test('lookup, complement and serialization across all Unicode planes', () =>
	hegel.test(
		(tc) => {
			const points = tc.draw(gs.arrays(point, { maxSize: 50 }));
			const set = new UnicodeSet(points);
			const expected = new Set(points);
			check(set, expected);
			const rest = set.complement();
			strictEqual(rest.size, 0x110000 - expected.size);
			ok(rest.complement().equals(set));
			ok(css.parse(css.format(rest)).equals(rest));
			ok(new UnicodeSet(set.ranges()).equals(set));
			for (const p of [...points, tc.draw(point), 0, 0x10ffff]) {
				strictEqual(set.has(p), expected.has(p));
				strictEqual(rest.has(p), !expected.has(p));
			}
		},
		{ testCases: 500 },
	));

test('mixed ranges and singleton points match native Set membership', () =>
	hegel.test(
		(tc) => {
			const spans = tc.draw(ranges);
			const points = tc.draw(gs.arrays(small, { maxSize: 24 }));
			const set = new UnicodeSet([...points, ...spans]);
			const expected = expand(spans).union(new Set(points));
			check(set, expected);
			for (let p = 0; p <= 256; p++) {
				strictEqual(set.has(p), expected.has(p));
			}
		},
		{ testCases: 500 },
	));

test('repeated set operations agree with native Set after every step', () =>
	hegel.test(
		(tc) => {
			let actual = new UnicodeSet();
			let expected = new Set<number>();
			const operations = [
				'union',
				'intersection',
				'difference',
				'symmetricDifference',
			] as const;
			for (const step of tc.draw(
				gs.arrays(
					gs.integers({ minValue: 0, maxValue: operations.length - 1 }),
					{
						maxSize: 12,
					},
				),
			)) {
				const input = tc.draw(ranges);
				const next = new UnicodeSet(input);
				const reference = expand(input);
				const operation = operations[step];
				actual = actual[operation](next);
				expected = expected[operation](reference);
				check(actual, expected);
			}
		},
		{ testCases: 250 },
	));

test('text follows JavaScript code point iteration', () =>
	hegel.test(
		(tc) => {
			const text = tc.draw(gs.text());
			check(
				new UnicodeSet(text),
				new Set(Array.from(text, (c) => c.codePointAt(0) as number)),
			);
		},
		{ testCases: 500 },
	));

test('CSS wildcards expand to the corresponding aligned interval', () =>
	hegel.test(
		(tc) => {
			// A wildcard fixes the prefix and spans all values of its trailing nibbles.
			const digits = tc.draw(gs.integers({ minValue: 1, maxValue: 4 }));
			const width = 16 ** digits;
			const prefix = tc.draw(
				gs.integers({ minValue: 0, maxValue: 0x110000 / width - 1 }),
			);
			const set = css.parse(`u+${prefix.toString(16)}${'?'.repeat(digits)}`);
			deepStrictEqual(
				[...set.ranges()],
				[[width * prefix, width * (prefix + 1) - 1]],
			);
		},
		{ testCases: 250 },
	));
