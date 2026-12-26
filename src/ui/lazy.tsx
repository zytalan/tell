/** A page whose code is loaded when somebody first goes there. */
import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';

export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | undefined;
  return function Later(props: P) {
    const [Page, set] = useState<{ of?: ComponentType<P> }>({ ...(ready ? { of: ready } : {}) });
    const [failed, fail] = useState(false);
    useEffect(() => {
      if (!ready) load().then((c) => set({ of: (ready = c) }), () => fail(true));
    }, []);
    if (Page.of) return <Page.of {...props} />;
    return failed ? (
      <main class="fetching">
        <p>This page could not be fetched.</p>
        <p>
          <a href="#/">Back to the beginning</a>
        </p>
      </main>
    ) : (
      <main class="fetching">
        <p class="waiting soon">The tools are being fetched.</p>
      </main>
    );
  };
}
