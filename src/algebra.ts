import type { Bounds } from './ranges.js';

export function isSubsetOf(subset: Bounds, superset: Bounds): boolean {
	let candidate = 0;
	for (let i = 0; i < subset.length; i += 2) {
		const start = subset[i];
		const end = subset[i + 1];
		// Adjacent spans are merged, so one candidate must cover the whole range.
		while (candidate < superset.length && superset[candidate + 1] <= start) {
			candidate += 2;
		}
		if (
			candidate === superset.length ||
			superset[candidate] > start ||
			superset[candidate + 1] < end
		) {
			return false;
		}
	}
	return true;
}

export function isDisjointFrom(left: Bounds, right: Bounds): boolean {
	let i = 0;
	let j = 0;
	while (i < left.length && j < right.length) {
		if (left[i + 1] <= right[j]) {
			i += 2;
		} else if (right[j + 1] <= left[i]) {
			j += 2;
		} else {
			return false;
		}
	}
	return true;
}

export function unionBounds(left: Bounds, right: Bounds): number[] {
	return combine(left, right, (a, b) => a || b);
}

/** Emit a boundary only when the result changes membership. */
export function combine(
	left: Bounds,
	right: Bounds,
	include: (inLeft: boolean, inRight: boolean) => boolean,
): number[] {
	// Evaluate once per state: neither, left only, right only, both.
	const leftOnly = include(true, false);
	const rightOnly = include(false, true);
	const membership = [false, leftOnly, rightOnly, include(true, true)];

	const result: number[] = [];
	let i = 0;
	let j = 0;
	let inside = false;
	while (i < left.length && j < right.length) {
		const next = Math.min(left[i], right[j]);
		// Process ties together: touching ranges must not leave a gap.
		if (left[i] === next) {
			i++;
		}
		if (right[j] === next) {
			j++;
		}

		// Odd counts mean we're inside. The left set contributes 1 to
		// the table index and the right contributes 2, so both select 3.
		const leftIndex = i & 1;
		const rightIndex = (j & 1) << 1;
		const keep = membership[leftIndex + rightIndex];
		if (keep !== inside) {
			result.push(next);
		}
		inside = keep;
	}

	// Copy the tail only when the remaining set alone qualifies.
	if (leftOnly) {
		while (i < left.length) {
			result.push(left[i++]);
		}
	}
	if (rightOnly) {
		while (j < right.length) {
			result.push(right[j++]);
		}
	}
	return result;
}
