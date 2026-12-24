/**
 * Small words: adverbs, cries, and the function words `f:<FuncId>` that hold clauses together. Columns: see rows.ts.
 *
 * What wears down into a function word stands in gram.ts, so the last column but one never leads to an `f:` id. The build
 * column says how a lost function word is patched up with ordinary means: `f:ask:what time` for "when".
 */
import { rows, verb } from './rows.ts';
import type { Concept, FuncEnglish } from './types.ts';

export const ADVERB = rows('adverb', `
now           | adv        | now [start]          | .60 17 |                      | today .1, at-once .1                           | f:dem:this time .5, f:dem:this moment .2
then          | adv        | then [start]         | .54 12 |                      | afterwards .2                                  | f:dem:that time .5, f:dem:that day .2
today         | adv        | today [end]          | .58 12 |                      | now .2                                         | f:dem:this day .7
yesterday     | adv        | yesterday [end]      | .68 7  |                      | long-ago .05, tomorrow .03                     | f:adp:before day .3, evening day .2, last day .2
tomorrow      | adv        | tomorrow [end]       | .52 8  |                      | afterwards .05                                 | second day .2, dawn day .2, new day .15
always        | adv        | always [mid]         | .46 10 |                      | forever .3, still .15                          | f:quant:all time .5, f:quant:all day .4, f:quant:all road .2
never         | adv        | never [mid neg]      | .42 7  |                      | nay .05                                        | f:quant:no time .4, f:neg always .3, f:neg once .3
often         | adv        | often [mid]          | .42 6  |                      | always .1, again .05                           | f:quant:many time .5, f:quant:many day .3
sometimes     | adv        | sometimes [mid]      | .40 4  |                      | perhaps .05                                    | f:quant:few time .3, one time .2, f:quant:other time .2
again         | adv        | again [end]          | .52 14 |                      | also .15, still .1                             | second time .4, two time .3, back time .1
still         | adv        | still [mid]          | .48 8  |                      | always .1, again .05                           | f:adp:to now .2
already       | adv        | already [mid]        | .42 8  |                      | now .1, formerly .05                           | f:done now .2, first now .1
not-yet       | adv        | not yet [mid neg]    | .46 6  |                      | never .03                                      | f:neg still .5, f:neg now .3
long-ago      | adv        | long ago [end]       | .46 6  |                      | formerly .3                                    | far day .4, old time .3, far time .3
at-once       | adv        | at once [end]        | .42 6  |                      | quickly .2, now .15, suddenly .1               | one moment .3, one breath .2, now now .2
afterwards    | adv        | afterwards [end]     | .44 8  |                      | then .25, tomorrow .05                         | f:adp:behind time .3, f:dem:that back .2
formerly      | adv        | formerly [mid]       | .42 5  |                      | long-ago .2                                    | front time .3, front day .2, first day .1
here          | adv        | here [end]           | .66 16 |                      | now .05                                        | f:dem:this place .6
there         | adv        | there [end]          | .62 14 |                      | then .1                                        | f:dem:that place .6
everywhere    | adv        | everywhere [end]     | .40 3  |                      |                                                | f:quant:all place .6, f:quant:every side .3
inside        | adv        | inside [end]         | .52 8  | @                    | house .03, belly .03                           | belly side .3, house side .2
outside       | adv        | outside [end]        | .52 8  | @                    | wilderness .1, foreign .05                     | door side .3, door place .3, field side .2
above         | adv        | above [end]          | .54 8  | @ +god               | up .3, sky .05, north .03                      | head side .4, top place .2, sky side .2
below         | adv        | below [end]          | .52 7  | @ +god               | down .3, underworld .05, south .03             | foot side .4, ground side .3, bottom place .3
up            | adv        | up [end]             | .58 10 | @                    | above .2, high .03                             | f:adp:to sky .3, f:adp:to top .3
down          | adv        | down [end]           | .56 10 | @                    | below .2, low .03                              | f:adp:to ground .3, f:adp:to bottom .3, f:adp:to valley .1
together      | adv        | together [end]       | .48 10 | @join                | also .05                                       | one place .4, one road .1
alone         | adv        | alone [end]          | .48 8  |                      | only .3                                        | one person .3, f:quant:all one .3
only          | adv        | only [mid]           | .44 14 |                      | alone .2                                       | f:adp:like one .3, f:neg f:quant:many .1
also          | adv        | also [mid]           | .46 15 |                      | again .15                                      | f:quant:all same .2, f:adp:along f:dem:that .2
perhaps       | adv        | perhaps [start]      | .42 7  |                      | sometimes .03                                  | f:ask:who know .3, f:neg know .2
truly         | adv        | truly [mid]          | .46 7  |                      | yes .1, amen .05                               | f:adp:with truth .3, true road .1
thus          | adv        | thus [start]         | .56 12 |                      | then .05, yes .05                              | f:adp:like f:dem:this .4, f:dem:this road .3
rightly       | adv        | well [end]           | .48 8  |                      | truly .05                                      | good road .2, f:adp:with justice .1
quickly       | adv        | quickly [end]        | .44 8  |                      | at-once .2                                     | swift foot .4, swift hand .2
secretly      | adv        | in secret [end]      | .42 3  |                      |                                                | secret place .2, night road .2, f:adp:under cloak .2
wholly        | adv        | completely [end]     | .42 6  |                      | truly .05                                      | f:adp:to end .4, full road .1
enough        | adv        | enough [end]         | .44 8  |                      | rightly .03                                    | full measure .4, full hand .1
in-vain       | adv        | in vain [end]        | .42 4  |                      |                                                | empty hand .4, f:adp:for wind .2, empty road .2
daily         | adv        | every day [end]      | .44 7  |                      | always .15                                     | f:quant:every day .6, day day .5
once          | adv        | once [end]           | .48 6  |                      | sometimes .1, formerly .1, one .05             | one time .6, one strike .1
forever       | adv        | forever [end]        | .44 8  | +god                 | always .3                                      | f:adp:to age .3, f:quant:all age .3, eternal day .2
suddenly      | adv        | suddenly [mid]       | .42 4  |                      | at-once .2                                     | one strike .2, eye strike .2
`);

