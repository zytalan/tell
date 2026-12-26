import './frame.ts';
import { render } from 'preact';
import { App } from './app.tsx';
import { listen } from './router.ts';
import { keepSettings } from './settings.ts';
import './style.css';
import './tongues.css';
import './signs.css';
import './documents.css';

keepSettings();
listen();
render(<App />, document.getElementById('app')!);
