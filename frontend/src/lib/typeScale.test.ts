import { expect, test } from 'vitest';

const files = import.meta.glob('../**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SIZES = ['sm', 'base', 'lg', '2xl', '3xl', '4xl', '6xl'];

test('every page uses the same seven text sizes', () => {
  const used = Object.values(files).flatMap((t) => [...t.matchAll(/\btext-(\[[\d.]+(?:px|rem)\]|xs|sm|base|lg|\d?xl)(?![\w-])/g)].map((m) => m[1]));
  expect(used.length).toBeGreaterThan(300);
  expect([...new Set(used)].filter((s) => !SIZES.includes(s))).toEqual([]);
});
