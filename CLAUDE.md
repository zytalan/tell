# Working on Tell

Read `docs/DESIGN.md` (what and why), `docs/ARCHITECTURE.md` (rules, pipeline) and `docs/ROADMAP.md` (where we are) before
anything else. Module specs are in `docs/spec/`. The contracts are `src/*/types.ts`.

- The honesty rule outranks everything: whatever the player can observe must be caused by the simulated past. Never plant or fake.
- Simulation code is deterministic: `src/kernel` for randomness and maths, forks by identity. See ARCHITECTURE.
- Stay inside the module you were given. If a contract is wrong or too thin, make the smallest change, and report it.
- Look at real output before calling something done: `npm run cli -- <command>`.
- Run only the tests of the module you touched while iterating (`npx vitest run test/<module>`), the full suite and
  `npm run typecheck` once at the end.
- The interface text is plain and quiet. No exclamation marks, no congratulation, no emoji.
