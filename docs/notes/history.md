# History: how the model works

Working notes of the authors of `src/history`. Keep current. The order is in `docs/spec/history.md`, the contract in
`src/history/types.ts`.

## Where things are

| File | What it does |
| --- | --- |
| `index.ts` | `makeHistory`: the main loop, the 25-year step (`epoch`), snapshots, closing the books |
| `world.ts` | all state: `Folk`, `Town`, `Realm`, `War`, `Life`, `Claim`; the log; `note` for dated lists |
| `sim.ts` | the parts and how they find each other |
| `geo.ts`, `roads.ts` | land indices, refuge, sites, hops over water; distances in days over the town graph |
| `demography.ts`, `techniques.ts` | capacity, growth, fronts; invention and adoption |
| `peoples.ts` | who is one people: split, shift, absorption; prestige |
| `towns.ts`, `trade.ts` | founding, growth, works, abandonment; goods, routes, quarters, income |
| `states.ts` | states: cohesion, crises, revolt, collapse, territory |
| `rulers.ts`, `persons.ts`, `naming.ts` | reigns, succession, regents, exiles, erasures; families; why things are called what they are |
| `policy.ts`, `war.ts`, `hordes.ts` | what rulers decide; wars; peoples on the move |
| `faith.ts`, `letters.ts`, `contact.ts` | gods and cults; writing traditions; the contacts the tongue stage needs |
| `weather.ts`, `plague.ts`, `skywatch.ts` | droughts, floods, quakes, eruptions; epidemics; eclipses, comets |
| `ending.ts` | the doom, the last two thousand years, the last community |
| `query.ts` | `Chronicle`: questions about a finished history |

## State

    land (typed arrays per land index): comm, pop, way, realm, serve (town), serveDays, worn (salt/exhaustion), since (first farmed)
    folk (people): techniques, lifeway, prestige, pulls{other people -> pressure}, literacy, cells/pop/centre recounted each epoch
    town: pop, best (most it ever had), people, realm, hinterland (farm people fed), trade income, order (institutions 0..1),
          loyalty, wall, salt, harvest, last shock (event id + kind)
    realm: towns, capital, ruler, house, spirit (solidarity), right (legitimacy), calm (inner peace), burden (who lives off it),
           wealth, reach (days), overlord, pacts, grudges (with the event that caused them), wars, script
    war: sides, cause event, score, weariness, claimant
    life: person + natural span, planned children (light records, made persons only when needed), throne
    weather: precomputed world climate, eruptions; droughts as explicit episodes with an event
    town graph: links by least cost path, limited range; days cached from capitals

## A step

    EPOCH (25 y)
     1 climate -> capacity per lifeway -> growth, spill-over, fronts (farmers 1 km/y, herders faster on grass)
     2 recount peoples; techniques invented / adopted along contacts of last epoch
     3 peoples: split (internal travel too long, politically divided, detached), shift (pull >= 1), absorption, extinction
     4 hinterlands (multi-source least cost), new towns
     5 trade: per good, nearest source over town graph -> flows, routes, quarters, income
     6 territory of realms = hinterlands of their towns
     7 hordes; writing learnt, invented, forgotten; contacts; gods carried
     8 snapshot every 50 (so a map shows the state at the start of its year)

    YEAR
     weather & disasters -> harvest per town; plague steps along links
     towns grow towards what hinterland + trade + court can feed
     realms: rulers die, succession; loyalty; crises (coup, revolt, breakup); decisions (war, marry, treaty, build, reform)
     wars: one campaign a year: battle, siege, sack/conquest; peace with terms
     hordes, sky, ending

