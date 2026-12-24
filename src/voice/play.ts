/**
 * Lets a browser hear the voice. One person speaks at a time: whoever begins cuts the other off, gently, or waits for the
 * end if asked to. The sound is made in a worker where there is one, so that a long line does not hold up the page.
 *
 * Browsers stay silent until the reader has clicked or pressed a key somewhere. A request made before that waits for the
 * click, but not for long: nobody wants to hear on the third page what was asked for on the first.
 */
import type { Form } from '../tongue/types.ts';
import { synthesise } from './synth.ts';
import type { Mark, SayOptions, Speech } from './types.ts';

export interface PlayOptions extends SayOptions {
  /** Called as each word begins, with its index in `words`, and once with -1 when the voice has ended or was cut off. */
  onword?: (word: number) => void;
  /** Wait until everything asked for so far has been said, instead of cutting it off. */
  queue?: boolean;
}

export interface Order {
  id: number;
  words: Form[];
  rate: number;
  options: SayOptions;
}

export type Heard = { id: number; speech: Speech } | { id: number; error: string };

/** Where the sound comes from. */
export interface Throat {
  make(words: Form[], rate: number, options: SayOptions): Promise<Speech>;
  dispose(): void;
}

/** Seconds: fade at the beginning and when cut off, and how long the sound card stays awake after the last word. */
const EASE_IN = 0.012;
const EASE_OUT = 0.09;
const AWAKE = 20;
/** Milliseconds a request waits for the first click. */
const PATIENCE = 4000;
/** Seconds of sound kept for whoever asks again. */
const KEEP = 90;
const GESTURES = ['pointerdown', 'pointerup', 'keydown'] as const;

interface Job {
  words: Form[];
  key: string;
  options: SayOptions;
  onword: ((word: number) => void) | undefined;
  settle: (said: boolean) => void;
  over: boolean;
}

interface Sound {
  made: Promise<{ buffer: AudioBuffer; marks: Mark[] }>;
  /** 0 until it is made. */
  seconds: number;
}

interface Playing {
  job: Job;
  source: AudioBufferSourceNode;
  gain: GainNode;
  marks: Mark[];
  /** When it began, on the clock of the sound card. */
  from: number;
  word: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/** A worker, or, where there is none, the main thread. */
function throat(): Throat {
  const own: Throat = { make: (words, rate, options) => Promise.resolve().then(() => synthesise(words, rate, options)), dispose: () => {} };
  if (typeof Worker === 'undefined') return own;
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const waiting = new Map<number, { order: Order; done: (s: Speech | Promise<Speech>) => void; failed: (e: Error) => void }>();
  let count = 0;
  let broken = false;
  worker.onmessage = ({ data }: MessageEvent<Heard>) => {
    const w = waiting.get(data.id);
    waiting.delete(data.id);
    if ('speech' in data) w?.done(data.speech);
    else w?.failed(new Error(data.error));
  };
  worker.onerror = () => {
    // It did not start. The page can do the work as well, only less smoothly.
    broken = true;
    for (const { order, done } of waiting.values()) done(own.make(order.words, order.rate, order.options));
    waiting.clear();
  };
  return {
    make: (words, rate, options) =>
      broken
        ? own.make(words, rate, options)
        : new Promise((done, failed) => {
            const order: Order = { id: ++count, words, rate, options };
            waiting.set(order.id, { order, done, failed });
            worker.postMessage(order);
          }),
    dispose: () => {
      worker.terminate();
      waiting.clear();
    },
  };
}

function settle(job: Job, said: boolean): void {
  job.over = true;
  job.settle(said);
}

export class Speaker {
  private card: AudioContext | undefined;
  private master: GainNode | undefined;
  private source: Throat | undefined;
  private playing: Playing | undefined;
  private busy = false;
  private queue: Job[] = [];
  private loudness = 0.8;
  /** The job that has its turn but cannot be heard yet. */
  private pending: Job | undefined;
  private sleep: ReturnType<typeof setTimeout> | undefined;
  /** Sounds made or being made, the ones asked for longest ago first. */
  private readonly kept = new Map<string, Sound>();

