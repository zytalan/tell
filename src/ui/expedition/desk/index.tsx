/**
 * The desk, as a plain working page: the student, the signs with their values, the texts. It will be replaced by the real desk;
 * everything one needs to play on is here.
 */
import { useEffect, useMemo, useState } from 'preact/hooks';
import type { SpecimenId, Text, TypeId, Value } from '../../../desk/types.ts';
import type { DeskView, ScriptView, StudentTask, View } from '../../../game/types.ts';
import { toPath } from '../../../script/draw.ts';
import type { PlaceProps } from '../index.tsx';
import { Photograph } from '../photograph.tsx';
import { act, busy, desk, lookAtDesk, wish } from '../play.ts';
import { count, pieceName, taken, upper } from '../words.tsx';
import '../pages.css';

const TASKS: [StudentTask, string][] = [
  ['counts', 'count the signs'], ['kind', 'say what kind of script it is'], ['numbers', 'look for numbers'], ['endings', 'look for endings'], ['grid', 'lay the signs in a grid'],
  ['names', 'look for names'], ['edges', 'try which edges fit'], ['where', 'say where to dig next'], ['try', 'try to read it'],
];

export function said(v: Value | undefined): string {
  if (!v) return '';
  switch (v.t) {
    case 'sound':
      return taken(v.form);
    case 'word':
      return v.means;
    case 'class':
      return `(${v.field})`;
    case 'num':
      return String(v.n);
    case 'divider':
      return '|';
  }
}

function Sign({ d, of, size = 26 }: { d: DeskView; of: SpecimenId; size?: number }) {
  const { glyph } = d.evidence.specimens[of]!;
  return (
    <svg class="sign" width={Math.max(6, glyph.width * size)} height={size} viewBox={`-3 -3 ${glyph.width * 100 + 6} 106`} aria-hidden="true">
      <path d={toPath(glyph, 100)} />
    </svg>
  );
}

export function Desk({ v }: PlaceProps) {
  const d = desk.value;
  const [chosen, setChosen] = useState(0);
  const [why, setWhy] = useState('');
  useEffect(() => void lookAtDesk().catch((e: unknown) => setWhy(String(e))), [v]);
  if (!d) return <main class="page plain">{why || 'The signs are being sorted.'}</main>;
  const script = d.scripts[Math.min(chosen, d.scripts.length - 1)];
  return (
    <main class="page plain">
      <h1>The desk</h1>
      <p>
        {upper(count(v.pieces.filter((p) => p.onDesk).length, 'piece'))} with writing on them, in {count(d.scripts.length, 'script')}.
      </p>
      {d.scripts.length > 1 && (
        <p class="choices" role="radiogroup" aria-label="Script">
          {d.scripts.map((s, i) => (
            <button key={s.script} type="button" role="radio" aria-checked={s === script} onClick={() => setChosen(i)}>
              Script {s.name}, {count(s.texts.length, 'text')}
            </button>
          ))}
        </p>
      )}
      <Student v={v} script={script} />
      {script && <Signs d={d} s={script} />}
      {script && <Texts v={v} d={d} s={script} />}
    </main>
  );
}

