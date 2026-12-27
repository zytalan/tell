import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

/*
 * On the development server the stylesheets of the expedition come with the expedition. In the built page all of them are
 * there at once, on every page. A rule for `.over` that was meant for the section through a mound has laid the last button of
 * the game under the header that way, and no picture taken while developing would have shown it.
 *
 * So a page's stylesheet may only speak of what is that page's own: each of its selectors needs one class that no component
 * of another folder gives to anything. What several pages use belongs into `expedition.css` or into `style.css`.
 */

const ui = join(import.meta.dirname, '..', 'src', 'ui');
const files = (end: string): string[] =>
  readdirSync(ui, { recursive: true })
    .map(String)
    .filter((f) => f.endsWith(end))
    .sort();
const text = (file: string): string => readFileSync(join(ui, file), 'utf8');

/**
 * The words in the strings of an expression that begins at `at`, up to where its brackets are closed again. Of a name with a
 * computed end (`s${type}`) the beginning counts as a word too: rather one too many than one too few.
 */
function wordsAt(src: string, at: number): string[] {
  let out = '';
  /** Reads the string that begins at i and gives the place behind it. A template may hold expressions, and these strings again. */
  const string = (i: number, counts: boolean): number => {
    const quote = src[i];
    for (i++; src[i] !== quote; i++) {
      if (src[i] === '\\') i++;
      else if (quote === '`' && src[i] === '$' && src[i + 1] === '{') {
        out += ' ';
        i = braces(i + 1) - 1;
      } else if (counts) out += src[i];
    }
    out += ' ';
    return i + 1;
  };
  const braces = (i: number): number => {
    // What something is compared with is no class.
    for (i++; src[i] !== '}'; ) i = /['"`]/.test(src[i]!) ? string(i, !/[=!]== $/.test(src.slice(i - 4, i))) : src[i] === '{' ? braces(i) : i + 1;
    return i + 1;
  };
  if (src[at] === '{') braces(at);
  else string(at, true);
  return out.split(/\s+/).filter((w) => /^[a-z][\w-]*$/i.test(w));
}

/** Which components give a class to anything. */
const users = new Map<string, Set<string>>();
for (const f of files('.tsx')) {
  const src = text(f);
  for (const m of src.matchAll(/\bclass(?:=|: )(?=["'`{])/g))
    for (const w of wordsAt(src, m.index + m[0].length)) {
      if (!users.has(w)) users.set(w, new Set());
      users.get(w)!.add(f);
    }
}

/** The selectors of a stylesheet, those within `@media` and its like as well, with the line in which they stand. */
function selectors(css: string): { line: number; selector: string }[] {
  const bare = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const out: { line: number; selector: string }[] = [];
  let [from, skip, depth] = [0, 0, 0];
  for (let i = 0; i < bare.length; i++) {
    if (bare[i] === '{') {
      depth++;
      const head = bare.slice(from, i);
      const named = /^\s*@(media|supports|container|layer)\b/.test(head);
      if (!skip && !named) {
        skip = depth;
        if (!/^\s*@/.test(head)) {
          let at = from;
          for (const s of head.split(/,(?![^(]*\))/)) {
            out.push({ line: bare.slice(0, at + s.search(/\S/)).split('\n').length, selector: s.trim().replace(/\s+/g, ' ') });
            at += s.length + 1;
          }
        }
      }
      from = i + 1;
    } else if (bare[i] === '}') {
      if (skip === depth) skip = 0;
      depth--;
      from = i + 1;
    } else if (bare[i] === ';') from = i + 1;
  }
  return out;
}

describe('stylesheets of the expedition', () => {
  const sheets = files('.css').filter((f) => f.startsWith('expedition/'));

  // The sheet that lies in `expedition/` itself is that of all its pages.
  it.each(sheets)('%s speaks only of its own page', (sheet) => {
    const page = dirname(sheet);
    const strays = selectors(text(sheet)).flatMap(({ line, selector }) => {
      // A state that the page itself has put on the root is its own as well.
      if (/^:root\[data-[^\]]+\]$/.test(selector)) return [];
      // What a selector excludes does not tie it to anything.
      const classes = [...selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '').matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]!);
      const elsewhere = classes.map((c) => [...(users.get(c) ?? [])].filter((f) => !f.startsWith(`${page}/`)));
      return classes.length > 0 && elsewhere.some((e) => e.length === 0) ? [] : [`${relative('.', join('src/ui', sheet))}:${line} ${selector}  (${[...new Set(elsewhere.flat())].join(', ') || 'no class at all'})`];
    });
    expect(strays).toEqual([]);
  });
});
