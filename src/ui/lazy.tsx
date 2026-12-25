/** A page whose code is loaded when somebody first goes there. */
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | undefined;
  return function Later(props: P) {
    const [Page, set] = useState<{ of?: ComponentType<P> }>({ ...(ready ? { of: ready } : {}) });
    useEffect(() => {
      if (!ready) void load().then((c) => set({ of: (ready = c) }));
    }, []);
    return Page.of ? <Page.of {...props} /> : null;
  };
}
