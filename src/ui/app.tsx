import { Observatory } from './observatory/observatory.tsx';
import { address } from './router.ts';
import { Title } from './title.tsx';

export function App() {
  const a = address.value;
  if (a.page === 'observe') return <Observatory key={a.seed} seed={a.seed} />;
  return <Title />;
}
