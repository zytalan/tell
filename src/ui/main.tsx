import './frame.ts';
import { render } from 'preact';
import { App } from './app.tsx';
import { hereNow, listen, travel } from './router.ts';
import { keepSettings } from './settings.ts';
import './style.css';
import './tongues.css';
import './signs.css';
import './documents.css';

keepSettings();
listen();
render(<App />, document.getElementById('app')!);

/**
 * On claude.ai a new version of the page takes the place of the old one while somebody has it open. What was played is kept
 * by the browser; the old page only hands over where one was, and the new one goes on there.
 */
interface Handover {
  snapshot?(state: () => { at: string }): void;
  ready?(then: (was: { at?: unknown } | undefined) => void): void;
}
const hot = (window as { claude?: { hot?: Handover } }).claude?.hot;
hot?.snapshot?.(() => ({ at: hereNow() }));
hot?.ready?.((was) => {
  if (typeof was?.at === 'string' && was.at !== '' && hereNow() === '') travel(was.at);
});