  constructor(
    private readonly openCard: () => AudioContext = () => new AudioContext({ latencyHint: 'interactive' }),
    private readonly openThroat: () => Throat = throat,
  ) {}

  /** Say something. Resolves to true when it has been said to the end, to false when it was cut off or could not be heard. */
  play(words: readonly Form[], options: PlayOptions = {}): Promise<boolean> {
    const { onword, queue, ...say } = options;
    if (!queue) this.stop();
    return new Promise((settle) => {
      let card: AudioContext;
      try {
        card = this.wake();
      } catch {
        // A browser without sound, or one that has given out all it has.
        return settle(false);
      }
      const job: Job = { words: [...words], key: JSON.stringify([card.sampleRate, words, say]), options: say, onword, settle, over: false };
      this.queue.push(job);
      // Ask for the sound now, so that there is no gap when its turn comes. Failures are met where it is played.
      if (job.words.some((w) => w.length > 0)) this.sound(job, card).catch(() => {});
      void this.next();
    });
  }

  /** Fall silent, and forget what was still to be said. */
  stop(): void {
    const { playing, pending, queue } = this;
    // Everything is in order before anyone is told: they may ask for the next thing at once.
    this.playing = undefined;
    this.pending = undefined;
    this.queue = [];
    this.busy = false;
    if (playing) {
      const { gain, source } = playing;
      const now = this.card!.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(gain.gain.value, now);
      gain.gain.linearRampToValueAtTime(0, now + EASE_OUT);
      source.stop(now + EASE_OUT + 0.01);
      clearTimeout(playing.timer);
      playing.job.onword?.(-1);
      settle(playing.job, false);
    }
    if (pending) settle(pending, false);
    for (const job of queue) settle(job, false);
    if (this.card) this.doze();
  }

  /** True from the moment something is asked for until it has been said. */
  get speaking(): boolean {
    return this.busy || this.queue.length > 0;
  }

  /** 0 to 1, as on a knob: half way sounds half as loud. */
  get volume(): number {
    return this.loudness;
  }

  set volume(v: number) {
    this.loudness = Math.min(1, Math.max(0, v));
    if (this.master) this.master.gain.setTargetAtTime(this.power(), this.card!.currentTime, 0.02);
  }

  dispose(): void {
    this.stop();
    clearTimeout(this.sleep);
    this.source?.dispose();
    this.source = undefined;
    this.kept.clear();
    void this.card?.close();
    this.card = undefined;
    this.master = undefined;
  }

  // -------------------------------------------------------------------------------------------------------------

  /** Loudness doubles with every ten decibels. */
  private power(): number {
    return this.loudness <= 0 ? 0 : this.loudness ** 1.66;
  }

  private wake(): AudioContext {
    clearTimeout(this.sleep);
    if (!this.card) {
      this.card = this.openCard();
      this.master = this.card.createGain();
      this.master.gain.value = this.power();
      this.master.connect(this.card.destination);
    }
    // Inside a click this is all it takes.
    if (this.card.state !== 'running') void this.card.resume().catch(() => {});
    return this.card;
  }

  /** Resolves to true as soon as the browser lets us be heard, to false when nobody has clicked for a while. */
  private heard(card: AudioContext, job: Job): Promise<boolean> {
    if (card.state === 'running') return Promise.resolve(true);
    return new Promise((done) => {
      const end = (): void => {
        clearTimeout(timer);
        clearInterval(poll);
        card.removeEventListener('statechange', look);
        for (const g of GESTURES) removeEventListener(g, push, true);
        done(card.state === 'running' && !job.over);
      };
      const look = (): void => {
        if (card.state === 'running' || job.over) end();
      };
      const push = (): void => void card.resume().then(look, () => {});
      const timer = setTimeout(end, PATIENCE);
      // Some browsers forget to tell that they have started.
      const poll = setInterval(look, 100);
      card.addEventListener('statechange', look);
      for (const g of GESTURES) addEventListener(g, push, true);
    });
  }

