import { render } from 'preact';
import { App } from './app.tsx';
import { listen } from './router.ts';
import { keepSettings } from './settings.ts';
import './style.css';

keepSettings();
listen();
render(<App />, document.getElementById('app')!);
