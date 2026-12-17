import { expect, test } from 'vitest';
import * as css from '../src/css.js';
import { UnicodeSet } from '../src/index.js';

test('normalizes CSS lists without changing the input', () => {
	const set = css.parse(' u+1f600, U+42-45, U+0041, U+4?, u+4f-050, U+1F600 ');
	expect(css.format(set)).toBe('U+0040-0050, U+1F600');
	expect(css.parse('U+?????').size).toBe(0x100000);
	expect(css.format(css.parse('U+10????'))).toBe('U+100000-10FFFF');
});

test('supports existing sets and many-way unions', () => {
	const first = new UnicodeSet('a');
	const second = UnicodeSet.range(98, 99);
	const third = css.parse('U+64');
	expect(new UnicodeSet(first).equals(first)).toBe(true);
	expect(css.format(UnicodeSet.unionAll([first, second]))).toBe('U+0061-0063');
	expect(UnicodeSet.unionAll([first]).equals(first)).toBe(true);
	expect(css.format(UnicodeSet.unionAll(new Set([second, third, first])))).toBe(
		'U+0061-0064',
	);
});

test('a shared prototype alone does not make an iterable a UnicodeSet', () => {
	const input = {
		*[Symbol.iterator]() {
			yield 65;
		},
	};
	Object.setPrototypeOf(input, UnicodeSet.prototype);
	expect([...new UnicodeSet(input)]).toEqual([65]);
});

test('unionAll follows the iterable even for a two-element array', () => {
	const sets = [new UnicodeSet(1), new UnicodeSet(2)];
	const input = Object.assign(sets, {
		*[Symbol.iterator]() {
			yield new UnicodeSet(3);
		},
	});
	expect([...UnicodeSet.unionAll(input)]).toEqual([3]);
});

test('unionAll accepts iterables that expose no property descriptors', () => {
	const iterable = new Proxy(
		{
			*[Symbol.iterator]() {
				yield new UnicodeSet(65);
			},
		},
		{
			getOwnPropertyDescriptor() {
				throw new TypeError('Only iteration is supported');
			},
		},
	);
	expect([...UnicodeSet.unionAll(iterable)]).toEqual([65]);
});

test('set operations reject native Sets even on the two-operand path', () => {
	const set = new UnicodeSet(65);
	const native = new Set([65]);
	for (const input of [
		[native, set],
		[set, native],
		[set, set, native],
	]) {
		// @ts-expect-error JavaScript callers can pass a native Set
		expect(() => UnicodeSet.unionAll(input)).toThrow(TypeError);
	}
	// @ts-expect-error an empty string is not a collection of sets
	expect(() => UnicodeSet.unionAll('')).toThrow(TypeError);
	// @ts-expect-error a native Set is not a UnicodeSet
	expect(() => set.isSupersetOf(native)).toThrow(TypeError);
});

test('large unordered streams merge across batches and still validate the tail', () => {
	// Start at the maximum so the next 70,000 ranges arrive out of order,
	// filling more than two batches before the final adjacent interval.
	function* ranges() {
		yield 0x10ffff;
		yield 0;
		for (let i = 0; i < 70_000; i++) {
			yield [1, 3] as const;
		}
		yield [4, 5] as const;
	}
	const expected = [
		[0, 5],
		[0x10ffff, 0x10ffff],
	];
	expect([...new UnicodeSet(ranges()).ranges()]).toEqual(expected);

	function* sets() {
		const piece = new UnicodeSet([
			[1, 2],
			[4, 5],
		]);
		yield new UnicodeSet(0x10ffff);
		yield new UnicodeSet();
		yield new UnicodeSet(0);
		for (let i = 0; i < 35_000; i++) {
			yield piece;
		}
		yield new UnicodeSet(3);
	}
	expect([...UnicodeSet.unionAll(sets()).ranges()]).toEqual(expected);

	function* invalid() {
		yield* ranges();
		yield 0x110000;
	}
	expect(() => new UnicodeSet(invalid())).toThrow(RangeError);
});

test('large sorted sets merge without losing earlier out-of-order points', () => {
	const even = new UnicodeSet(
		Uint32Array.from({ length: 40_000 }, (_, i) => i * 2),
	);
	const result = UnicodeSet.unionAll([
		new UnicodeSet(80_000),
		new UnicodeSet(80_001),
		new UnicodeSet(1),
		even,
	]);
	expect(result.size).toBe(40_003);
	expect(even.isSubsetOf(result)).toBe(true);
	expect(result.has(1)).toBe(true);
	expect(even.has(1)).toBe(false);
});

