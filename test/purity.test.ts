import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

/** Folders whose code decides what world a seed makes. */
const PURE = ['kernel', 'planet', 'history', 'tongue', 'script', 'text', 'ruin', 'dig', 'desk', 'speaker', 'game'];

const FORBIDDEN: [RegExp, string][] = [
  [/\bMath\.(random|sin|cos|tan|asin|acos|atan|atan2|exp|expm1|log|log2|log10|log1p|pow|cbrt|hypot|sinh|cosh|tanh|asinh|acosh|atanh)\b/, 'engine-dependent Math function'],
  [/\bDate\b(?!\w)/, 'Date'],
  [/\bperformance\b/, 'performance'],
  [/\bcrypto\b/, 'crypto'],
  [/\*\*/, 'exponent operator'],
  [/\b(document|window|localStorage|HTMLElement)\b\s*\./, 'DOM'],
  [/\btoLocale|\bIntl\b|\blocaleCompare\b/, 'locale-dependent text'],
];

function files(dir: string): string[] {
  let out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out = out.concat(files(p));
    else if (/\.tsx?$/.test(n)) out.push(p);
  }
  return out;
}

/** Drop comments and string literals, which may mention anything. */
function code(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"|`(?:[^`\\]|\\.)*`/g, "''")
    .replace(/\/\/.*$/gm, '');
}

describe('simulation code', () => {
  const root = join(import.meta.dirname, '..', 'src');
  for (const mod of PURE) {
    let list: string[] = [];
    try {
      list = files(join(root, mod));
    } catch {
      continue;
    }
    if (list.length === 0) continue;
    it(`${mod} is deterministic by construction`, () => {
      const bad: string[] = [];
      for (const f of list) {
        const lines = code(readFileSync(f, 'utf8')).split('\n');
        lines.forEach((line, i) => {
          for (const [re, what] of FORBIDDEN) if (re.test(line)) bad.push(`${f}:${i + 1} ${what}: ${line.trim()}`);
        });
      }
      expect(bad).toEqual([]);
    });
  }
});
