# Tell: architecture

TypeScript, no server, no runtime dependency beyond Preact for the interface. The whole world is a pure function of a
seed; a save file is a seed plus the player's actions.

## The pipeline

Each stage is a pure function of the ones before it. Nothing flows backwards.

```
seed
 └─ planet      src/planet     terrain, climate, rivers, minerals, sky
     └─ history    src/history    peoples, towns, states, wars, gods, trade: who met whom, who ruled whom
         └─ tongues    src/tongue     languages: sound laws, words, grammar, names
             └─ scripts    src/script     signs, spelling
                 └─ corpus     src/text       every document worth mentioning (plans; realised on demand)
                     └─ ruins      src/ruin       what is left, where, in what state
                         └─ expedition src/dig, src/desk, src/speaker   the player's actions and hypotheses
```

`src/world.ts` runs the pipeline (`makeWorld(seed, options, report)`), `src/worker/` runs it off the main thread,
`src/ui/` is the interface, `src/view/` holds renderers (globe, maps, tablets, sections) that know nothing about game rules,
`src/voice/` is the speech synthesiser, `tools/` is the command line.

The contracts between stages are the `types.ts` files in each folder. They are the first thing to read and the last
thing to change: when a contract has to change, change it in one commit with everything that uses it, and say so in the
commit message.

## Why the stages are decoupled this way

- The history stage does not know what anything is called. It hands out `NameSeed`s: who coined the name, when, and
  why. The tongue stage makes the word, ages it, and lets other peoples mangle it.
- The tongue stage does not decide who speaks what. It reads communities, contact and language shift from the history and
  turns them into sound laws, loans and lost words.
- Languages feed back into history only through a proxy (years since two peoples parted), which the history stage
  computes itself. That loses a little realism and buys testability.
- Texts are written in an interlingua (`src/tongue/meaning.ts`). The tongue stage realises it in a language of a given
  century; `src/text/english.ts` realises it in English.

## Rules for simulation code

Everything under `kernel, planet, history, tongue, script, text, ruin, dig, desk, speaker` must be deterministic and free of
the DOM. `test/purity.test.ts` enforces the mechanical part.

1. No `Math.random`, `Date`, `performance`, `crypto`, and no transcendental `Math` functions (`sin cos tan asin acos atan atan2
   exp log log2 log10 pow cbrt hypot tanh ...`) or `**`. Use `src/kernel/dmath.ts`. Allowed on `Math`: `floor ceil round trunc
   abs min max sqrt sign imul fround clz32` and constants.
2. All randomness comes from `Rng` streams forked by identity: `rng.fork('quake', year)`. Never pass one stream through
   unrelated systems, never let the number of draws in one place influence another.
3. Never iterate over a `Set` or `Map` whose insertion order depends on anything non-deterministic. Sort with a total order.
4. Years are integers. Positions are cell ids. Entities are referred to by integer id, never by object identity, in anything
   that is stored.
5. Prefer typed arrays for per-cell data and plain objects for entities. Everything in a stage's result must be
   structured-cloneable (no functions) *except* where the contract explicitly has methods; those are rebuilt on the other side
   of the worker boundary.
6. Budget for the standard world on one laptop core: planet 3 s, history 15 s, tongues 10 s, the rest 5 s.

## Rules for all code

- Strict TypeScript, ES modules, explicit `.ts` extensions in imports, `import type` for types.
- Comments explain why, not what. Name things in plain English. Domain terms are fine where a linguist or archaeologist would
  use them.
- No dead code, no speculative options, no TODO comments: open questions go to `docs/ROADMAP.md`.
- Tests live in `test/<module>*.test.ts` (vitest). Test behaviour that matters: invariants, determinism, plausibility ranges,
  and the hard cases. Pin few snapshots.
- A module is not finished until somebody has *looked* at its output. Every module has a `tools/` command that prints or
  draws what it makes, and the author has read a page of it with a critical eye.

## Command line

`npm run cli -- <command> [--seed x] [...]`. Each command lives in `tools/commands/<name>.ts` and exports
`{ name, summary, run(args) }` as default (see `tools/args.ts`); `tools/cli.ts` discovers them. Output that is not text goes to `out/`.

## Tests and checks

`npm test` runs everything; `npx vitest run test/planet` runs one module. `npm run typecheck` is strict and must be clean.
Long simulations in tests use small worlds (`freq` 16 to 24, fewer years) unless the point is the full size.

Commands that need a world call `loadHistory(seed)` from `tools/world.ts`: planet and history come from a cache in `out/cache` as
long as their code has not changed (0.2 s instead of 16). `cached(label, folders, make)` does the same for later stages.

In the browser a stage is one run of bytes (`src/worker/pack.ts`), kept in IndexedDB (`src/worker/store.ts`) as long as the code
that made it has not changed. Worlds made beforehand can travel with the page (`npm run site`, that is `npm run cli -- ready`,
then `READY=offered npx vite build --outDir out/site`): the same bytes, only smaller on the way (`src/worker/crate.ts`), taken into the store as if they had been
made there. They are as true as any other world, because a world follows from its seed to the byte. The files carry the
fingerprint of the code, and a build refuses those of other code. See "Worlds that travel with the page" in `docs/notes/ui.md`.
