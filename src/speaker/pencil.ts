/**
 * Their language in the letters of the other one. Nobody has ever written it, so everybody who does invents the spelling: with
 * what the school taught for another language, without tones, for which it had nothing, and not twice in quite the same way.
 */
import { Rng } from '../kernel/index.ts';
import { SEGMENTS, SEG_MASK, type Segment } from '../tongue/phon/index.ts';
import type { Form } from '../tongue/types.ts';

interface Habits {
  long: 'twice' | 'h' | 'as short';
  /** What stands for a high vowel: the letter, or the pair that the other language writes for a long one. */
  high: 'i u' | 'ee oo';
  rounded: 'oe' | 'eu' | 'o';
  dull: 'a' | 'e' | 'u';
  open: 'a' | 'ae' | 'e';
  catch_: '' | "'" | 'h';
  glide: 'i u' | 'y w';
  hard: 'k' | 'c';
  ch: 'ch' | 'tch';
  dj: 'j' | 'dj' | 'dg';
  ny: 'ny' | 'ni' | 'gn';
  nasal: boolean;
}

const vowel = (s: Segment | undefined): s is Extract<Segment, { kind: 'V' }> => s?.kind === 'V';

export class Pencil {
  private readonly habits: Habits;

  constructor(readonly key: string) {
    this.habits = this.draw(Rng.of('pencil', key));
  }

  private draw(r: Rng): Habits {
    return {
      long: r.fork('long').pick(['twice', 'twice', 'h', 'as short'] as const),
      high: r.fork('high').pick(['i u', 'ee oo'] as const),
      rounded: r.fork('rounded').pick(['oe', 'eu', 'o'] as const),
      dull: r.fork('dull').pick(['a', 'e', 'u'] as const),
      open: r.fork('open').pick(['a', 'ae', 'e'] as const),
      catch_: r.fork('catch').pick(['', "'", 'h'] as const),
      glide: r.fork('glide').pick(['i u', 'y w'] as const),
      hard: r.fork('hard').pick(['k', 'k', 'c'] as const),
      ch: r.fork('ch').pick(['ch', 'ch', 'tch'] as const),
      dj: r.fork('dj').pick(['j', 'dj', 'dg'] as const),
      ny: r.fork('ny').pick(['ny', 'ni', 'gn'] as const),
      nasal: r.fork('nasal').chance(0.6),
    };
  }

  /** `word` keeps apart two spellings of the same sounds: now and then one of the habits fails. */
  write(form: Form, word: string): string {
    const r = Rng.of('pencil', this.key, word);
    const other = this.draw(r.fork('otherwise'));
    const slips = r.fork('slips').chance(0.2) ? r.fork('which').pick(Object.keys(other) as (keyof Habits)[]) : undefined;
    const h: Habits = slips ? { ...this.habits, [slips]: other[slips] } : this.habits;
    const segs = [...form].map((c) => SEGMENTS[c.charCodeAt(0) & SEG_MASK]).filter((s): s is Segment => s !== undefined);
    let out = '';
    segs.forEach((s, i) => {
      const [before, after] = [segs[i - 1], segs[i + 1]];
      if (vowel(s)) {
        let v = s.plain;
        if (s.round && s.back === 0) v = h.rounded;
        else if (s.back === 1 && s.height > 0 && s.height < 6) v = h.dull;
        else if (s.height === 0 || s.plain === 'ae') v = s.back === 0 ? h.open : 'a';
        const pair = h.high === 'ee oo' && s.height === 6 && !(s.round && s.back === 0);
        if (pair && (s.long || h.long !== 'twice')) v = s.plain === 'u' ? 'oo' : 'ee';
        else if (s.long && h.long === 'twice' && v.length === 1) v += v;
        else if (s.long && h.long === 'h' && !vowel(after)) v += 'h';
        out += v;
        if (s.nasal && h.nasal && !(after?.kind === 'C' && after.manner === 'nasal')) out += 'n';
        return;
      }
      // A long consonant is two of them, unless its letters are a pair already.
      if (before === s && s.plain.length > 1) return;
      if (s.place === 'glottal' && s.manner === 'stop') {
        out += i > 0 && after ? h.catch_ : '';
        return;
      }
      let c = s.plain;
      if (c === 'y' || c === 'w') c = vowel(after) ? c : h.glide === 'i u' ? (c === 'y' ? 'i' : 'u') : c;
      else if (c === 'k' && h.hard === 'c' && !(vowel(after) && after.back === 0) && !(after?.kind === 'C' && after.plain === 'y')) c = 'c';
      else if (c === 'ch') c = i > 0 && vowel(before) ? h.ch : 'ch';
      else if (c === 'j') c = h.dj === 'dg' && (i === 0 || !vowel(after) || after.back !== 0) ? 'j' : h.dj;
      else if (c === 'ny') c = !vowel(after) ? 'ny' : h.ny === 'ni' && after.back === 0 && after.height > 4 ? 'n' : h.ny;
      out += c;
    });
    return out.replace(/(.)\1\1+/g, '$1$1');
  }
}