## Feedbacks

    + trade -> towns -> revenue -> reach, safety -> trade     (and the same downward: systemic collapse)
    + frontier with strangers -> spirit -> conquest -> size -> no frontier -> spirit decays -> breakup
    + court -> capital grows -> luxury -> spirit decays
    + quiet years -> burden (courts, cousins, pensions) -> less calm -> crisis -> burden swept away
    - overreach: loyalty falls with days/reach -> revolt; drought + weak heir -> breakup
    + collapse of a big state -> order and trade of its towns fall -> no new state for generations (dark age), scripts die
    + irrigation -> density -> strong river state;  - salt -> yields fall over a thousand years
    + conquest by prestigious literate people -> language shift; small elites are absorbed by the many
    + defeat, sack, erased names, broken treaties -> grudges -> next war (cause = that event)
    + big trade -> plague spreads further

`burden` is what makes states mortal. Without it spirit and calm settle at an equilibrium and empires of thirty towns stand
for two thousand years. With it a state is a relaxation oscillator: quiet century, crowded court, coup or revolt, relief.

## Bookkeeping

- Every event keeps causes (earlier event ids). Shocks are stored on town/realm as "last shock" with id and year. `States.blame`
  only names a shock of the last 25 years, the running war, or the last accession if the ruler's right is weak: a state does not
  fall because of a flood its grandfathers saw.
- Entity records are contract objects; simulation objects point to them (`rec`).
- Dated lists (rule, people, kind, capital, overlord) go through `note`, which lets the last change of a year win.
- One person sits on one throne: `Life.throne`, `unthroned`. If the next heir already rules elsewhere the states may unite.
- `World.living` is the test for "still there": a person whose natural span has run out is dead even before anybody records it.
- An event that nobody would remember is not logged: peaceful accessions and deaths of village chiefs, sieges under four months
  that end in capture, skirmishes. `Polity.reigns` has every ruler. This halved the event list.
- Weights rank memorability on one scale: a great sack 0.6, the fall of an empire 0.7, a village war 0.1.

## The end

`World.dusk` runs from 0 to 1 over the doom (for an empire over its second half: it has to rise first). It is not a curtain: it
takes capacity from farmland, room and trade from towns, spirit and calm from states, and stops new states, colonies and scripts.
Each doom adds its own push (`Ending.waves`, `empire`, `fleets`; silt and drought in `weather.ts`). A town that has shrunk to a
shell of itself (`hollow`) is given up. States fall when their calm runs out, the last ones in the last year.
`silence` then lets one language after the other go, those in the open first; the last is preferably a people in a refuge whose
line of speech was once written.

## Numbers over the seeds a to f at full size

| | |
| --- | --- |
| peoples | 185 to 275 in all, 100 to 145 at once at the peak, 14 to 18 families |
| towns | 380 to 540, at most 230 at once |
| states | 310 to 440, 35 to 55 at once; median life about 290 years, a tenth above 650 |
| persons | 8 000 to 11 500 (most are rulers; peoples with councils have short reigns and so the most) |
| events | 22 000 to 29 000 |
| scripts | 9 or so, 1 to 3 invented independently, the first between 2950 and 4300, a third of them dead within 200 years |
| time, size | 12 to 13.5 s alone, 16 to 18 s with three runs on one machine; 19 to 21 MB serialized, half of it snapshots |

## What the output taught

- Look at causes, not only at counts. "Fell because of a flood 90 years ago" reads as a bug and is one.
- Thresholds that start many small states double the work for no story. Free towns are better gathered by a neighbour
  (`Policy.gather`) than each given a throne.
- Bronze came late because the mines died before anybody bought tin: a new mine starts with some trade, prospectors for tin go
  further than others.
- A building that is renewed is the same building with a longer history, not a new one. Towns had thirty city walls before.
- Children need a mother to stop being born. Men whose wives nobody named had none and so no heirs.

## Checks

    npx vitest run test/history.test.ts            small worlds, a quarter of a minute
    TELL_SLOW=1 npx vitest run test/history.test.ts   also one of full size against the budget
    npm run cli -- history --seed a                digest; --map 3500, --film, --town 12, --reign 7
