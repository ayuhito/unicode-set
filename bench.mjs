import { UnicodeSet } from 'uniset';
import * as css from 'uniset/css';

// Repeatable synthetic fixtures. Report the median after warmup, not a CI threshold.
const WARMUP_RUNS = 2;
const SAMPLE_RUNS = 9;
function bench(name, iterations, fn) {
	let checksum = 0;
	const samples = [];
	for (let run = 0; run < WARMUP_RUNS + SAMPLE_RUNS; run++) {
		const start = performance.now();
		for (let i = 0; i < iterations; i++) {
			checksum += fn();
		}
		if (run >= WARMUP_RUNS) {
			const elapsedMicros = (performance.now() - start) * 1000;
			samples.push(elapsedMicros / iterations);
		}
	}
	if (!checksum) {
		throw new Error(name);
	}
	samples.sort((a, b) => a - b);
	const median = samples[Math.floor(samples.length / 2)];
	console.log(name.padEnd(34), median.toFixed(2), 'µs/op');
}

const text = 'Latin 한글 日本語 🙂'.repeat(10_000);

// Three points per five-point block. Shifting by two makes each pair
// overlap at exactly one point, so the union spans the entire block.
const ranges = Array.from({ length: 6_000 }, (_, i) => [i * 5, i * 5 + 2]);
const left = new UnicodeSet(ranges);
const right = new UnicodeSet(
	ranges.map(([start, end]) => [start + 2, end + 2]),
);
const descriptor = css.format(left);

// A stride coprime to the power-of-two domain visits every point before
// repeating. Each lookup implementation gets the same mix of hits and misses.
const points = Uint32Array.from(
	{ length: 100_000 },
	(_, i) => (i * 7919) % 32_768,
);
const native = new Set(left);

function count(predicate) {
	let hits = 0;
	for (const point of points) {
		if (predicate(point)) {
			hits++;
		}
	}
	return hits;
}

bench('from text (140k code points)', 10, () => new UnicodeSet(text).size);
bench('from 6k ranges', 150, () => new UnicodeSet(ranges).size);
bench('parse 6k CSS ranges', 25, () => css.parse(descriptor).size);
bench('union 6k + 6k ranges', 150, () => left.union(right).size);
bench('intersection 6k + 6k ranges', 150, () => left.intersection(right).size);
bench('difference 6k + 6k ranges', 150, () => left.difference(right).size);
bench('100k queries: has', 10, () => count((point) => left.has(point)));
bench('100k queries: native Set.has', 10, () =>
	count((point) => native.has(point)),
);
