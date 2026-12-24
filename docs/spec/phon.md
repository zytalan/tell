# Spec: phonology and sound change

Folder `src/tongue/phon`. `segments.ts` exists and is final (append only). Form encoding: see the comment on `Form` in `src/tongue/types.ts`. Tests `test/phon*.test.ts`, commands `tools/commands/sca.ts` and
`tools/commands/phon.ts`.

This is the heart of the project. Six thousand years of sound laws must turn a small set of invented founder languages into families that a historical linguist would
find believable: regular correspondences, lost conditioning environments, chain shifts, words that wear down but stay words.

## 1. Rendering and parsing (`ipa.ts`)

`ipa(form)` with stress mark before the stressed *syllable* (ˈ) and tone diacritics; `scholar(form)` and `plain(form)` for transliteration and for names in English
(`plain` should be easy on the eye: no doubled digraph clutter, sensible vowels, `nameCase(form)` capitalises); `parse(ipa): Form` for tests, tools and player
input, tolerant of `g`/`ɡ`, tie bars, `'`; `bare(form)` strips tone and stress.

## 2. Rule notation (`sca.ts`)

A parser, compiler and formatter for sound laws in the notation of handbooks. The simulation, the catalogue and *the player* use the same notation, so errors must come back as readable
messages with positions.

```
p t k > b d g / V_V                    lists map position by position
[+stop -voice] > [+voice] / V_[+son]   features; missing results leave the segment unchanged
s > h / #_                             word edge
V[-stress] > 0 / C_C#                  bracket after a class narrows it; 0 (or ∅) is nothing
0 > e / #_s[+stop]                     insertion
V h > V: / _C                          sequences on the left, copies and length on the right
(V)(N) > 1[+nasal] 0 / _{C #}          numbered groups; braces for alternatives
(C)(L) > 2 1 / V_#                     metathesis
a > e / _C0[+front +high]              C0 = any number of consonants, optional items in parentheses with ?
k > tʃ / _[+front] ! s_                exceptions after !
a..o : i..u  (harmony)                 iterative rules marked with > > (apply until nothing changes) and a direction option
```

Classes: `V C N` (nasals) `L` (liquids) `G` (glides) `T` (voiceless stops) `D` (voiced stops) `S` (fricatives) `P` (all stops) `K` (velars), `#` edge, `.` syllable break. Features cover at least: syllabic, stop, affricate, fricative,
sonorant, nasal, lateral, rhotic, glide, voice, aspirated, ejective, implosive, labialized, palatalized, pharyngealized, labial, coronal, dorsal, velar, uvular, guttural, high, mid, low, front, central, back, round, long, stress, tone values, heavy (of a syllable). Design the details; document them at the top of the file with examples, because this text will be shown to players.

All matches of a rule in a word are found against the *input* and applied simultaneously (iterative rules excepted). A changed segment keeps tone and stress when it stays a vowel; when a stressed vowel is deleted the stress moves to a
neighbouring syllable, and when a toned vowel is deleted its tone is lost unless a law says otherwise.

`compile(rule: string): Rule`, `apply(rule, form): Form`, `applyLaw(law: SoundLaw, forms: Form[]): Form[]` (batch, fast), `format(rule)`. Speed matters: a law over a lexicon of 1200 words in about 1 ms. Use lookup tables indexed by segment code (4096 entries) and avoid allocation per
word. Cache compiled rules by source text.

## 3. Syllables, stress, tone (`syllable.ts`)

Syllabification by sonority with maximal legal onsets (legality learned from word beginnings of the language or by general sonority rules), weight, `assignStress(form, rule: StressRule)`, `syllables(form)`.

## 4. Phonotactics (`phonotactics.ts`)

- `foundPhonology(rng): Phonology`: the sound system of a founder language. Typologically sane and varied: small, average and large inventories (12 to 45 consonants-plus-vowels), implicational universals (voiced stops
  imply voiceless, mid vowels imply corner vowels, ejectives and aspirates in series, few languages with clicks-like oddities: none), syllable shapes from CV to CCVCC, a stress rule, occasionally tone or vowel harmony. Each founder should have a recognisable *sound* of its
  own. Frequency of segments is skewed as in real languages.
