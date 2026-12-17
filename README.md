# 🔤 @ayuhito/unicode-set

A zero-dependency JavaScript library for working with Unicode code point sets, hexadecimal ranges, and CSS `unicode-range`.

## Installation

```sh
npm install @ayuhito/unicode-set
```

## Usage

### Unicode sets

`UnicodeSet` stores distinct code points as ranges. It accepts literal text, a single code point, or an iterable of points and inclusive ranges.

```typescript
import { UnicodeSet } from '@ayuhito/unicode-set';

const letters = new UnicodeSet('ABAC');

letters.size; // 3
letters.has(65); // true
[...letters]; // [65, 66, 67]
[...letters.ranges()]; // [[65, 67]]

new UnicodeSet([65, 90]); // Two points: A and Z
new UnicodeSet([[65, 90]]); // One range: A through Z
UnicodeSet.range(65, 90); // The same range
```

A single visible character can contain several code points. For example, `'é'` contains one, while `'e\u0301'` contains two. Call `text.normalize()` before passing in the string if you want to treat them alike.

#### Set operations

Operations return new sets without modifying the originals.

```typescript
import { UnicodeSet } from '@ayuhito/unicode-set';

const a = new UnicodeSet('ABC');
const b = new UnicodeSet('BCD');

a.union(b); // A, B, C, D
a.intersection(b); // B, C
a.difference(b); // A
a.symmetricDifference(b); // A, D
a.complement(); // All Unicode code points except A, B, C

const all = UnicodeSet.unionAll([a, b, new UnicodeSet('EF')]);
all.size; // 6
```

#### Set comparisons

```typescript
import { UnicodeSet } from '@ayuhito/unicode-set';

const alphabet = UnicodeSet.range(65, 90);
const vowels = new UnicodeSet('AEIOU');

alphabet.isSupersetOf(vowels); // true
vowels.isSubsetOf(alphabet); // true
vowels.isDisjointFrom(alphabet); // false
vowels.equals(new UnicodeSet('UOIEA')); // true
```

### Hexadecimal helpers

`@ayuhito/unicode-set/hex` converts individual code points and ranges to and from hexadecimal strings. Use one to six digits without a prefix. Output is uppercase and unpadded.

```typescript
import * as hex from '@ayuhito/unicode-set/hex';

hex.parse('0041'); // 65
hex.format(65); // '41'
hex.format(65).padStart(4, '0'); // '0041'

const letters = hex.parseRanges([
	['42', '5a'],
	['0041', '43'],
]);

hex.formatRanges(letters); // [['41', '5A']]
```

### CSS helpers

`@ayuhito/unicode-set/css` converts between a `UnicodeSet` and a CSS `unicode-range` value. Pass just the value, without the property name or semicolon. Each trailing `?` stands for one hexadecimal digit.

```typescript
import * as css from '@ayuhito/unicode-set/css';

const coverage = css.parse('U+41, U+42-5A, U+1F6??');

coverage.has(0x1f600); // true
css.format(coverage); // 'U+0041-005A, U+1F600-1F6FF'
```

> [!IMPORTANT]
> `css.format()` returns an empty string for an empty set. If no characters should match, skip the entire `@font-face` rule. Omitting only `unicode-range` allows all code points.

## API Reference

[UnicodeSet](https://github.com/ayuhito/unicode-set/blob/main/src/set.ts) · [Hexadecimal](https://github.com/ayuhito/unicode-set/blob/main/src/hex.ts) · [CSS](https://github.com/ayuhito/unicode-set/blob/main/src/css.ts)
