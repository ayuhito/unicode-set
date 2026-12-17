import { UnicodeSet } from '@ayuhito/unicode-set';

export const count = (text) => new UnicodeSet(text).size;