- `coin(rng, phonotactics, {syllables?, kind})`: new roots that sound native. For founders, from the Phonology. For later stages, from `learn(forms)`: onset, nucleus, coda and transition statistics of the current
  lexicon, so that a language keeps sounding like itself as it changes.
- `adapt(form, phonotactics)`: loanword nativisation. Nearest available segment by feature distance, repair of illegal clusters and codas by epenthesis or deletion according to the borrower's habits,
  native stress.

## 5. The catalogue (`laws.ts`)

At least a hundred schemata of attested changes in families: lenition and fortition (spirantisation, voicing, debuccalisation, loss), palatalisations of several kinds and depths, assimilation of place, voice and nasality, dissimilation (Grassmann-like), final devoicing and
loss, cluster simplification, prothesis and anaptyxis, syncope, apocope, vowel reduction, compensatory lengthening, degemination and gemination, nasal loss with nasalisation, monophthongisation and diphthongisation, chain shifts of consonants (Grimm-like, High German-like)
and vowels (great-shift-like, front-raising, back-fronting), umlauts (i, a, u), harmony spreading, rhotacism, lambdacism, l-vocalisation, satem and centum treatments, labiovelar outcomes (kʷ > p, > k), s > h, h loss, glottalisation, laryngeal-like loss with colouring, tonogenesis from codas and from onset voicing, tone mergers,
depalatalisation, retroflexion after r, fortition of glides, initial stress laws like Verner's.

Each schema: `id`, `name`, `family`, `weight(state)` (0 when it has nothing to act on; depends on inventory, stress type, syllable structure, neighbours), `instances(rng, state)` (choose targets and environments that exist in the language: a palatalisation of velars before front vowels may or may not include /a/-like fronts, may stop at tʃ or go on
to s), `gloss` in one plain sentence. Rate modifiers: laws that undo each other should not alternate; a language that has begun to weaken intervocalic stops keeps going in that direction for a while (drift).

`proposeLaw(rng, state: PhonState, opts): SoundLaw | null` picks one that leaves a workable language. Test the effect on the actual lexicon: reject or tame a law that creates too much homophony, too short words, an unusable inventory (fewer than about 11 or more than about 55 distinct segments), or no effect. A law
should touch between 2 % and 60 % of words. `PhonState` holds forms with frequencies, inventory, stress rule and recent law families; design it so the evolution driver can keep it up to date cheaply.

## 6. Comparison (`compare.ts`)

`align(a, b): [number | null, number | null][]` by feature-weighted edit distance, `similarity(a, b): 0..1`, `correspondences(pairs: [Form, Form][]): table` with counts and environments. The desk (player tools) and the
evaluation of dialect distance will use these.

## Look at it

- `cli sca --rules "p t k > b d g / V_V; V > 0 / _#" pater mater kaput` prints derivations.
- `cli phon --seed x --years 6000` founds a language, coins 200 words, runs `proposeLaw` about once in 70 years, and prints: the inventory at the start and every 1500 years, the list of laws with dates and notation, and thirty words at the
  start, middle and end. Read it as a historical linguist would. Would you believe the daughter? Are laws varied between seeds? Do words stay between 2 and 9 segments? Does it end in mush? Iterate until you would defend it in a seminar.
- `cli phon --family` splits a founder into three daughters at year 1500, evolves each to 6000, and prints cognates side by side with their correspondences.

## Tests

The rule engine deserves the most: a table of at least eighty cases of notation against expected outputs, including simultaneous application, edges, stress and tone survival, insertion, metathesis, harmony, exceptions and error messages; Grimm + Verner on a few Proto-Indo-European words and a few Latin to
Spanish or French derivations as integration tests. Determinism. Statistical checks over twenty seeds: inventory size, word length, homophony below 6 %, share of words changed per law, all catalogue schemata compile and each fires for at least one founder.