function Student({ v, script }: { v: View; script: ScriptView | undefined }) {
  const [why, setWhy] = useState('');
  const [at, setAt] = useState('');
  const may = v.may.student;
  const ask = async (task: StudentTask, what: string): Promise<void> => {
    setWhy('');
    setAt(what);
    const n = script?.script ?? 0;
    const found = task === 'try' ? await wish('study', { script: n }) : undefined;
    const o = await act({ t: 'student', task, script: n, ...(found ? { found } : {}) });
    setAt('');
    if (!o.ok) setWhy(o.why);
  };
  return (
    <section>
      <h2>The student</h2>
      {may === true ? (
        <p>
          {at ? (
            <>Is at work: {at}.</>
          ) : (
            <>
              {v.student.free > 0 ? `Has time for ${count(v.student.free, 'piece')} of work this autumn, and could` : 'What more is asked costs a team-week next summer. Could'}{' '}
              {TASKS.map(([task, what], i) => (
                <span key={task}>
                  {i > 0 && (i === TASKS.length - 1 ? ' or ' : ', ')}
                  <button type="button" class="link" disabled={busy.value} onClick={() => void ask(task, what)}>
                    {what}
                  </button>
                </span>
              ))}
              .
            </>
          )}
        </p>
      ) : (
        <p class="quiet">{may}</p>
      )}
      {why && <p class="refused">{why}</p>}
      <ol class="reports">
        {[...v.student.done].reverse().map((r) => (
          <li key={r.id}>
            <p>{r.what}</p>
            <ul class="quiet">
              {r.why.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </ul>
            <p class="quiet">
              {r.sure >= 0.8 ? 'Quite sure.' : r.sure >= 0.5 ? 'Thinks so.' : r.sure >= 0.25 ? 'Not sure.' : 'A guess.'}{' '}
              {r.found && r.found.values.length + r.found.equations.length > 0 && (
                <button type="button" class="link" onClick={() => void act({ t: 'jot', report: r.id }).then((o) => setWhy(o.ok ? '' : o.why))}>
                  Put it into the notebook in pencil
                </button>
              )}
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Signs({ d, s }: { d: DeskView; s: ScriptView }) {
  const [why, setWhy] = useState('');
  const values = useMemo(() => new Map(d.values.map((x) => [x.type, x])), [d]);
  const mine = d.signs.types.filter((t) => t.script === s.script && t.members.length > 0).sort((a, b) => b.members.length - a.members.length);
  const set = (type: TypeId, text: string): void => {
    const x = text.trim();
    const value: Value | undefined = x === '' ? undefined : /^\d+$/.test(x) ? { t: 'num', n: Number(x) } : x === '|' ? { t: 'divider' } : { t: 'sound', form: x };
    void act({ t: 'value', type, ...(value ? { value } : {}) }).then((o) => setWhy(o.ok ? '' : o.why));
  };
  return (
    <section>
      <h2>
        Signs of script {s.name} <small>{mine.length}</small>
      </h2>
      <p class="quiet">What stands beside a sign is what it says: a sound, a number, or | where words end.</p>
      {why && <p class="refused">{why}</p>}
      <ul class="sign-list">
        {mine.map((t) => {
          const x = values.get(t.id);
          return (
            <li key={t.id}>
              <Sign d={d} of={t.best} size={34} />
              <small>{t.members.length}</small>
              <input key={said(x?.value)} class={x?.hand === 'pencil' ? 'pencil' : undefined} aria-label={`Value of ${t.name}`} defaultValue={x && (x.value.t === 'sound' ? x.value.form : said(x.value))} onChange={(e) => set(t.id, e.currentTarget.value)} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A text as far as the notebook reads it, and its signs. */
export function Reading({ d, of }: { d: DeskView; of: Text }) {
  const values = useMemo(() => new Map(d.values.map((x) => [x.type, x.value])), [d]);
  return (
    <>
      <p class="line-of-signs">
        {of.words.map((w, i) => (
          <span key={i}>
            {w.signs.map((x) => (
              <Sign key={x} d={d} of={x} size={22} />
            ))}
          </span>
        ))}
      </p>
      <p class="as-read">
        {of.words
          .map((w) => w.types.map((t) => said(values.get(t)) || '·').join(w.types.every((t) => values.get(t)?.t === 'sound') ? '' : '-'))
          .join(' ')}
      </p>
    </>
  );
}

const FEW = 12;

function Texts({ v, d, s }: { v: View; d: DeskView; s: ScriptView }) {
  const [all, setAll] = useState(false);
  const shown = all ? s.texts : s.texts.slice(0, FEW);
  return (
    <section>
      <h2>
        Texts <small>{s.texts.length}</small>
      </h2>
      <ul class="texts">
        {shown.map((t) => (
          <li key={`${t.piece}/${t.block}`}>
            <Photograph piece={v.pieces[t.piece]!} />
            <div>
              <p class="quiet">
                {t.piece + 1}. {pieceName(v.pieces[t.piece]!)}
              </p>
              <Reading d={d} of={t} />
            </div>
          </li>
        ))}
      </ul>
      {!all && s.texts.length > FEW && (
        <button type="button" class="link" onClick={() => setAll(true)}>
          {s.texts.length - FEW} more
        </button>
      )}
    </section>
  );
}
