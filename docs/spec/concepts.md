# Spec: concepts

Folder `src/tongue/concepts`. Pure data plus small lookup helpers. Tests `test/concepts.test.ts`, command `tools/commands/concepts.ts`.

The list of everything a language in this world can have a word for, how each meaning drifts, what it can be built from, and how to say it in English. Quality and
coverage here decide how good the texts are, so write it by hand with care: no filler, no duplicates, no modern notions.

```ts
export interface Concept {
  id: string;                       // 'river', 'give', 'white'; lower case, hyphens; unique
  pos: 'n' | 'v' | 'adj' | 'num' | 'adv' | 'func' | 'cry';
  field: Field;                     // semantic field, see below
  en: English;                      // see below
  /** Chance per millennium that the word survives in this meaning, 0.35 (volatile) .. 0.95 (two, water, name). */
  keep: number;
  /** Relative frequency in speech, 1 (rare) .. 100. */
  freq: number;
  /** For nouns: what sort of thing. */
  sort?: 'man' | 'woman' | 'person' | 'god' | 'animal' | 'plant' | 'thing' | 'stuff' | 'place' | 'time' | 'abstract' | 'body' | 'group';
  /** For verbs: argument frame. */
  frame?: 'intr' | 'trans' | 'ditrans' | 'motion' | 'speech' | 'state' | 'say-that' | 'weather';
  /** Only exists once a community has this technique or institution. */
  needs?: Tech | 'town' | 'state' | 'temple' | 'army' | 'market' | 'law';
  /** Only known to people who live near such country or trade for it. */
  where?: ('sea' | 'river' | 'mountain' | 'desert' | 'steppe' | 'forest' | 'marsh' | 'snow' | 'warm' | 'cold')[];
  /** Meanings this one drifts to, or is extended to, with weights 0..1: hand > five, moon > month, head > chief, tongue > language. */
  drift?: [string, number][];
  /** Ways to build a new word, as concept ids in modifier-head order, with weights: king < ['big','man'], iron < ['sky','metal'], book < ['speak','leaf']. */
  build?: [string[], number][];
  /** Words avoided for fear or respect and therefore replaced often: bear, death, left, snake, god names. 0..1 */
  taboo?: number;
  /** Name of a pictogram in src/script/pictograms.ts when it can be drawn; may point to that of another concept. */
  pict?: string;
  /** For deities, months, names: suitability as an element of personal or place names. */
  naming?: ('person' | 'place' | 'god' | 'month')[];
}
```

`English` must give the renderer everything: noun `{ s, p?, mass? }`, verb `{ s, past, pp, ing?, third?, prep? }` (with the preposition English wants for each role when it is not the default), adjective `{ s, more?, most? }`, and so on. Irregulars exact.

## Coverage: about 1100 to 1300 concepts

nature and landscape; sky and weather; water; fire; body; life and death; kinship (own terms for elder/younger brother, cross-cousins optional); persons and roles; animals wild and domestic; plants, trees, crops; food, drink, cooking;
house and household; vessels and measures; tools and crafts; metals, stones, pigments; cloth and dress; farming; herding; hunting and fishing; travel, roads, boats; trade, debt, price; war, weapons, siege; rule, office, tribute; law, oath, crime; gods, temple,
sacrifice, omen, curse; writing and school; time, seasons, calendar; numbers (1 to 12, 20, 30 ... 60, 100, 600, 1000, 10000 and fractions); colours; qualities; feelings; thought and perception; speech; giving and taking; motion; posture; making and breaking; disease and
healing; disaster; music and play; adverbs of time, place, manner; interjections.

Function words live in the same table with ids `f:...` following `FuncId` in `src/tongue/types.ts`: one adposition per `Role` of `meaning.ts`, one linker per `Link`, pronouns, demonstratives, negation, question words, quantifiers, copula, articles, 'total', and the rest of the list.

Every id that the history stage uses must exist: all `MINERALS`, `TECHS`, `Good`s, `Domain`s, `PersonRole`s, `Work` kinds, `LandmarkKind`s and the landmark traits listed in `docs/spec/planet.md` (map them where the id differs, in a table `ALIASES`).

## Drift and grammaticalisation

- `drift` edges should come from real polysemies and real semantic change (think of CLICS colexifications and etymological dictionaries): bark/skin, tree/wood/fire, sun/day, moon/month, eye/spring/face, breath/soul/wind, know/see, grasp/understand, hot/angry, day/sky/god, stone/hammer/knife, horn/head, foot/leg,
  finger/ten, tooth/thorn, egg/testicle, hide/skin/boat, wide/generous, straight/right/law, poor/unhappy/bad, foreigner/enemy/guest, slave/people-name, silver/price/money, hearth/family, gate/city, to stand/to be, to go/to die, to eat/to destroy, to hold/to have, to turn/to become ... At least 900 edges. Give both
  directions only where both are natural.
- `GRAM_PATHS` in `gram.ts`: sources of function words and endings, from the grammaticalisation literature: back > behind > after; belly/heart/house > in; face/eye/forehead > before; head/top > over; foot > under; side/rib > beside; hand > by, with; go > future, to; come > from, past; finish > done; sit/stand/lie > ongoing; have > done; want > future; give > for, causative; take > with, object marker;
  say > that, evidential; one > a; that > the; this/that > he; people/all > plural; man > agent suffix; person/we > plural; body/head > self; not-exist/leave > not; and 'with' > 'and'. Each with weight and the kind of element it yields.
- `DERIVATIONS`: derivational patterns languages use, with semantics: agent ("one who Vs"), instrument, place, abstract, diminutive, augmentative, collective, adjective from noun ("having N", "like N"), verb from noun ("make N", "put N on"), causative, reciprocal, negative, ordinal, inhabitant ("man of X"), female counterpart.

## Helpers

`concept(id)`, `CONCEPTS`, `byField`, `available(techs, institutions, landscape): Concept[]`, `CORE` (a Swadesh-like list of 200 ids for comparison), `elicitation topics` for the speaker scenes: about thirty topics (`the river`, `the kitchen`, `kin`, `war`, `sickness`, `counting`, `the sky at night` ...) each with a dozen concepts that make sense to ask an old villager
about.

## Look at it

`cli concepts` prints counts per field, orphans (no drift in or out), missing ids, and can print any field as a table. Read every field once.

## Tests

Unique ids; every reference resolves; English forms present and irregulars plausible (spot list of 60); coverage of all ids used by the history contract; no cycles of identical `build`s; `CORE` has 200.
