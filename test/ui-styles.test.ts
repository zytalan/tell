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

/** Which components give a class to anything, and to what: the tag, or nothing where another component stands there. */
const users = new Map<string, Set<string>>();
const tags = new Map<string, { file: string; tag: string | undefined }[]>();
for (const f of files('.tsx')) {
  const src = text(f);
  for (const m of src.matchAll(/\bclass(?:=|: )(?=["'`{])/g)) {
    const tag = [...src.slice(Math.max(0, m.index - 900), m.index).matchAll(/<([a-z]\w*)(?=[\s>])|<([A-Z]\w*)(?=[\s>])/g)].at(-1)?.[1];
    for (const w of wordsAt(src, m.index + m[0].length)) {
      if (!users.has(w)) users.set(w, new Set());
      users.get(w)!.add(f);
      if (!tags.has(w)) tags.set(w, []);
      tags.get(w)!.push({ file: f, tag });
    }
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

/** `:not(...)` ties a selector to nothing. */
const without = (selector: string): string => selector.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '');

describe('stylesheets of the expedition', () => {
  const sheets = files('.css').filter((f) => f.startsWith('expedition/'));

  // The sheet that lies in `expedition/` itself is that of all its pages.
  it.each(sheets)('%s speaks only of its own page', (sheet) => {
    const page = dirname(sheet);
    const strays = selectors(text(sheet)).flatMap(({ line, selector }) => {
      // A state that the page itself has put on the root is its own as well.
      if (/^:root\[data-[^\]]+\]$/.test(selector)) return [];
      // What a selector excludes does not tie it to anything.
      const classes = [...without(selector).matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]!);
      const elsewhere = classes.map((c) => [...(users.get(c) ?? [])].filter((f) => !f.startsWith(`${page}/`)));
      return classes.length > 0 && elsewhere.some((e) => e.length === 0) ? [] : [`${relative('.', join('src/ui', sheet))}:${line} ${selector}  (${[...new Set(elsewhere.flat())].join(', ') || 'no class at all'})`];
    });
    expect(strays).toEqual([]);
  });
});

/*
 * The other way round: the four sheets of the house lie under the pages of the expedition too. A plain `.heard`, meant for a word
 * with the mark of the voice behind it, has kept a whole section of the desk from breaking its lines, and `.under`, the words
 * beneath the globe, has hidden a number at the end of the game in narrow windows. So where every class of a rule is given to
 * something in the expedition as well, it has to be about a thing that both have and that is meant to look alike.
 */
describe('stylesheets that lie under every page', () => {
  /** Notation, lettering, small type; the object under the lamp and its copy; the voice; words of a language; what is on its way. */
  const ALIKE = new Set(['ipa', 'lettering', 'quiet', 'unseen', 'plate', 'handcopy', 'hear', 'heard', 'word', 'more', 'kinds', 'prologue', 'soon', 'late']);

  it.each(['style.css', 'tongues.css', 'signs.css', 'documents.css'])('%s says nothing about things that only bear the same name', (sheet) => {
    const strays = selectors(text(sheet)).flatMap(({ line, selector }) => {
      const steps = without(selector)
        .split(/[\s>+~]+/)
        .map((x) => ({ tag: /^[a-z][\w-]*/i.exec(x)?.[0], classes: [...x.matchAll(/\.([a-z][\w-]*)/gi)].map((m) => m[1]!) }))
        .filter((x) => x.classes.length > 0);
      const met = steps.map(({ tag, classes }) => classes.map((c) => (tags.get(c) ?? []).filter((u) => u.file.startsWith('expedition/') && (!tag || !u.tag || u.tag === tag))));
      if (steps.length === 0 || met.flat().some((m) => m.length === 0) || steps[0]!.classes.some((c) => ALIKE.has(c))) return [];
      return [`src/ui/${sheet}:${line} ${selector}  (${[...new Set(met.flat(2).map((u) => u.file))].join(', ')})`];
    });
    expect(strays).toEqual([]);
  });
});
