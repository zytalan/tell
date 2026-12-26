/**
 * A page in a frame that was given no origin of its own (`<iframe sandbox="allow-scripts">`), or one opened straight from
 * a disk, may not start a worker from a file. The files of the workers are therefore built so that a page can load them as
 * scripts too (`either` in vite.config.ts). There they do nothing but leave their text, and a worker is made from that.
 * Whoever says `new Worker` need not know: this puts a stand-in in its place, before anything else is loaded.
 */
declare global {
  interface Window {
    tellWorkers?: Record<string, () => void>;
  }
}

const Real = globalThis.Worker;
const addresses = new Map<string, Promise<string>>();

/** The address of a worker made from the text of a file beside the page. */
function made(url: string): Promise<string> {
  let p = addresses.get(url);
  if (!p) {
    p = new Promise((done, failed) => {
      const s = document.createElement('script');
      s.src = url;
      s.onload = () => {
        const run = window.tellWorkers?.[new URL(url).pathname.split('/').at(-1)!];
        if (run) done(URL.createObjectURL(new Blob([`(${run})()`], { type: 'text/javascript' })));
        else failed(new Error(`${url} is no worker`));
      };
      s.onerror = () => failed(new Error(`${url} could not be loaded`));
      document.head.append(s);
    });
    addresses.set(url, p);
  }
  return p;
}

/** A worker that is not there yet. What is sent to it waits until it is. */
class Stand extends EventTarget {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onmessageerror: ((e: MessageEvent) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  private real: Worker | undefined;
  private waiting: [message: unknown, how: StructuredSerializeOptions][] = [];
  private over = false;

  constructor(url: string | URL) {
    super();
    made(new URL(url, document.baseURI).href).then(
      (address) => {
        if (this.over) return;
        const w = (this.real = new Real(address));
        w.onmessage = (e) => this.tell(new MessageEvent('message', { data: e.data }));
        w.onmessageerror = (e) => this.tell(new MessageEvent('messageerror', { data: e.data }));
        w.onerror = (e) => this.tell(new ErrorEvent('error', { message: e.message }));
        for (const [message, how] of this.waiting) w.postMessage(message, how);
        this.waiting = [];
      },
      (e: Error) => this.tell(new ErrorEvent('error', { message: e.message })),
    );
  }

  private tell(e: Event): void {
    (this[`on${e.type}` as 'onmessage'] as ((e: Event) => void) | null)?.(e);
    this.dispatchEvent(e);
  }

  postMessage(message: unknown, how: Transferable[] | StructuredSerializeOptions = {}): void {
    const options = Array.isArray(how) ? { transfer: how } : how;
    if (this.real) this.real.postMessage(message, options);
    else this.waiting.push([message, options]);
  }

  terminate(): void {
    this.over = true;
    this.real?.terminate();
  }
}

/** Whether the page has no origin: then nothing it keeps is kept, and workers cannot come from files. */
export const nowhere = typeof self !== 'undefined' && self.origin === 'null';
/** Whether it lies in a page of somebody else, where it may not print. */
export const framed = typeof window !== 'undefined' && window.parent !== window;

if (nowhere && import.meta.env.PROD && Real) globalThis.Worker = Stand as unknown as typeof Worker;

/**
 * A form is never sent in such a frame, and the browser does not even say that somebody wanted to. The page hears it all
 * the same: from the button that would send it, and from the key for a new line in one of its fields.
 */
if (nowhere && typeof document !== 'undefined') {
  const send = (form: HTMLFormElement, submitter: HTMLElement | null): void => {
    if (form.noValidate || form.reportValidity()) form.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true, submitter }));
  };
  document.addEventListener('click', (e) => {
    const button = (e.target as Element).closest?.<HTMLButtonElement | HTMLInputElement>('button, input[type="submit"]');
    if (e.defaultPrevented || button?.type !== 'submit' || button.disabled || !button.form) return;
    e.preventDefault();
    send(button.form, button);
  });
  document.addEventListener('keydown', (e) => {
    const field = e.target;
    if (e.defaultPrevented || e.key !== 'Enter' || e.isComposing || !(field instanceof HTMLInputElement) || !field.form || /^(checkbox|radio|button|submit|file)$/.test(field.type)) return;
    e.preventDefault();
    send(field.form, null);
  });
}