  private sound(job: Job, card: AudioContext): Sound['made'] {
    const { kept } = this;
    const known = kept.get(job.key);
    if (known) {
      kept.delete(job.key);
      kept.set(job.key, known);
      return known.made;
    }
    this.source ??= this.openThroat();
    const made = this.source.make(job.words, card.sampleRate, job.options).then(({ samples, marks }) => {
      const buffer = card.createBuffer(1, Math.max(1, samples.length), card.sampleRate);
      buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
      entry.seconds = buffer.duration;
      let all = 0;
      for (const s of kept.values()) all += s.seconds;
      for (const [key, s] of kept) {
        if (all <= KEEP) break;
        if (s === entry || s.seconds === 0) continue;
        all -= s.seconds;
        kept.delete(key);
      }
      return { buffer, marks };
    });
    const entry: Sound = { made, seconds: 0 };
    kept.set(job.key, entry);
    made.catch(() => kept.delete(job.key));
    return made;
  }

  private async next(): Promise<void> {
    if (this.busy) return;
    const job = this.queue.shift();
    if (!job) return this.doze();
    this.busy = true;
    this.pending = job;
    if (!job.words.some((w) => w.length > 0)) return this.done(job, true);
    const card = this.wake();
    try {
      const [{ buffer, marks }, open] = await Promise.all([this.sound(job, card), this.heard(card, job)]);
      if (job.over) return;
      if (!open) return this.done(job, false);
      this.begin(job, card, buffer, marks);
    } catch (e) {
      console.warn('The voice failed:', e);
      if (!job.over) this.done(job, false);
    }
  }

  private begin(job: Job, card: AudioContext, buffer: AudioBuffer, marks: Mark[]): void {
    const source = card.createBufferSource();
    source.buffer = buffer;
    const gain = card.createGain();
    const from = card.currentTime + 0.015;
    gain.gain.setValueAtTime(0, from);
    gain.gain.linearRampToValueAtTime(1, from + EASE_IN);
    source.connect(gain);
    gain.connect(this.master!);
    const playing: Playing = { job, source, gain, marks, from, word: -1, timer: undefined };
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      if (this.playing === playing) this.done(job, true);
    };
    source.start(from);
    this.pending = undefined;
    this.playing = playing;
    this.follow(playing);
  }

  /** Tell which word is being heard, and look again when the next one is due. */
  private follow(p: Playing): void {
    if (this.playing !== p) return;
    const card = this.card!;
    // What leaves the program now reaches the ear a little later.
    const now = card.currentTime - p.from - (card.outputLatency || card.baseLatency || 0);
    let word = p.word;
    let due = Infinity;
    for (const m of p.marks) {
      if (m.from <= now + 0.004) word = m.word;
      else due = Math.min(due, m.from);
    }
    if (word !== p.word) {
      p.word = word;
      p.job.onword?.(word);
      // The listener may have cut us off.
      if (this.playing !== p) return;
    }
    if (due < Infinity) p.timer = setTimeout(() => this.follow(p), Math.max(4, (due - now) * 1000));
  }

  /** A job has had its turn; on to the next. */
  private done(job: Job, said: boolean): void {
    const heard = this.playing?.job === job;
    clearTimeout(this.playing?.timer);
    this.playing = undefined;
    this.pending = undefined;
    this.busy = false;
    if (heard) job.onword?.(-1);
    settle(job, said);
    void this.next();
  }

  /** An open sound card costs battery even when nothing is said. */
  private doze(): void {
    clearTimeout(this.sleep);
    this.sleep = setTimeout(() => {
      if (!this.speaking && this.card?.state === 'running') void this.card.suspend().catch(() => {});
    }, AWAKE * 1000);
  }
}

let speaker: Speaker | undefined;

/** The one voice of the page. */
export const theSpeaker = (): Speaker => (speaker ??= new Speaker());

export const play = (words: readonly Form[], options?: PlayOptions): Promise<boolean> => theSpeaker().play(words, options);

export const stop = (): void => speaker?.stop();

export const setVolume = (level: number): void => {
  theSpeaker().volume = level;
};