export const CRY = rows('cry', `
yes           | cry        | yes                  | .52 10 |                      | truly .1, thus .05                             | thus f:cop .3, f:dem:that f:cop .2
nay           | cry        | no                   | .54 10 |                      | never .05                                      | f:neg f:cop .3
hail          | cry        | hail [to:to]         | .42 7  | @raised-arms         | farewell .05                                   | healthy f:cop .4, whole f:cop .3
farewell      | cry        | farewell [to:to]     | .40 5  |                      | hail .05                                       | good go .4, good road .3, peace go .3
woe           | cry        | woe [to:to]          | .52 6  | @mourner             | grief .05
amen          | cry        | so be it             | .42 4  |                      | truly .1, yes .1, end .05                      | thus f:cop .4
behold        | cry        | behold               | .46 6  | @eye                 | here .05                                       | see here .2
please        | cry        | please               | .40 7  |                      | yes .03                                        | f:link:if want .3, pity do .3, good heart .2
hush          | cry        | hush                 | .50 3  |                      | quiet .05
`);

/** Forms that English changes by case, number or sex; the table below gives only the first one. */
const FORMS: Record<string, Partial<FuncEnglish>> = {
  'f:pro:1sg': { obj: 'me', poss: 'my', own: 'mine', refl: 'myself' },
  'f:pro:2sg': { obj: 'you', poss: 'your', own: 'yours', refl: 'yourself' },
  'f:pro:3sg': {
    obj: 'him',
    poss: 'his',
    own: 'his',
    refl: 'himself',
    f: { s: 'she', obj: 'her', poss: 'her', own: 'hers', refl: 'herself' },
    n: { s: 'it', obj: 'it', poss: 'its', own: 'its', refl: 'itself' },
  },
  'f:pro:1pl': { obj: 'us', poss: 'our', own: 'ours', refl: 'ourselves' },
  'f:pro:2pl': { obj: 'you', poss: 'your', own: 'yours', refl: 'yourselves' },
  'f:pro:3pl': { obj: 'them', poss: 'their', own: 'theirs', refl: 'themselves' },
  'f:dem:this': { p: 'these' },
  'f:dem:that': { p: 'those' },
  'f:rel': {
    obj: 'whom',
    poss: 'whose',
    n: { s: 'which', obj: 'which', poss: 'whose', own: 'whose', refl: 'itself' },
  },
  'f:ask:who': { obj: 'whom', poss: 'whose', own: 'whose' },
  'f:cop': {
    verb: { s: 'be', third: 'is', past: 'was', pp: 'been', ing: 'being', first: 'am', pl: 'are', pastPl: 'were' },
  },
  'f:have': { verb: verb('have/had/had') },
};

