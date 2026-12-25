import { later } from './lazy.tsx';
import { Observatory } from './observatory/observatory.tsx';
import { address } from './router.ts';
import { Title } from './title.tsx';

/** Whoever only wants to look at the world does not load the tools for digging in it. */
const Expedition = later(() => import('./expedition/index.tsx').then((m) => m.Expedition));

export function App() {
  const a = address.value;
  if (a.page === 'observe') return <Observatory key={a.seed} seed={a.seed} />;
  if (a.page === 'dig') return <Expedition key={a.seed} at={a} />;
  return <Title />;
}
