/**
 * What a pointer shows by lying still, a finger shows by touching: the title of a thing that does nothing itself when it is touched
 * stands over it for a while. What does something shows what it does.
 */
import { useEffect, useRef, useState } from 'preact/hooks';

interface Said {
  text: string;
  x: number;
  y: number;
  under: boolean;
}

/** As long as one needs to read it, and never less than this. */
const STAYS = 2200;

export function Label() {
  const [said, setSaid] = useState<Said | undefined>();
  const gone = useRef(0);
  useEffect(() => {
    const away = (): void => {
      clearTimeout(gone.current);
      setSaid(undefined);
    };
    const touched = (e: MouseEvent): void => {
      if ((e as PointerEvent).pointerType !== 'touch') return;
      const el = (e.target as Element).closest('[title]');
      const text = el?.getAttribute('title');
      if (!el || !text || text === el.textContent?.trim() || (e.target as Element).closest('button, a, input, select, label, [role="button"]')) return;
      const r = el.getBoundingClientRect();
      const under = r.top < 120;
      setSaid({ text, x: r.left + r.width / 2, y: under ? r.bottom : r.top, under });
      clearTimeout(gone.current);
      gone.current = window.setTimeout(away, STAYS + 50 * text.length);
    };
    const key = (e: KeyboardEvent): void => void (e.key === 'Escape' && away());
    window.addEventListener('pointerdown', away, true);
    window.addEventListener('scroll', away, { capture: true, passive: true });
    window.addEventListener('click', touched);
    window.addEventListener('hashchange', away);
    window.addEventListener('keydown', key);
    return () => {
      window.removeEventListener('pointerdown', away, true);
      window.removeEventListener('scroll', away, true);
      window.removeEventListener('click', touched);
      window.removeEventListener('hashchange', away);
      window.removeEventListener('keydown', key);
      clearTimeout(gone.current);
    };
  }, []);
  if (!said) return null;
  // Its middle stands over the middle of the thing as far as the edges of the window allow.
  return (
    <p class={`label${said.under ? ' under' : ''}`} role="status" style={{ '--x': `${said.x}px`, top: `${said.y}px` }}>
      <span>{said.text}</span>
    </p>
  );
}
