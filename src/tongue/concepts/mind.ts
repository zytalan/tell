/** Feelings, thought and the senses, and everything that is done with words. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const FEELING = rows('feeling', `
love          | n abstract | love~                | .54 9  | @heart +person+god   | desire .3, pity .15, beloved .15, joy .05      | abstract(to-love) .7, heart fire .1
to-love       | v trans    | love                 | .54 14 | @heart +person+god   | want .25, kiss .15, to-pity .1, choose .05     | heart give .3, heart hold .2, heart tie .15
beloved       | adj        | beloved              | .48 7  | +person              | precious .25, friend .15, sweet .05            | patient(to-love) .7, heart sweet .15
hate          | v trans    | hate                 | .48 6  |                      | despise .2, refuse .2, to-curse .05            | f:neg to-love .3, bad see .3, heart turn .1
anger         | n abstract | anger~               | .44 6  | +god                 | grief .15, storm .05, fire .05                 | abstract(angry) .6, heart fire .3, hot heart .2, nose fire .2, red face .1
angry         | adj        | angry                | .44 7  |                      | mad .2, cruel .1, sad .1, hot .05, bitter .05  | having(anger) .5, heart hot .3, belly hot .1
fear          | n abstract | fear~                | .48 7  |                      | danger .15, honour .05                         | abstract(to-fear) .7, heart shake .2, cold heart .1
to-fear       | v trans    | fear                 | .50 10 |                      | to-honour .15, worship .1, worry .1, flee .1, shake .05 | heart shake .2, heart fall .15
joy           | n abstract | joy                  | .48 8  | +person+god          | game .05, feast .05, love .03                  | abstract(rejoice) .5, abstract(glad) .4, sweet heart .2, heart light .15
rejoice       | v intr     | rejoice              | .46 7  | @dancer              | laugh .2, play .1, sing .05, shine .03         | make(joy) .4, become(glad) .3, heart shine .2, heart open .15
glad          | adj        | glad                 | .44 7  |                      | sated .05, bright .05, beautiful .03           | having(joy) .5, heart good .3, heart sweet .3
sad           | adj        | sad                  | .44 6  |                      | sick .1, heavy .1, bitter .1, dark .05, poor .03 | having(grief) .5, heart heavy .3, heart sick .2, heart dark .15
grief         | n abstract | grief                | .46 6  | @mourner             | pain .2, anger .05, lament .05                 | heart pain .5, abstract(sad) .5, abstract(mourn) .3, heavy heart .2
weep          | v intr     | weep/wept/wept       | .58 8  | @eye-with-tears      | mourn .3, shout .15, call .05, flow .03        | tear pour .4, eye flow .2, make(tear) .2
laugh         | v intr     | laugh                | .62 8  |                      | mock .3, play .15, rejoice .15                 | tooth show .2, voice shake .05
shame         | n abstract | shame~               | .48 4  |                      | insult .1, sin .05, grief .05, fear .05        | red face .4, face fall .3, black face .2
hope          | n abstract | hope                 | .44 6  |                      | desire .15                                     | abstract(to-hope) .7, heart light .1
to-hope       | v say-that | hope [p:for comp:that] | .44 7 |                     | wait .3, want .15, trust .1, think .1          | good wait .3, heart wait .2, good look .1
desire        | n abstract | desire               | .48 5  |                      | love .25, envy .1, hunger .05                  | abstract(want) .6, heart hunger .4, heart thirst .2
want          | v want-to  | want [comp:to]       | .48 20 |                      | seek .15, to-love .1, need .1, must .1, request .1, choose .05 | heart seek .2, heart go .15
pity          | n abstract | pity~                | .46 4  |                      | love .15, gift .05, grief .05                  | abstract(to-pity) .6, soft heart .3, womb pain .2
to-pity       | v trans    | pity                 | .46 5  |                      | forgive .2, to-love .15, save .05, weep .03    | apply(pity) .4, heart suffer .15
envy          | n abstract | envy~                | .42 3  |                      | desire .15, anger .1                           | evil eye .4, bad eye .4, bitter eye .2
trust         | v trans    | trust                | .46 7  |                      | believe .35, to-hope .15, lean .05             | heart lean .3, heart put .2, back lean .2
comfort       | v trans    | comfort              | .42 4  |                      | heal .15, to-help .1                           | heart speak .3, heart heal .3, grief loosen .2, causative(rest) .2, make(quiet) .2
worry         | v intr     | worry                | .42 5  |                      | to-fear .2, think .15, suffer .1               | heart eat .3, heart burn .2, heart suffer .2, bad think .2
despise       | v trans    | despise              | .42 4  |                      | hate .25, mock .2, refuse .1                   | small see .4, down look .4, low see .2
to-honour     | v trans    | honour               | .44 7  | @kneeling-person     | praise .2, worship .2, obey .1, to-fear .1     | make(great) .3, make(heavy) .3, name lift .2, high see .2
suffer        | v trans    | suffer               | .44 6  |                      | carry .15, let .1, to-work .05                 | pain carry .5, pain eat .2, pain see .15
kiss          | v trans    | kiss                 | .56 4  | @couple              | to-smell .1, suck .1, greet .1, to-love .1     | mouth give .3, lip give .2, mouth touch .2
embrace       | v trans    | embrace              | .46 3  | @couple              | hold .2, surround .1, to-love .1               | arm hold .4, neck hold .3, arm put .2
`);

export const MIND = rows('mind', `
mind          | n abstract | mind                 | .46 8  | @head                | heart .3, soul .2, wisdom .15, plan .1         | abstract(think) .3, inside heart .2
know          | v say-that | know/knew/known [comp:that] | .74 20 | +god           | understand .3, can .2, recognise .2, remember .05, see .05 | heart f:have .15
think         | v say-that | think/thought/thought [comp:that] | .52 16 | @head          | believe .25, remember .15, to-count .05, say .05, worry .05 | heart say .4, heart weigh .2, belly speak .1
understand    | v trans    | understand/understood/understood | .46 10 |                | know .3, hear .15, learn .1                    | word seize .3, heart hear .2, mind seize .2
remember      | v trans    | remember             | .50 9  | +person+god          | think .15, keep .1, mourn .05, know .05        | heart keep .3, heart bring .2, name keep .15, back think .15
forget        | v trans    | forget/forgot/forgotten | .48 7 |                    | lose .15, leave .1, forgive .1                 | heart lose .4, heart leave .2, mind go-out .1
believe       | v say-that | believe [comp:that]  | .44 8  |                      | trust .3, think .25, to-hope .05, agree .05    | heart put .4, heart give .3, true hold .2
see           | v trans    | see/saw/seen         | .80 24 | @ +person+god        | know .3, look .2, understand .2, find .1, visit .05 | eye take .1
look          | v trans    | look [p:at]          | .52 12 | @eye                 | see .3, to-guard .15, seek .15, wait .1        | eye put .3, eye throw .2, eye turn .2
hear          | v trans    | hear/heard/heard     | .78 17 | @ear +person+god     | obey .2, understand .15, to-smell .05, know .03 | ear take .15, ear put .1
to-smell      | v trans    | smell/smelt/smelt    | .56 3  | @nose                | kiss .1, breathe .05, taste .05                | nose take .3, smell take .3
smell         | n abstract | smell                | .52 4  | @nose                | perfume .15, smoke .05, wind .03               | abstract(to-smell) .6, nose wind .1
taste         | v trans    | taste                | .52 4  | @tongue              | try .2, eat .1, touch .05                      | tongue touch .4, tongue try .3, mouth try .2
touch         | v trans    | touch                | .52 6  | @hand                | seize .1, strike .1, arrive .05, to-hurt .03   | hand put .4, finger put .2
seek          | v trans    | seek/sought/sought   | .52 9  |                      | want .2, ask .15, find .05, to-hunt .05, request .05 | footprint follow .4, look go .1
find          | v trans    | find/found/found     | .56 12 |                      | meet .15, learn .05, know .05, take .05        | eye fall .15, seek see .1, road meet .1
show          | v ditrans  | show/showed/shown    | .48 10 |                      | teach .2, give .05, appear .05                 | causative(see) .7, see give .3, eye give .2
to-hide       | v trans    | hide/hid/hidden      | .56 7  |                      | cover .2, bury .1, keep .1, steal .05          | make(secret) .3, secret put .3, dark put .2
recognise     | v trans    | recognise            | .44 5  |                      | know .3, remember .15, see .1                  | again know .5, face know .4
choose        | v trans    | choose/chose/chosen  | .54 7  | +person+god          | want .1, to-love .1, gather .05, taste .05     | good take .3, eye take .2
decide        | v want-to  | decide [comp:to]     | .42 6  |                      | to-judge .2, choose .1, cut .05, finish .05    | word cut .4, word put .3, heart cut .2
plan          | n abstract | plan                 | .42 5  |                      | advice .2, mind .1                             | patient(think) .3, heart road .1
cause         | n abstract | cause                | .44 6  |                      | thing .25, lawsuit .15, beginning .1, crime .1 | thing root .2, word root .1
truth         | n abstract | truth                | .50 8  | @feather +person+god | justice .25, law .05                           | abstract(true) .7, true word .4, straight word .3
mistake       | n abstract | mistake              | .44 5  |                      | sin .2, crime .1, lie .05                      | abstract(wander) .4, crooked work .2, foot fall .15
can           | v want-to  | can/could/been able to [comp:bare modal inf:be_able_to] | .56 18 |                | know .1                                        | power f:have .3, hand arrive .2
must          | v want-to  | must/had to/had to [comp:bare modal inf:have_to] | .48 14 |                | owe .15, need .15                              | yoke carry .1
try           | v want-to  | try [comp:to]        | .48 8  |                      | taste .1, seek .1, begin .03                   | power put .3, work seek .1
`);

export const SPEECH = rows('speech', `
speak         | v speech   | speak/spoke/spoken   | .64 20 | @ +person            | say .25, call .1, pray .05                     | word do .2, word throw .15, voice give .15, mouth open .3
say           | v say-that | say/said/said [comp:that] | .66 34 | @speak +god     | speak .25, tell .25, think .1, to-order .05    | word make .2
tell          | v say-that | tell/told/told [r:- comp:that] | .54 18 | @speak         | say .2, to-count .15, to-order .1, teach .05   | word give .4, causative(hear) .2, story say .2, word carry .15
word          | n abstract | word                 | .58 16 | @speak +person+god   | thing .25, language .15, story .1, vow .1, message .1, name .05, lawsuit .05, order .05 | patient(say) .4, patient(speak) .3, mouth child .05
language      | n abstract | language             | .52 9  | @tongue              | word .15, people .05, voice .05                | abstract(speak) .4, people tongue .3, mouth word .2, people word .2
voice         | n abstract | voice                | .56 7  | @mouth               | word .15, language .1, throat .05, song .05    | throat wind .3, abstract(call) .3, throat breath .2
ask           | v speech   | ask [r:-]            | .56 14 | @speak               | request .35, seek .15, pray .05, invite .05    | word seek .3, know want .1
request       | v ditrans  | request [r:from]     | .44 10 | @open-hand           | pray .2, want .1, need .05, invite .05         | f:adp:for ask .3, gift seek .3, give say .2
answer        | v speech   | answer [r:-]         | .48 9  | @speak               | promise .1, give-back .05, agree .05           | word give-back .5, back say .4, word turn .3
call          | v trans    | call                 | .56 16 | +god                 | to-name .3, shout .25, invite .2, proclaim .1, sing .05 | voice throw .3, voice give .3
name          | n abstract | name                 | .90 18 |                      | glory .2, person .05, word .05, sign .05       | patient(call) .05
to-name       | v trans    | name [as:-]          | .48 8  |                      | call .25, appoint .1                           | name give .5, name put .5, name call .3, apply(name) .3
shout         | v intr     | shout                | .46 7  |                      | call .25, weep .1, proclaim .1, sing .05       | voice lift .4, loud call .4, loud speak .2
be-silent     | v state    | be silent            | .52 6  |                      | rest .1, hear .1, to-hide .1, sleep .05        | mouth close .4, mouth hold .3, word hold .2
promise       | v say-that | promise [r:- comp:that] | .42 7 | @clasped-hands     | swear .2, give .05, agree .1                   | word give .3, f:adp:before say .2, hand give .15
greet         | v trans    | greet                | .46 8  | @raised-arms         | bless .2, praise .05, kiss .05, call .05       | peace ask .4, peace say .4, hail say .3, health ask .3
thank         | v trans    | thank [because:for about:for] | .40 5 |                 | bless .2, praise .2, pay .05                   | gift remember .3, good remember .2, heart give-back .2
praise        | v trans    | praise [because:for about:for] | .44 8 | @raised-arms +god | to-honour .2, sing .15, bless .15, greet .1  | name lift .3, big say .3, glory say .3, make(great) .2
blame         | v trans    | blame [because:for about:for] | .42 5 |                 | accuse .3, to-curse .1, to-quarrel .1, punish .05 | crime give .3, f:adp:against say .2
mock          | v trans    | mock                 | .44 4  |                      | laugh .15, deceive .15, despise .15, play .05  | f:adp:against laugh .4, tongue show .15
insult        | n abstract | insult               | .42 5  |                      | shame .25, curse .15, crime .05                | abstract(despise) .4, shame word .4, abstract(mock) .3, dung word .1
quarrel       | n abstract | quarrel              | .42 5  | @fight               | lawsuit .25, war .15, battle .1                | abstract(to-quarrel) .6, word war .3
to-quarrel    | v intr     | quarrel [against:with] | .42 4 | @fight              | fight .3, hate .1, shout .1                    | word fight .4, reciprocal(shout) .3, reciprocal(bite) .2
advice        | n abstract | advice~              | .42 5  |                      | plan .25, council .15, wisdom .1               | abstract(advise) .6, good word .4, wise word .3
advise        | v want-to  | advise [comp:to]     | .42 5  |                      | warn .15, teach .15, to-order .1               | advice give .5, plan give .3, wise say .2
warn          | v say-that | warn [r:- comp:that] | .42 4  |                      | forbid .15, teach .1, tell .1                  | danger say .4, ear open .3, danger show .3, causative(to-guard) .2
forbid        | v want-to  | forbid/forbade/forbidden [comp:to] | .42 4 |                 | refuse .2, close .1, cease .05                 | f:proh say .5, road close .3, f:neg let .3
let           | v want-to  | let/let/let [comp:bare] | .46 12 |                   | leave .3, release .2, give .1                  | road give .4, road open .3
to-lie        | v say-that | lie [comp:that]      | .52 5  |                      | deceive .35                                    | false say .5, lie say .4, crooked speak .3
lie           | n abstract | lie                  | .50 4  |                      | story .1, mistake .1, crime .05                | false word .6, abstract(to-lie) .5, crooked word .3, empty word .3
story         | n abstract | story                | .46 7  |                      | news .1, word .1, lie .1, account .1           | patient(tell) .5, old word .3, ancestor word .2, long word .2
news          | n abstract | news~                | .44 7  | @runner              | message .3, story .15, word .15                | new word .5, patient(hear) .4, new thing .2
message       | n abstract | message              | .44 8  | @runner              | letter .25, news .2, order .15, word .1        | patient(send) .5, messenger word .4, send word .3
proverb       | n abstract | proverb              | .42 2  |                      | story .15, riddle .1                           | elder word .4, father word .3, people word .2
riddle        | n abstract | riddle               | .42 1  | @maze                | secret .1, proverb .1                          | dark word .4, secret word .3, word knot .3, word game .2
invite        | v trans    | invite               | .42 5  |                      | call .25, request .1                           | house call .4, feast call .4, guest call .3, come say .2
agree         | v intr     | agree                | .44 7  | @clasped-hands       | promise .15, join .05, believe .05             | mouth join .3, word join .3, same say .3, heart join .3
refuse        | v want-to  | refuse [comp:to]     | .42 6  |                      | hate .15, to-rebel .05, leave .05              | f:neg say .4, f:neg want .4, head shake .2, back turn .2
complain      | v say-that | complain [comp:that] | .40 5  |                      | weep .15, accuse .15, shout .05                | pain say .4, bitter speak .3, heart pour .2
proclaim      | v say-that | proclaim [comp:that] | .40 4  | @trumpet             | call .15, to-order .15, shout .1, praise .1    | loud say .4, causative(hear) .3, street say .2, f:quant:all tell .2
`);