function withForms(c: Concept): Concept {
  const more = FORMS[c.id];
  return more && c.pos === 'func' ? { ...c, en: { ...c.en, ...more } } : c;
}

export const FUNCTION = rows('function', `
# one adposition for each Role
f:adp:at      | func       | in                   | .56 60 | @inside
f:adp:to      | func       | to                   | .54 50
f:adp:from    | func       | from                 | .52 40
f:adp:through | func       | through              | .46 12 | @through
f:adp:with    | func       | with                 | .52 35
f:adp:along   | func       | with                 | .54 35 |                      | also .1                                        | f:adp:at side .2, f:adp:at hand .1
f:adp:for     | func       | for                  | .48 30 |                      |                                                | f:adp:to front .1, f:adp:at name .1
f:adp:against | func       | against              | .44 12 | @opposite            |                                                | f:adp:to face .2
f:adp:because | func       | because of           | .42 14 |                      |                                                | f:adp:from hand .2, f:adp:from cause .2
f:adp:about   | func       | about                | .42 10 |                      |                                                | f:adp:over word .2
f:adp:in-time | func       | in                   | .50 25
f:adp:during  | func       | for                  | .44 10 |                      |                                                | f:quant:all time .2
f:adp:like    | func       | like                 | .50 18 | @equal               | thus .1, same .05
f:adp:under   | func       | under                | .56 12 | @below               | below .2, low .03                              | f:adp:at foot .2, f:adp:at shadow .1
f:adp:over    | func       | over                 | .56 14 | @above               | above .2, high .03                             | f:adp:at head .3, f:adp:at back .1
f:adp:before  | func       | before               | .52 14 |                      | formerly .1, front .05                         | f:adp:at face .3, f:adp:at eye .2
f:adp:behind  | func       | behind               | .52 8  |                      | afterwards .2, back .03                        | f:adp:at back .3, f:adp:at footprint .1
f:adp:between | func       | between              | .52 8  | @between             | middle .1                                      | f:adp:at middle .3, f:adp:at heart .1
f:adp:price   | func       | for                  | .42 10 |                      |                                                | f:adp:at place .2, f:adp:at price .2
f:adp:as      | func       | as                   | .44 10 |                      |                                                | f:adp:at place .2
f:adp:by      | func       | by                   | .44 14 |                      |                                                | f:adp:at hand .2, f:adp:at name .1
f:adp:without | func       | without              | .44 8  |                      |                                                | f:neg f:adp:along .3, f:adp:at outside .1
# one linker for each Link, and the joints between equal clauses
f:link:when   | func       | when                 | .50 25 |                      |                                                | f:adp:at time .2, f:adp:at day .2
f:link:because | func      | because              | .44 16 |                      |                                                | f:dem:that cause .2, f:adp:from f:dem:that .1
f:link:if     | func       | if                   | .48 20 |                      | perhaps .03
f:link:until  | func       | until                | .42 10 |                      | still .03                                      | f:adp:to end .1, f:adp:to time .1
f:link:so-that | func      | so that              | .42 12 |                      |                                                | f:adp:for f:dem:that .2
f:link:after  | func       | after                | .46 12 |                      | afterwards .1                                  | f:adp:behind f:dem:that .2
f:link:before | func       | before               | .46 8  |                      | formerly .05                                   | f:neg still .05, f:adp:before f:dem:that .2
f:link:although | func     | although             | .38 5  |                      |                                                | f:link:if also .4, also f:link:if .3
f:link:as     | func       | as                   | .46 10 |                      | thus .05                                       | f:adp:like f:dem:that .2
f:link:while  | func       | while                | .42 8  |                      |                                                | f:dem:that time .1, f:adp:in-time f:dem:that .1
f:link:and    | func       | and                  | .56 90 |                      | also .2
f:link:or     | func       | or                   | .48 14 |                      |                                                | f:link:if f:neg .2
f:link:but    | func       | but                  | .44 22 |                      | only .05
f:link:then   | func       | then                 | .48 25 |                      | then .2, afterwards .05
f:link:that   | func       | that                 | .48 40 |                      | thus .03
# the verb phrase
f:neg         | func       | not                  | .72 60 |                      | nay .1
f:proh        | func       | do not               | .54 12 |                      | nay .05                                        | f:neg f:opt .2
f:q           | func       | whether              | .44 14
f:cop         | func       | be                   | .74 70 |                      | live .03, stay .03
f:have        | func       | have                 | .52 40 |                      | hold .05, own .05                              | f:adp:to f:cop .2, f:adp:along f:cop .2
f:opt         | func       | may                  | .42 14
f:fut         | func       | will                 | .40 25
f:done        | func       | have                 | .42 25 |                      | already .05
f:heard       | func       | they say             | .40 8  |                      |                                                | f:pro:3pl say .2
# the noun phrase
f:art:def     | func       | the                  | .42 90
f:art:indef   | func       | a                    | .42 50
f:dem:this    | func       | this                 | .72 45 |                      | here .05, now .02                              | f:dem:that here .2, behold f:dem:that .1
f:dem:that    | func       | that                 | .74 45 |                      | there .05, then .02                            | f:dem:this there .2, behold f:dem:this .05
f:rel         | func       | who                  | .48 30
f:gen         | func       | of                   | .48 60
f:more        | func       | more                 | .50 14 |                      | again .05, also .03
f:very        | func       | very                 | .40 20 |                      | truly .05
f:total       | func       | total                | .44 8  |                      | end .03                                        | f:quant:all together .3, together f:cop .1
f:ord         | func       | -th                  | .40 6
# persons
f:pro:1sg     | func       | I                    | .92 100
f:pro:2sg     | func       | you                  | .88 80
f:pro:3sg     | func       | he                   | .62 90
f:pro:1pl     | func       | we                   | .80 45 |                      |                                                | f:pro:1sg f:pro:3pl .1, f:pro:1sg f:quant:other .1
f:pro:2pl     | func       | you                  | .76 25 |                      |                                                | f:pro:2sg f:quant:all .3, f:pro:2sg f:quant:other .1
f:pro:3pl     | func       | they                 | .58 55 |                      |                                                | f:pro:3sg f:quant:all .3
# questions
f:ask:who     | func       | who                  | .86 20 |                      |                                                | f:ask:what person .2
f:ask:what    | func       | what                 | .86 30
f:ask:where   | func       | where                | .66 14 |                      |                                                | f:ask:what place .5
f:ask:when    | func       | when                 | .56 8  |                      |                                                | f:ask:what time .5, f:ask:what day .3
f:ask:why     | func       | why                  | .44 10 |                      |                                                | f:adp:for f:ask:what .5, f:ask:what cause .4, f:ask:what word .1
f:ask:how-many | func      | how many             | .56 7  |                      |                                                | f:ask:what f:quant:many .5, f:ask:what measure .2, f:ask:what number .2
# how much and how many
f:quant:all   | func       | all                  | .60 30 |                      | whole .15, always .02                          | f:neg remainder .05
f:quant:many  | func       | many                 | .56 22 | @many                | often .05, rich .02
f:quant:few   | func       | few                  | .50 8  |                      | small .1, poor .02                             | f:neg f:quant:many .4
f:quant:every | func       | every                | .46 14 |                      |                                                | f:quant:all one .3, one one .3
f:quant:no    | func       | no                   | .50 10 |                      | nay .05, empty .02                             | f:neg one .5
f:quant:other | func       | other                | .64 16 |                      | second .1, different .15, foreign .05
f:quant:half  | func       | half                 | .66 9  | @half =1/2           | side .05, middle .05
`).map(withForms);
