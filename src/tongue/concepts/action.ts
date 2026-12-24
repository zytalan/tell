/** What hands do: giving, taking and keeping; making and breaking. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const GIVING = rows('giving', `
give          | v ditrans  | give/gave/given      | .78 30 | @ +person+god        | pay .1, let .1, put .1, sell .05
take          | v trans    | take/took/taken      | .66 26 | @hand                | seize .25, receive .15, hold .15, bring .1, buy .1, marry .05, conquer .05 | hand seize .2
bring         | v ditrans  | bring/brought/brought | .62 22 | @carry              | carry .2, give .15, to-lead .15                | causative(come) .5, take come .5, hold come .2
send          | v ditrans  | send/sent/sent       | .56 17 |                      | to-order .1, throw .1, let .05, write .03      | causative(go) .5, road put .2
receive       | v trans    | receive              | .48 12 | @open-hand           | take .25, hear .05, greet .05, agree .05       | hand hold .2, give take .2
give-back     | v ditrans  | give back/gave back/given back | .48 8 |                 | pay .2, return .15, answer .1, vomit .05       | back give .6, causative(return) .5, again give .3
deliver       | v ditrans  | deliver              | .42 8  |                      | bring .2, pay .1, betray .1, give .1           | hand give .3, bring give .3, causative(arrive) .3
put           | v trans    | put/put/put          | .58 20 |                      | set-up .2, leave .1, throw .05                 | causative(sit) .3, causative(lie-down) .2
hold          | v trans    | hold/held/held       | .60 14 | @fist                | keep .25, seize .1, own .1                     | hand f:have .4
keep          | v trans    | keep/kept/kept       | .50 12 |                      | to-guard .25, hold .15, own .1, protect .1     | hold stay .2, hold sit .1
seize         | v trans    | seize                | .50 9  | @fist                | take .2, hold .2, catch .15, conquer .1, understand .1 | hand close .3, hand throw .2
catch         | v trans    | catch/caught/caught  | .48 7  | @net                 | seize .3, to-hunt .1, to-fish .05, find .05    | trap take .3, net take .3
gather        | v trans    | gather               | .54 9  | @basket              | assemble .25, reap .15, keep .05, read .05     | together put .5, heap make .3, one put .2
divide        | v trans    | divide [for:among]   | .52 6  | @split               | split .2, cut .15, to-judge .05                | share make .4, two make .3, make(share) .3
share         | n thing    | share                | .52 8  | @half                | piece .25, fate .15, inheritance .1, ration .1, side .05 | patient(divide) .6, patient(cut) .2
gift          | n thing    | gift                 | .52 9  | @give +person+god    | offering .15, tribute .15, reward .1, dowry .05, price .05 | patient(give) .7, guest thing .2
thing         | n thing    | thing                | .52 22 |                      | goods .1, word .1, deed .05, tool .05, cause .05, property .05 | patient(make) .1
property      | n stuff    | property~            | .44 8  |                      | goods .15, cattle .1, land .1, house .05, inheritance .05 | patient(own) .6, own thing .4, patient(hold) .2
own           | v trans    | own                  | .46 9  |                      | hold .15, to-rule .15                          | thing hold .4, lord f:cop .1
lose          | v trans    | lose/lost/lost       | .48 9  |                      | forget .1, leave .1, destroy .05, die .05      | f:neg find .4, hand fall .3
leave         | v trans    | leave/left/left      | .52 14 |                      | let .15, depart .15, forget .05, divorce .05, go-out .05 | f:adp:behind put .3, back turn .3
save          | v trans    | save                 | .44 9  | +person+god          | to-help .2, release .15, heal .1, protect .1, keep .1 | causative(survive) .4, causative(live) .3, death pull .2, make(whole) .2
help          | n abstract | help~                | .46 8  | +person+god          | ally .1, army .05, friend .05, hand .05        | abstract(to-help) .7
to-help       | v trans    | help                 | .46 10 | @clasped-hands +person | save .15, protect .1, serve .1               | hand give .4, side stand .4, back hold .3, f:adp:along stand .2
serve         | v trans    | serve                | .46 9  | @bowl +person+god    | to-work .15, worship .15, obey .15, to-help .1, wait .05 | f:adp:before stand .4, make(servant) .1
protect       | v trans    | protect [against:against] | .44 9 | @shield +person+god | to-guard .25, cover .15, save .15, to-help .1 | shadow give .3, shield put .3, apply(shield) .3, wing cover .2
use           | v trans    | use                  | .42 8  |                      | to-work .1, eat .05, need .05                  | hand do .2, f:adp:with work .2
need          | v trans    | need                 | .44 9  |                      | must .3, want .15, lack .15                    | lack suffer .3
lack          | v trans    | lack                 | .44 6  |                      | need .25, decrease .05, die .02                | f:neg f:have .5
entrust       | v ditrans  | entrust              | .40 4  |                      | appoint .15, trust .15, give .1, to-order .1   | trust give .4, keep give .3, hand put .3
reward        | n thing    | reward               | .42 5  |                      | wage .2, gift .15, price .15, profit .05       | good price .3, work gift .3, honour gift .3, joy gift .2
`);

export const MAKING = rows('making', `
make          | v trans    | make/made/made       | .68 28 |                      | do .35, build .15, create .15, to-work .05     | hand do .2
do            | v trans    | do/did/done          | .64 28 |                      | make .35, to-work .1
build         | v trans    | build/built/built    | .56 14 | @brick               | set-up .1, make .15, create .1                 | house make .3, stone put .3, clay put .1, high make .1
create        | v trans    | create               | .44 5  | @potters-wheel +god  | make .15, give-birth .15, begin .1, build .05  | first make .4, causative(become) .3, new make .2
break         | v trans    | break/broke/broken   | .58 13 | @split               | destroy .25, split .15, cut .1, defeat .05, open .05 | piece make .3, two strike .2
cut           | v trans    | cut/cut/cut          | .58 13 | @knife               | break .1, slaughter .1, reap .1, divide .1, decide .1, kill .05 | knife strike .3, knife pull .1
split         | v trans    | split/split/split    | .52 5  | @                    | divide .15, to-tear .15, break .1, open .05    | two cut .3, axe strike .3
to-tear       | v trans    | tear/tore/torn       | .50 4  |                      | split .15, pull .1, break .1, plunder .05, mourn .05 | hand split .2, pull break .3, cloth break .2
crush         | v trans    | crush                | .50 5  |                      | grind .2, break .2, trample .15, defeat .1, press .1 | small break .4, stone press .2, dust make .1
pierce        | v trans    | pierce               | .52 5  | @drill               | strike .1, dig .05, kill .05, sew .05, open .05 | make(hole) .4, thorn put .2, point put .1
strike        | v trans    | strike/struck/struck | .56 15 | @ +god               | kill .15, fight .1, break .1, throw .05, forge .05, touch .05 | hand kill .05, stick throw .1
press         | v trans    | press                | .48 5  |                      | push .15, crush .15, knead .1, to-seal .05     | heavy put .3, hand push .2
rub           | v trans    | rub                  | .50 4  |                      | smear .25, erase .1, grind .1, wash .1         | hand sweep .1
sweep         | v trans    | sweep/swept/swept    | .50 3  |                      | gather .05, wash .05, destroy .05              | dust push .3, broom pull .3, make(clean) .2
tie           | v trans    | tie                  | .60 9  | @knot                | join .15, wear .1, build .05, weave .05, to-curse .03 | rope put .3, make(knot) .2
loosen        | v trans    | loosen               | .50 5  |                      | release .3, open .2, forgive .1, melt .1, pay .03 | knot open .5, rope open .2
join          | v trans    | join                 | .50 6  | @                    | tie .15, meet .1, marry .05                    | one make .5, together tie .3
bend          | v trans    | bend/bent/bent       | .56 5  |                      | to-fold .2, bow-down .15, turn .1              | make(crooked) .5, bow make .2
to-fold       | v trans    | fold                 | .52 3  |                      | bend .1, close .05                             | cloth bend .4, two bend .3, two put .2
open          | v trans    | open                 | .56 14 | @door                | begin .1, loosen .1, split .05, release .05    | door pull .4, bolt pull .3
close         | v trans    | close                | .54 9  |                      | finish .15, cover .1, to-hide .05, besiege .05 | bolt put .4, door push .3, door put .3
cover         | v trans    | cover                | .56 9  |                      | to-hide .25, protect .2, close .15, wear .05   | cloth put .4, top put .3
fill          | v trans    | fill                 | .62 8  | @jar                 | finish .05, pour .05                           | make(full) .7
pour          | v trans    | pour                 | .56 7  | @spouted-jar         | flow .1, cast .1, to-sacrifice .05, scatter .05 | causative(flow) .5, jar bend .1, water put .1
mix           | v trans    | mix                  | .52 5  | @bowl                | knead .1, join .1, brew .05                    | together pour .4, one pour .2
repair        | v trans    | repair               | .42 5  |                      | heal .15, build .1, sew .05                    | make(new) .5, again make .5, make(whole) .4, again build .2
destroy       | v trans    | destroy              | .46 11 |                      | kill .15, break .1, burn-down .1, lose .05, finish .05 | down throw .4, f:quant:all break .3, make(ruin) .3, causative(collapse) .3, dust make .2
prepare       | v trans    | prepare              | .42 6  |                      | make .15, cook .05, put .05, finish .05        | f:adp:before make .4, straight put .2
set-up        | v trans    | set up/set up/set up | .46 9  | @pillar              | build .15, put .1, begin .1, appoint .1        | causative(stand) .7, straight put .2
spread        | v trans    | spread/spread/spread | .48 5  |                      | cover .15, scatter .1, open .1, smear .05      | make(wide) .5, make(flat) .3
smear         | v trans    | smear                | .48 4  |                      | anoint .3, paint .15, rub .15                  | fat put .3, fat rub .3, mud put .2
trample       | v trans    | trample              | .48 4  | @foot                | crush .15, walk .1, thresh .1, conquer .1, press .05 | foot press .4, foot strike .3, foot crush .3
deed          | n abstract | deed                 | .46 7  |                      | work .2, thing .1, glory .05, crime .05, rite .05 | abstract(do) .7, patient(do) .3
`);
