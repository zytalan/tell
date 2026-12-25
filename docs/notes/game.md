# Notes on src/game

The game made out of the world: a table laid once per seed (`makeTable`), and an `Expedition` over it that plays a list of actions.

    npm run cli -- play --seed a --summary          what lies on the table on the first morning
    npm run cli -- play --seed a --script acts.json  a list of actions, with everything that happens
    npm run cli -- play --seed a --auto --truth      a whole game by the automatic player, year by year, the truth beside it
        --years 4   --quick (no long searches)   --log all (every week)   --save file

## Files

| file | what |
|---|---|
| `types.ts` | the contract: `Action`, `Saved`, `Outcome`, `View`, `DeskView`, `Reveal` |
| `rules.ts` | every number of the balance with its reason |
| `table.ts` | mounds, roads, ruins, questions, speaker: what follows from the seed alone. Truth lives here |
| `state.ts` | the state of a game: plain data, holds references to the truth (finds, strata), never shown as it is |
| `dig.ts`, `layers.ts`, `foreman.ts` | summer: a week of the teams, what they see, how the foreman links layers, what he says |
| `evidence.ts`, `cabinet.ts` | from pieces to drawings, from drawings to the sign list; the player's merges, splits and joins on top |
| `autumn.ts`, `winter.ts`, `spring.ts` | the desk and the student; the evenings; print, money, letters, the rival |
| `seriation.ts` | layers in order by their pottery |
| `seen.ts`, `deskview.ts` | the only places where views are made |
| `end.ts` | the only place where the truth is told |
| `auto.ts`, `digger.ts` | the automatic player, and its summers: decides from views alone |

## How it hangs together

- `Expedition.do(action)` copies the state, applies the action, and either refuses with a sentence or keeps the copy. The same
  actions give the same game. A snapshot is kept every 25 actions, for `undo` (desk work only: what is dug is dug).
- The desk's state is the list of operations (`arrive`, `merge`, `split`, `join`, `part`); `Cabinet` works out evidence and sign list
  from it step by step. Sorting runs once per autumn with last year's list as `before`, so type numbers stay.
- Seasons: `summer` (12 × `week`, or `next`), `autumn` (the pieces of the summer are on the desk), `winter` (`evening`), `spring`
  (`publish`, then `next` brings letters and money), … `answers` (`answer`, `aloud`, `close`), `over` (`reveal()`).

## What the interface has to know

- Long work is separate and changes nothing: `study(script)` → `{t:'student', task:'try', script, found}`; `errand(e)` for each of
  `view.errands` → `{t:'post', found}`. Both take seconds.
- `prepare()` draws one piece ahead and says whether there was one: call it in idle time. The first pieces in a script take up to 2 s.
- The first look at `desk` after an autumn has begun sorts the signs (1–3 s).
- `photograph(piece)` is the spec for the tablet renderer.

## Added to the contract after the interface was begun

- `AskedFor` has `{ t: 'book' }`: the school notebook is left, once in a game. In every later winter's first scene `told.book` has what stands in it, as it is
  written there; the words come onto the speaker's cards by themselves, with a note. `leavings.book` has the last pages, and their words come onto cards when the winter is over.
- `send` takes `then`: up to twelve further squares of the mound that come one after the other, in the same way and as deep. `TeamView.then` has those still to come,
  `TeamReport.squares` all squares of a week in which there were several.
- `TeamView.left`: what is left of a team's week when it was done early. It goes into the next order if that comes before the next week, otherwise it is lost.
- Moving within a mound: half a week for a square, a day for a sounding or a walk, nothing to the square beside the last one (`WITHIN_MOUND`).

## The automatic player

It walks (what lies on the grass shows where to dig: under a scratched stone there are three pieces on average, more under great walls), begins a mound with a sounding in the highest
ground, opens the squares that promise most for the weeks they take, puts the ones beside them on the same order, and goes to another mound when that is worth the road. What it expects of
a square (`USUALLY` in `digger.ts`) was compared with what came out over three worlds. Digging alone, without the desk, ten years take 20 s.
