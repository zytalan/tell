# Spec: history

Folder `src/history`, contract `src/history/types.ts`. Tests `test/history*.test.ts`, command `tools/commands/history.ts`. Depends on `src/planet` (being written at the same time; until it works, develop against a crude planet of your own in `test/fixtures/toy-planet.ts`, then switch).

```ts
makeHistory(planet: Planet, options?: Partial<HistoryOptions>, report?: Report): History
class Chronicle { constructor(planet, history) ... }   // src/history/query.ts, read-only lookups used by all later stages
```

Defaults: `endYear` about 6000 (drawn from the seed, 5700 to 6300), `presentYear` = endYear + 1900 to 2600, `founders` 12 to 18. Budget 15 s, at most about 20 MB.

The purpose is *consequences*. Later stages will turn this into languages, inscriptions and ruins, and a player will try to work out what happened from the scraps. So causes must be real, events must hang together, and the world must have texture: a great river state, a mountain people nobody conquered, a trading league, a usurper who wipes out his predecessor's name, a town burned four times,
herders who come out of the steppe and are speaking the language of the conquered three generations later.

## Layers and time steps

Demography, farming, culture and contact every 25 years (`EPOCH_YEARS`); towns, trade every 10 or 25; politics, people, wars, weather and disasters every year. Think hard about cost: about 15 000 land cells and up to 250 towns, 120 living states.

**People on the land.** Carrying capacity from biome, fertility, rivers, lifeway and techniques, times the climate of the year. Logistic growth, spill-over to neighbours. At year 0 the habitable world is thinly full of forager peoples, one per founder region. Farming begins in three to five hearths where suitable plants and dry-summer or river country coincide, between years 50 and 1500, and advances
as a slow wave (about 1 km a year) of settlers who absorb, displace or are imitated by the foragers. Herding on steppe and desert margin; horses later make herders mobile and dangerous. Fishers on rich coasts and islands; seafaring opens islands.

**Peoples.** A community claims cells. It splits when its area is too large, too rough or politically divided for daily contact (rule of thumb: farmers about 400 km across, foragers 700, herders 1200; state schools and trade stretch this, mountains and straits shorten it). Small communities inside or beside dominant ones shift language after some generations (more substrate when many people shift quickly; mountains and islands
protect). Elites who conquer may impose their language or lose it, depending on numbers, prestige and literacy. Record everything the tongue stage needs: `Community.speech`, `contacts` for every epoch with kind, intensity, prestige and topics (which goods, which techniques). Aim for 150 to 300 communities in all, 60 to 120 at once at the peak.

**Towns** appear where farming surplus, water, fords, harbours, ore and crossroads coincide; they grow with their hinterland and trade, shrink in war, drought, plague or when the river moves. At most about 800 recorded in all, 250 at once.
Works: walls after the first siege, temples for the patron, palaces, canals, tombs, archives, with rebuildings and burnings.

**States.** Chiefdoms from about year 2000, city-states from about 2800, then kingdoms, leagues, empires; decline and dark ages are normal. A simple driver that works: solidarity grows at hostile frontiers and decays in rich safe centres; reach is limited by travel time and administration (writing, horses and roads extend it); overreach plus drought plus a weak heir makes collapse. Wars have causes, campaigns with battles and sieges at real places, commanders, outcomes, and costs. Sacks leave burned layers. Treaties, marriages, tribute, hostages, deportations.

**People with names.** Rulers with families and temperaments that matter (a vain one builds stelae, a learned one reforms the writing, a martial one attacks), heirs, regents, usurpers who erase their victims. Generals, governors, priests, merchants and scribes only where events or later texts need them; keep the total under about 8000. Kinship must be consistent (ages, one mother, no marriages after death).

**Gods.** Every people has a pantheon, inherited from its parent people and altered by its own history: storm gods rise among herders, river gods in valleys; towns have patrons; conquest and trade carry gods abroad and identify them with local ones.

**Techniques and trade.** The techniques in `TECHS` arise where their conditions hold and travel along contact; bronze needs copper *and* tin, so tin routes matter. Trade routes are least-cost paths between towns that lack and towns that have; merchants settle in foreign quarters. Routes shift when states close them.

**Writing** (`WritingTradition`) arises independently in one to three places, when a town of size, a temple or palace that keeps accounts, and long-distance trade coincide, not before about year 2900; it spreads by borrowing to neighbours with states of their own (five to nine traditions in all), is reformed by learned rulers, dies when its states die. A dark age that forgets writing is welcome.

**Weather and disaster.** A yearly climate anomaly with slow and fast components; droughts are regional; eruptions from `planet` volcanoes chill the world for a few years; quakes at seismic cells; river floods and avulsions; plagues follow trade; locusts. Eclipses, comets and new stars from `planet.sky`, recorded as events for towns that saw something striking.

**The end.** The seed picks a `Doom`; it plays out over the last one to three centuries through the same mechanisms, not as a curtain: plague waves, a drought of generations, a volcanic winter, an empire that teaches everyone its language and then falls, raiders from the sea, silted rivers and salted fields, or a slow forgetting in which nobody notices.
Then the silence: no states, no writing; peoples shrink and shift until in `presentYear` exactly one community of the whole region still speaks its own language. Choose the survivor from remote refuges (mountains, islands, marshes) *whose line of descent goes back to a people that once wrote* or lived in close contact with writers, if there is any; if there is none, any refuge.

**Names.** Give each entity a `NameSeed` with a motive that is true when it is coined: rivers and mountains are named by the first people to live there and *inherited* by later ones; towns from features, founders, gods, mother towns; persons by custom of their people (theophoric, epithets, namesakes for grandfathers); peoples from 'the people', 'the speakers', a feature or an ancestor; old gods may be opaque.

## Queries (`query.ts`)

`Chronicle` answers what texts and digs will ask, quickly: ruler of a town in a year, regnal year, dynasty list, people of a town in a year, wars and events near a place and time, what a person could know (`eventsKnownAt(settlement, year)` with delay by distance), trading partners, neighbours of a state, living persons at a court, events by person, population of a town in a year, months and day names. Index lazily.

## Look at it

`cli history --seed x` prints a digest: counts, timelines of states with rulers, the ten longest-lived towns with their fates, wars with causes, spread of techniques, writing traditions, the doom, the survivor. `--map 3500` draws peoples and states as PNG on the planet map; `--film` draws a contact sheet every 500 years. `--town 12`
prints the full biography of one town. `--reign` prints the story of one dynasty in sentences. Read them as a historian. Is there one story you would want to tell someone? Are peoples' areas shaped by mountains and rivers? Do farming peoples spread into large families? Do things happen for reasons? Iterate over several seeds.

## Tests

Determinism on a small world; every id resolves; time order; reigns do not overlap and cover the life of a state; persons act only while alive; towns are not sacked after abandonment; contacts mention only living communities; exactly one last community; counts within ranges over several small-world seeds; kinship sanity; each event's causes precede it; full-size budget (marked slow).