test('native Set operations can query or iterate UnicodeSet operands', () => {
	const letters = new UnicodeSet('AB');
	const native = new Set([65, 67, 68]);
	expect(native.intersection(letters)).toEqual(new Set([65]));
	expect(native.union(letters)).toEqual(new Set([65, 66, 67, 68]));
	expect(new Set([65]).isSubsetOf(letters)).toBe(true);
	expect([...letters.keys()]).toEqual([65, 66]);
	expect([...letters.values()]).toEqual([65, 66]);
});

test('construction distinguishes text, individual points, ranges and CSS', () => {
	expect(new UnicodeSet(65).equals(new UnicodeSet('A'))).toBe(true);
	expect(new UnicodeSet(0).has(0)).toBe(true);
	expect(new UnicodeSet().size).toBe(0);
	expect(new UnicodeSet('U+41').has(65)).toBe(false);
	expect(css.parse('U+41').has(65)).toBe(true);
	expect(new UnicodeSet([65, 90]).size).toBe(2);
	expect(new UnicodeSet([[65, 90]]).size).toBe(26);
	expect([...new UnicodeSet(new Uint32Array([90, 65, 90]))]).toEqual([65, 90]);
});

test('accepts mixed constructor inputs without requiring type narrowing', () => {
	const inputs: ConstructorParameters<typeof UnicodeSet>[0][] = [
		undefined,
		65,
		'AB',
		[[65, 67]],
	];
	expect(inputs.map((value) => new UnicodeSet(value).size)).toEqual([
		0, 1, 2, 3,
	]);
});

test('empty set', () => {
	const empty = css.parse(' ');
	expect(css.format(empty)).toBe('');
	expect(UnicodeSet.unionAll([]).equals(empty)).toBe(true);
	expect(css.format(empty.complement())).toBe('U+0000-10FFFF');
});

test('iterates a large interval lazily and handles lone surrogates', () => {
	const full = UnicodeSet.range(0, 0x10ffff);
	expect(full[Symbol.iterator]().next().value).toBe(0);
	expect(css.format(new UnicodeSet('😀\ud800😀'))).toBe('U+D800, U+1F600');
	expect(full.complement().size).toBe(0);
});

test('snapshots mutable ranges even if the iterator reuses them', () => {
	const pair: [number, number] = [65, 66];
	function* input() {
		yield pair;
		pair[0] = 70;
		pair[1] = 72;
		yield pair;
		yield 67;
	}
	const set = new UnicodeSet(input());
	pair[1] = 80;
	expect([...set.ranges()]).toEqual([
		[65, 67],
		[70, 72],
	]);
});

test('rejects invalid numbers rather than wrapping them', () => {
	const all = UnicodeSet.range(0, 0x10ffff);
	for (const point of [
		-1,
		0x110000,
		2 ** 32,
		Number.NaN,
		Number.POSITIVE_INFINITY,
		1.1,
	]) {
		expect(() => new UnicodeSet(point)).toThrow(RangeError);
		expect(() => new UnicodeSet([point])).toThrow(RangeError);
		expect(() => UnicodeSet.range(0, point)).toThrow(RangeError);
		expect(() => UnicodeSet.range(point, 0x10ffff)).toThrow(RangeError);
		expect(all.has(point)).toBe(false);
	}
	expect(() => UnicodeSet.range(9, 1)).toThrow(RangeError);
	// @ts-expect-error malformed input from JavaScript
	expect(() => new UnicodeSet([[1, 2, 3]])).toThrow(TypeError);
});

test('invalid CSS does not silently change coverage', () => {
	// @ts-expect-error JavaScript arrays must not be coerced into CSS lists
	expect(() => css.parse(['U+41', 'U+42'])).toThrow(TypeError);
	for (const token of [
		'41',
		'U+41 42',
		'U+41\u00a0',
		'U+1,',
		'U+1??2',
		'U+0-U+F',
		'U+?0',
		'U+0000000',
		'U+0??????',
		'U+',
		'U+1-2?',
	]) {
		expect(() => css.parse(token)).toThrow(SyntaxError);
	}
	for (const token of ['U+FF-0', 'U+110000', 'U+??????', 'U+0-FFFFFF']) {
		expect(() => css.parse(token)).toThrow(RangeError);
	}
});
