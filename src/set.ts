import { combine, isDisjointFrom, isSubsetOf, unionBounds } from './algebra.js';
import {
	type Bounds,
	type CodePointRange,
	containsPoint,
	countPoints,
	exclusiveEnd,
	isCodePoint,
	normalize,
	RangeAccumulator,
	rejectString,
	textBounds,
	UNICODE_LIMIT,
} from './ranges.js';

/**
 * An immutable collection of distinct Unicode code points, ordered by value.
 *
 * Strings are literal text. No normalization or grapheme segmentation is
 * performed. Lone surrogates and variation selectors are preserved.
 * Set operations return new sets and never modify their inputs.
 *
 * @example
 * ```typescript
 * import { UnicodeSet } from '@ayuhito/unicode-set';
 *
 * const ascii = UnicodeSet.range(0, 127);
 * const missing = new UnicodeSet('Café').difference(ascii);
 * [...missing]; // [233]
 * ```
 */
export class UnicodeSet {
	#bounds: Bounds;
	#size?: number;

	/**
	 * Create a set from literal text, a code point, or a finite iterable of
	 * points and inclusive ranges. Overlapping and adjacent ranges merge.
	 *
	 * @param input - Omit for an empty set. Strings are text, not CSS or hex.
	 * @throws TypeError - An item is neither a number nor a pair.
	 * @throws RangeError - A point is invalid or a range is reversed.
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * new UnicodeSet([65, 90]).size; // 2 (A and Z)
	 * new UnicodeSet([[65, 90]]).size; // 26 (A through Z)
	 * ```
	 */
	constructor(input?: string | number | Iterable<number | CodePointRange>) {
		if (input && typeof input === 'object' && #bounds in input) {
			this.#bounds = input.#bounds;
		} else if (typeof input === 'string') {
			this.#bounds = textBounds(input);
		} else if (typeof input === 'number') {
			if (!isCodePoint(input)) {
				throw new RangeError('Invalid Unicode code point');
			}
			this.#bounds = [input, input + 1];
		} else {
			this.#bounds = input === undefined ? [] : normalize(input);
		}
	}

