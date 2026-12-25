/** The end: first the answers; then a book of a few openings, in which what was lies beside what was believed. */
import { useEffect, useState } from 'preact/hooks';
import type { Reveal, View } from '../../../game/types.ts';
import type { PlaceProps } from '../index.tsx';
import { wish } from '../play.ts';
import { Answers } from './answers.tsx';
import { Openings } from './openings.tsx';
import './end.css';

export function End({ v, at }: PlaceProps) {
  return v.season === 'over' ? <Revealed v={v} at={Number(at.thing?.[0] ?? 1) - 1} /> : <Answers v={v} />;
}

function Revealed({ v, at }: { v: View; at: number }) {
  const [r, setR] = useState<Reveal | undefined>();
  const [why, setWhy] = useState('');
  useEffect(() => void wish('reveal', {}).then(setR, (e: unknown) => setWhy(String(e))), []);
  if (!r)
    return (
      <main class="openings">
        <p class="waits">{why || 'The sheets are laid beside each other.'}</p>
      </main>
    );
  return <Openings v={v} r={r} at={at} />;
}
