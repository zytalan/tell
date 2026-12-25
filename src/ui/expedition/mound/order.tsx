/** The order to a team, as a sentence of which every part can be another: how, how deep, who. */
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { How, MoundView, SquareNo, TeamView, View } from '../../../game/types.ts';
import { act } from '../play.ts';
import { orderOf, weeks } from '../teams.tsx';
import { layerName, layerOf, nameOf, squareName, upper } from '../words.tsx';
import { describe } from './plan.tsx';
import { adding, plan } from './state.ts';
import { strataOf } from './strata.ts';

function Choice({ on, pick, children }: { on: boolean; pick: () => void; children: ComponentChildren }) {
  return (
    <button type="button" role="radio" aria-checked={on} onClick={pick}>
      {children}
    </button>
  );
}

function Row({ name, radio, last, children }: { name: string; radio?: boolean; last?: boolean; children: ComponentChildren }) {
  return (
    <div class={`row${last ? ' send' : ''}`}>
      <span>{name}</span>
      <div {...(radio ? { role: 'radiogroup', 'aria-label': name } : {})}>{children}</div>
    </div>
  );
}

/** How far a team that waits has to go. In the first week everybody still sits at the house and goes where they are sent. */
function away(v: View, t: TeamView, m: MoundView): string {
  if (v.week === 0 || t.mound === undefined || t.mound < 0) return '';
  if (t.mound === m.id) return 'here';
  return `${weeks(v.country.roads[t.mound]![m.id]!)} from ${nameOf(v.mounds[t.mound]!)}`;
}

export function Order({ v, m, square }: { v: View; m: MoundView; square: SquareNo }) {
  const [why, setWhy] = useState('');
  const p = plan.value;
  const pit = m.pits.find((x) => x.square === square);
  const team = v.teams.find((t) => t.state !== 'waiting' && t.mound === m.id && t.square === square);
  const how: How = team?.how ?? p.how;
  const reached = pit ? (how === 'square' ? pit.whole : Math.max(pit.whole, pit.sounding)) : 0;
  const idle = v.teams.filter((t) => t.state === 'waiting');
  useEffect(() => setWhy(''), [square, m.id, v.week]);
  // What is already dug is no aim: another square, and the depth that was meant for the last one may lie in the air.
  useEffect(() => {
    const now = plan.peek();
    if (now.to.t === 'metres' && now.to.metres <= reached + 0.05) plan.value = { ...now, to: { t: 'ground' } };
  }, [square, reached]);

  if (v.season !== 'summer') return null;
  const below = strataOf(v, m).filter((id) => !pit?.contexts.some((c) => v.contexts[c]!.layer === id && v.contexts[c]!.bottom <= reached + 0.01));
  const change = (to: typeof p.to): void => {
    if (team) void act({ t: 'down', team: team.team, to }).then((o) => setWhy(o.ok ? '' : o.why));
    else plan.value = { ...p, to };
  };
  const to = team?.to ?? p.to;
  const send = (t: TeamView): void => {
    const what = how === 'walk' ? {} : { square, to: p.to, ...(p.then.length > 0 ? { then: [...p.then] } : {}) };
    void act({ t: 'send', team: t.team, mound: m.id, how, ...what }).then((o) => {
      setWhy(o.ok ? '' : o.why);
      if (o.ok) {
        plan.value = { ...p, then: [] };
        adding.value = false;
        // The button is gone with the order: whoever works with the keys goes on in the plan.
        document.querySelector<HTMLElement>('.plan')?.focus({ preventScroll: true });
      }
    });
  };
  const deep = to.t === 'metres' ? to.metres : Math.max(2, Math.ceil(reached) + 2);
  const done = pit?.ground && !team;
  return (
    <section class="order" aria-label="The order">
      <h2>{squareName(square, m.w)}</h2>
      <p class="quiet">{upper(describe(v, m, square, false))}.</p>
      {team ? (
        <p class="at-work">
          Team {team.team + 1} is here: {orderOf(v, team)}.
        </p>
      ) : (
        <Row name="How" radio>
          <Choice on={how === 'sounding'} pick={() => (plan.value = { ...p, how: 'sounding' })}>a sounding</Choice>
          <Choice on={how === 'square'} pick={() => (plan.value = { ...p, how: 'square' })}>the whole square</Choice>
          <Choice on={how === 'walk'} pick={() => (plan.value = { ...p, how: 'walk' })}>a walk over it</Choice>
        </Row>
      )}
      {how !== 'walk' && !(done && how === 'sounding') && (
        <Row name="Down to" radio>
          <Choice on={to.t === 'ground'} pick={() => change({ t: 'ground' })}>the ground</Choice>
          {below.length > 0 && (
            <label class={to.t === 'layer' ? 'on' : undefined}>
              layer{' '}
              <select value={to.t === 'layer' ? String(to.layer) : ''} onChange={(e) => e.currentTarget.value && change({ t: 'layer', layer: Number(e.currentTarget.value) })}>
                <option value="" disabled hidden>
                  …
                </option>
                {below.map((id) => (
                  <option key={id} value={String(id)}>
                    {layerName(layerOf(v, id)!)}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label class={to.t === 'metres' ? 'on' : undefined}>
            <input
              type="number"
              min={Math.ceil((reached + 0.25) * 2) / 2}
              step={0.5}
              value={to.t === 'metres' ? to.metres : ''}
              placeholder={deep.toFixed(1)}
              aria-label="Metres"
              onFocus={() => to.t !== 'metres' && !team && change({ t: 'metres', metres: deep })}
              onChange={(e) => {
                const x = Number(e.currentTarget.value);
                if (x > 0) change({ t: 'metres', metres: Math.round(x * 100) / 100 });
              }}
            />{' '}
            m
          </label>
        </Row>
      )}
      {!team && how !== 'walk' && !done && (
        <Row name="Then">
          <p>
            {p.then.length > 0 ? `${p.then.map((q) => squareName(q, m.w)).join(', ')}. ` : ''}
            <button type="button" class="quiet" aria-pressed={adding.value} onClick={() => (adding.value = !adding.value)}>
              {adding.value ? 'Point at the squares that come after it. Enough' : p.then.length > 0 ? 'More' : 'nothing. Add squares'}
            </button>
            {p.then.length > 0 && (
              <>
                {' '}
                <button type="button" class="quiet" onClick={() => (plan.value = { ...p, then: [] })}>
                  None
                </button>
              </>
            )}
          </p>
        </Row>
      )}
      {how === 'walk' && !team && <p class="quiet">A week with a drawing board. {m.walked === 0 ? 'It shows on the plan which walls can be told from above.' : `It has been done ${m.walked === 1 ? 'once' : m.walked === 2 ? 'twice' : 'three times'}.`}</p>}
      {done && how !== 'walk' && how === 'sounding' ? (
        <p class="quiet">There is nothing left to dig here.</p>
      ) : (
        !team && (
          <Row name="Send" last>
            {idle.length === 0 ? (
              <p class="quiet">All teams are at work.</p>
            ) : (
              idle.map((t) => (
                <button key={t.team} type="button" class="go" onClick={() => send(t)}>
                  team {t.team + 1}
                  {away(v, t, m) && away(v, t, m) !== 'here' && <small> {away(v, t, m)}</small>}
                </button>
              ))
            )}
          </Row>
        )
      )}
      {why && (
        <p class="refused" role="alert">
          {why}
        </p>
      )}
    </section>
  );
}