	/** Wrap already normalized bounds. No caller may mutate them afterward. */
	static #fromBounds(bounds: Bounds) {
		const set = new UnicodeSet();
		set.#bounds = bounds;
		return set;
	}

	/**
	 * Create a set of consecutive code points.
	 *
	 * @param start - First code point, inclusive
	 * @param end - Last code point, inclusive
	 * @returns A new set containing both endpoints and all points between them
	 * @throws RangeError - An endpoint is invalid or `start` exceeds `end`.
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const digits = UnicodeSet.range(0x30, 0x39);
	 * digits.size; // 10
	 * ```
	 */
	static range(start: number, end: number): UnicodeSet {
		return UnicodeSet.#fromBounds([start, exclusiveEnd(start, end)]);
	}

	/**
	 * Combine multiple sets without expanding their ranges.
	 *
	 * The entire input is read synchronously. Limit the number of ranges
	 * before processing untrusted data, even when many ranges overlap.
	 *
	 * @param sets - A finite iterable of UnicodeSets
	 * @returns A new set containing every point in the input, or an empty set if no sets were supplied
	 * @throws TypeError - The input is a string or yields a non-UnicodeSet.
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const fonts = [new UnicodeSet('AB'), new UnicodeSet('BC')];
	 * const coverage = UnicodeSet.unionAll(fonts);
	 * [...coverage]; // [65, 66, 67]
	 * ```
	 */
	static unionAll(sets: Iterable<UnicodeSet>): UnicodeSet {
		rejectString(sets);

		// Only the merged array is safe to mutate.
		let first: Bounds | undefined;
		let ranges: RangeAccumulator | undefined;
		for (const set of sets) {
			const source = set.#bounds;
			if (ranges) {
				ranges.merge(source);
			} else if (first) {
				ranges = new RangeAccumulator(unionBounds(first, source));
			} else {
				first = source;
			}
		}
		return UnicodeSet.#fromBounds(ranges?.flush() ?? first ?? []);
	}

	/** Number of distinct code points, not ranges or UTF-16 code units. */
	get size(): number {
		this.#size ??= countPoints(this.#bounds);
		return this.#size;
	}

	/**
	 * Check whether a code point belongs to this set.
	 *
	 * @param point - Numeric code point to look up
	 * @returns `true` if the point is present, or `false` for missing or invalid points
	 */
	has(point: number): boolean {
		return containsPoint(this.#bounds, point);
	}

	/**
	 * Compare two sets regardless of input order.
	 *
	 * @param other - The set to compare against
	 * @returns `true` if both sets contain exactly the same points
	 */
	equals(other: UnicodeSet): boolean {
		const bounds = other.#bounds;
		return (
			this.#bounds.length === bounds.length &&
			this.#bounds.every((point, i) => point === bounds[i])
		);
	}

	/**
	 * Check whether this set is contained in another.
	 *
	 * @param other - The set to compare against
	 * @returns `true` if every point in this set appears in `other`
	 */
	isSubsetOf(other: UnicodeSet): boolean {
		return isSubsetOf(this.#bounds, other.#bounds);
	}

	/**
	 * Check whether this set contains another.
	 *
	 * @param other - The set to compare against
	 * @returns `true` if every point in `other` appears in this set
	 */
	isSupersetOf(other: UnicodeSet): boolean {
		return isSubsetOf(other.#bounds, this.#bounds);
	}

	/**
	 * Check whether two sets have no points in common.
	 *
	 * @param other - The set to compare against
	 * @returns `true` if the sets share no points
	 */
	isDisjointFrom(other: UnicodeSet): boolean {
		return isDisjointFrom(this.#bounds, other.#bounds);
	}

	/**
	 * Combine two sets.
	 *
	 * @param other - The set to combine with this set
	 * @returns A new set containing points in either set or both
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const left = new UnicodeSet('AB');
	 * const right = new UnicodeSet('BC');
	 * [...left.union(right)]; // [65, 66, 67]
	 * ```
	 */
	union(other: UnicodeSet): UnicodeSet {
		return UnicodeSet.#fromBounds(unionBounds(this.#bounds, other.#bounds));
	}

	/**
	 * Find the points shared by two sets.
	 *
	 * @param other - The set to combine with this set
	 * @returns A new set containing only points present in both sets
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const left = new UnicodeSet('AB');
	 * const right = new UnicodeSet('BC');
	 * [...left.intersection(right)]; // [66]
	 * ```
	 */
	intersection(other: UnicodeSet): UnicodeSet {
		return UnicodeSet.#fromBounds(
			combine(this.#bounds, other.#bounds, (a, b) => a && b),
		);
	}

	/**
	 * Remove the points covered by another set.
	 *
	 * @param other - The set to combine with this set
	 * @returns A new set containing points in this set but not in `other`
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const left = new UnicodeSet('AB');
	 * const right = new UnicodeSet('BC');
	 * [...left.difference(right)]; // [65]
	 * ```
	 */
	difference(other: UnicodeSet): UnicodeSet {
		return UnicodeSet.#fromBounds(
			combine(this.#bounds, other.#bounds, (a, b) => a && !b),
		);
	}

	/**
	 * Find points that belong to just one set.
	 *
	 * @param other - The set to combine with this set
	 * @returns A new set containing points present in exactly one set
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const left = new UnicodeSet('AB');
	 * const right = new UnicodeSet('BC');
	 * [...left.symmetricDifference(right)]; // [65, 67]
	 * ```
	 */
	symmetricDifference(other: UnicodeSet): UnicodeSet {
		return UnicodeSet.#fromBounds(
			combine(this.#bounds, other.#bounds, (a, b) => a !== b),
		);
	}

	/**
	 * Invert membership across the entire Unicode range.
	 *
	 * @returns A new set of all points from U+0000 through U+10FFFF absent from this set
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * // Exclude surrogates to get all Unicode scalar values.
	 * const scalars = UnicodeSet.range(0xd800, 0xdfff).complement();
	 * ```
	 */
	complement(): UnicodeSet {
		// Inverting every range only changes the two outer boundaries.
		const bounds = this.#bounds.slice();
		if (bounds[0] === 0) {
			bounds.shift();
		} else {
			bounds.unshift(0);
		}
		if (bounds.at(-1) === UNICODE_LIMIT) {
			bounds.pop();
		} else {
			bounds.push(UNICODE_LIMIT);
		}
		return UnicodeSet.#fromBounds(bounds);
	}

	/**
	 * Iterate over merged ranges without expanding individual points.
	 *
	 * @returns An iterator of inclusive {@link CodePointRange} pairs in ascending order
	 *
	 * @example
	 * ```typescript
	 * import { UnicodeSet } from '@ayuhito/unicode-set';
	 *
	 * const letters = new UnicodeSet('ABCXYZ');
	 * [...letters.ranges()]; // [[65, 67], [88, 90]]
	 * ```
	 */
	*ranges(): Generator<CodePointRange> {
		for (let i = 0; i < this.#bounds.length; i += 2) {
			yield [this.#bounds[i], this.#bounds[i + 1] - 1];
		}
	}

	/**
	 * Iterate over individual code points. Use {@link UnicodeSet.ranges} for whole intervals.
	 *
	 * @returns An iterator that yields each point once, in ascending order
	 */
	*values(): Generator<number> {
		const bounds = this.#bounds;
		for (let i = 0; i < bounds.length; i += 2) {
			for (let point = bounds[i]; point < bounds[i + 1]; point++) {
				yield point;
			}
		}
	}

	/**
	 * Support native JavaScript Set operations that accept a set-like argument.
	 *
	 * @returns The same iterator as {@link UnicodeSet.values}
	 */
	keys(): Generator<number> {
		return this.values();
	}

	/**
	 * Iterate over the set using `for...of` or spread syntax.
	 *
	 * @returns An iterator over code points in ascending order
	 */
	[Symbol.iterator](): Generator<number> {
		return this.values();
	}
}
