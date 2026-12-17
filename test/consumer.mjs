import { UnicodeSet } from 'uniset';

export const count = (text) => new UnicodeSet(text).size;
