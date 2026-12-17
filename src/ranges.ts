import { unionBounds } from './algebra.js';

/** A pair of inclusive code points. `[65, 65]` represents one point, not an empty range. */
export type CodePointRange = readonly [start: number, end: number];

export const UNICODE_LIMIT = 0x110000;

/**
 * Sorted pairs of inclusive starts and exclusive ends, stored in a flat array.
 * For example, `[65, 68, 90, 91]` represents A–C and Z. Adjacent spans coalesce.
 */
export type Bounds = readonly number[];

export function isCodePoint(point: number): boolean {
	return inRange(point, 0, UNICODE_LIMIT);
}

function inRange(point: number, start: number, end: number): boolean {
	return Number.isInteger(point) && point >= start && point < end;
}

export function containsPoint(bounds: Bounds, point: number): boolean {
	if (
		bounds.length === 0 ||
		!inRange(point, bounds[0], bounds[bounds.length - 1])
	) {
		return false;
	}

	let low = 0;
	let high = bounds.length / 2 - 1;
	while (low <= high) {
		// Integer midpoint; Unicode has too few ranges to overflow 32 bits.
		const middle = (low + high) >>> 1;
		const start = bounds[2 * middle];
		const end = bounds[2 * middle + 1];
		if (point < start) {
			high = middle - 1;
		} else if (point >= end) {
			low = middle + 1;
		} else {
			return true;
		}
	}
	return false;
}

// Reject boxed strings across realms before calling their iterators.
export function rejectString(input: Iterable<unknown>): void {
	if (Array.isArray(input)) {
		return;
	}
	try {
		// Boxed strings always have their own length.
		if (!Object.hasOwn(input, 'length')) {
			return;
		}
		String.prototype.valueOf.call(input);
	} catch {
		// Other iterables can fail the brand check or refuse descriptor access.
		return;
	}
	throw new TypeError('Unexpected string');
}

// Append a half-open interval in start order, merging touching spans.
function append(bounds: number[], start: number, end: number) {
	const last = bounds.length - 1;
	if (last < 0 || start > bounds[last]) {
		bounds.push(start, end);
	} else if (end > bounds[last]) {
		bounds[last] = end;
	}
}

export function countPoints(bounds: Bounds): number {
	let size = 0;
	for (let i = 0; i < bounds.length; i += 2) {
		size += bounds[i + 1] - bounds[i];
	}
	return size;
}

export function textBounds(text: string): number[] {
	const distinct = new Set<number>();
	for (let index = 0; index < text.length; ) {
		const point = text.codePointAt(index) as number;
		distinct.add(point);
		// Supplementary code points use two UTF-16 units. Lone surrogates use one.
		index += point > 0xffff ? 2 : 1;
	}

	const bounds: number[] = [];
	for (const point of [...distinct].sort((a, b) => a - b)) {
		append(bounds, point, point + 1);
	}
	return bounds;
}

// Bound the pending sort, not the total input.
const BATCH_SIZE = 32_768;

/**
 * Compress ordered input immediately and buffer only out-of-order ranges.
 *
 * Initial bounds must not be shared with an existing set.
 */
export class RangeAccumulator {
	#bounds: number[];
	readonly #pending: [start: number, endExclusive: number][] = [];

	constructor(bounds: number[] = []) {
		this.#bounds = bounds;
	}

	add(start: number, end: number): void {
		const bounds = this.#bounds;
		if (bounds.length === 0 || start >= bounds[bounds.length - 2]) {
			append(bounds, start, end);
			return;
		}

		this.#pending.push([start, end]);
		if (this.#pending.length === BATCH_SIZE) {
			this.flush();
		}
	}

	merge(source: Bounds): void {
		// Merge a full sorted batch directly instead of sorting it again.
		if (source.length >= 2 * BATCH_SIZE) {
			this.#bounds = unionBounds(this.#bounds, source);
			return;
		}
		for (let i = 0; i < source.length; i += 2) {
			this.add(source[i], source[i + 1]);
		}
	}

	// Stop adding before sharing the returned bounds.
	flush(): number[] {
		if (this.#pending.length === 0) {
			return this.#bounds;
		}

		const batch: number[] = [];
		this.#pending.sort((a, b) => a[0] - b[0]);
		for (const pair of this.#pending) {
			append(batch, pair[0], pair[1]);
		}
		this.#pending.length = 0;
		this.#bounds = unionBounds(this.#bounds, batch);
		return this.#bounds;
	}
}

export function exclusiveEnd(start: number, end: number): number {
	if (!isCodePoint(start) || !isCodePoint(end) || start > end) {
		throw new RangeError('Invalid Unicode code point range');
	}
	return end + 1;
}

export function normalize(input: Iterable<number | CodePointRange>): number[] {
	const ranges = new RangeAccumulator();
	for (const item of input) {
		if (typeof item === 'number') {
			if (!isCodePoint(item)) {
				throw new RangeError('Invalid Unicode code point range');
			}
			ranges.add(item, item + 1);
		} else if (Array.isArray(item) && item.length === 2) {
			const start = item[0];
			ranges.add(start, exclusiveEnd(start, item[1]));
		} else {
			throw new TypeError('Expected a code point or range');
		}
	}
	return ranges.flush();
}
