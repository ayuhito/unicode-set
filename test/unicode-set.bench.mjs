import { UnicodeSet } from '@ayuhito/unicode-set';
import * as css from '@ayuhito/unicode-set/css';
import { test } from 'vitest';

const text = 'Latin 한글 日本語 🙂'.repeat(10_000);

// Each pair overlaps by one point and together covers a five-point block.
const ranges = Array.from({ length: 6_000 }, (_, i) => [i * 5, i * 5 + 2]);
const left = new UnicodeSet(ranges);
const right = new UnicodeSet(
	ranges.map(([start, end]) => [start + 2, end + 2]),
);
const descriptor = css.format(left);

test('construction', async ({ bench }) => {
	await bench(
		'140k code points from text',
		() => new UnicodeSet(text).size,
	).run();
	await bench('6k ranges', () => new UnicodeSet(ranges).size).run();
	await bench('6k CSS ranges', () => css.parse(descriptor).size).run();
});

test('set operations on two sets of 6k ranges', async ({ bench }) => {
	await bench('union', () => left.union(right).size).run();
	await bench('intersection', () => left.intersection(right).size).run();
	await bench('difference', () => left.difference(right).size).run();
});

test('100k membership queries', async ({ bench }) => {
	const native = new Set(left);
	const points = Uint32Array.from(
		{ length: 100_000 },
		(_, i) => (i * 7919) % 32_768,
	);

	function count(set) {
		let hits = 0;
		for (const point of points) {
			if (set.has(point)) {
				hits++;
			}
		}
		return hits;
	}

	await bench.compare(
		bench('UnicodeSet.has', () => count(left)),
		bench('Set.has', () => count(native)),
	);
});
