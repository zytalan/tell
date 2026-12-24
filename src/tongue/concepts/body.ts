/** The body, living and dying, sickness. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const BODY = rows('body', `
body          | n body     | body                 | .62 12 |                      | flesh .3, person .25, corpse .25, trunk .15, skin .1 | flesh bone .3
skin          | n body     | skin                 | .72 13 |                      | hide .4, bark .35, leather .3, body .1, sack .1, boat .05, colour .1, shell .1
flesh         | n stuff    | flesh~               | .72 10 | @meat                | meat .6, body .25, skin .1
blood         | n stuff    | blood~               | .84 14 | @blood-drop          | red .15, family .15, life .1, resin .05, murder .1 | body water .1
bone          | n body     | bone                 | .82 9  | @                    | horn .05, leg .1, seed .1, needle .05, ivory .05
head          | n body     | head                 | .80 26 | @ +place             | chief .3, top .3, hair .15, beginning .2, peak .15, person .1, mind .1, first .1, spring .05
hair          | n stuff    | hair~                | .68 9  | @ +person            | feather .25, wool .3, fur .2, leaf .1, beard .1, thread .05 | head grass .05
face          | n body     | face                 | .66 14 | @                    | eye .2, front .3, forehead .15, mouth .1, image .1, person .05
forehead      | n body     | forehead             | .55 3  |                      | face .3, front .3, fate .05, proud .03         | face top .3, front head .3
eye           | n body     | eye                  | .88 21 | @                    | face .25, spring .2, see .1, seed .1, hole .1, sun .05, guard .05
tear          | n thing    | tear                 | .66 5  | @eye-with-tears      | drop .25, weep .15, grief .1, resin .05        | eye water .7
ear           | n body     | ear                  | .84 9  | @                    | leaf .15, handle .25, wisdom .1, hear .15
nose          | n body     | nose                 | .84 8  | @                    | cape .15, front .15, breath .05, anger .05, face .1, proud .05
mouth         | n body     | mouth                | .76 14 | @                    | lip .25, word .15, face .15, door .1, river-mouth .15, language .15, hole .1, order .05, kiss .05
lip           | n body     | lip                  | .66 4  | @mouth               | mouth .25, edge .3, language .15, bank .1, word .05 | mouth edge .4, mouth skin .3
tooth         | n body     | tooth/teeth          | .86 8  | @ +place             | thorn .15, ivory .15, peak .1, blade .1, bite .05, claw .05 | mouth bone .1
tongue        | n body     | tongue               | .88 9  | @                    | language .55, word .1, flame .1, speak .1, cape .05, blade .05
beard         | n body     | beard                | .68 5  | @                    | jaw .4, old-man .15, hair .1                   | jaw hair .5, face hair .3, mouth hair .3
jaw           | n body     | jaw                  | .62 3  |                      | beard .25, mouth .1, tooth .05                 | mouth bone .4
neck          | n body     | neck                 | .66 7  |                      | throat .4, necklace .15, pass .1, life .05, voice .05
throat        | n body     | throat               | .60 5  |                      | neck .3, voice .15, soul .15, swallow .1, desire .05, life .1 | neck hole .3, swallow road .2
shoulder      | n body     | shoulder             | .60 6  |                      | arm .3, back .15, wing .1, side .1, neck .05   | arm head .4, arm top .3
arm           | n body     | arm                  | .68 9  | @                    | hand .5, shoulder .2, wing .2, branch .15, power .2, cubit .25
elbow         | n body     | elbow                | .62 3  | @arm                 | corner .25, cubit .45, knee .1, arm .15        | arm knee .4, arm corner .2
hand          | n body     | hand                 | .82 28 | @ +person            | arm .35, five .25, power .25, side .15, finger .15, help .1, bundle .05, worker .05
finger        | n body     | finger               | .78 7  | @hand                | hand .15, ten .1, claw .1, one .05, to-count .05 | diminutive(hand) .3, hand branch .3, hand child .2
fingernail    | n body     | fingernail           | .80 3  |                      | claw .5, hoof .1, finger .1                    | finger claw .3, finger horn .3, finger shell .1
breast        | n body     | breast               | .82 7  | @ +person            | milk .25, chest .35, suckle .1, heart .1, hill .1, mother .05 | milk hill .1
chest         | n body     | chest                | .62 6  |                      | breast .35, heart .25, mind .15, front .1      | heart house .2, rib place .2, breast bone .2
belly         | n body     | belly/bellies        | .68 10 | @                    | womb .35, gut .3, inside .2, heart .15, middle .1, mind .1, pregnant .1, hunger .05
navel         | n body     | navel                | .80 2  |                      | middle .3, belly .15                           | belly eye .3, belly hole .25
back          | n body     | back                 | .66 12 | @                    | outside .1, top .1, buttocks .1, shoulder .1, mountain .03
rib           | n body     | rib                  | .66 4  |                      | side .4, edge .1, bone .1, beam .05            | side bone .5, chest bone .4
buttocks      | n body     | buttocks*            | .62 2  | taboo.15             | bottom .3, back .2, thigh .15, end .05         | sit place .4, sit flesh .3, back bottom .2
womb          | n body     | womb                 | .56 4  | @pregnant-woman      | belly .35, pity .1, mother .1, family .05      | child house .5, mother belly .3, child bag .2
testicle      | n body     | testicle             | .66 2  | taboo.3              | egg .15, seed .1, stone .05                    | man egg .4, man stone .2
leg           | n body     | leg                  | .64 10 | @                    | foot .5, thigh .3, bone .05, pillar .05, walk .05
thigh         | n body     | thigh                | .64 4  | @leg                 | leg .35, buttocks .15, family .05, meat .05    | top leg .3, leg flesh .3
knee          | n body     | knee                 | .84 6  | @leg                 | kneel .2, elbow .1, generation .1, corner .05, family .05 | leg elbow .3, leg corner .2, leg head .2
foot          | n body     | foot/feet            | .86 16 | @                    | leg .45, footprint .2, pace .2, bottom .15, root .1, walk .1, foundation .05
heel          | n body     | heel                 | .64 2  | @foot                | footprint .15, foot .2, end .1, follow .1      | foot back .4, foot bottom .25, foot end .2
footprint     | n thing    | footprint            | .56 4  | @                    | path .4, foot .1, sign .15, prey .05           | foot sign .4, foot place .4
heart         | n body     | heart                | .82 18 | @ +person            | mind .35, courage .2, middle .2, chest .15, love .15, soul .1, desire .1, belly .1
liver         | n body     | liver                | .84 5  |                      | heart .15, courage .1, anger .1, lung .1, omen .1 | black flesh .3
lung          | n body     | lung                 | .70 2  |                      | breath .15, liver .1, chest .1                 | breath sack .4, white liver .3
gut           | n body     | guts*                | .58 3  |                      | belly .3, inside .15, rope .1, pity .1, womb .1 | belly rope .4, belly snake .2
gall          | n stuff    | gall~                | .64 2  |                      | bitter .4, anger .3, poison .2, yellow .1, courage .05 | bitter water .3, liver water .3, yellow water .2
sinew         | n body     | sinew                | .62 3  |                      | rope .2, thread .2, strong .15, root .15, bow .03 | flesh rope .4, bone rope .3
spittle       | n stuff    | spittle~             | .64 2  |                      | spit .2, poison .1, magic .05                  | mouth water .7, patient(spit) .5
sweat         | n stuff    | sweat~               | .64 3  |                      | work .1, hot .1, wage .05                      | skin water .4, body water .3, work water .2
dung          | n stuff    | dung~                | .58 5  | taboo.15             | mud .15, dirty .2, bad .05                     | cattle earth .2, belly earth .2, dirty earth .1
breath        | n stuff    | breath~              | .66 8  | +person              | soul .4, life .35, wind .15, voice .1, smell .1, rest .05, moment .05 | abstract(breathe) .7
breathe       | v intr     | breathe              | .60 5  | @nose                | live .25, blow .2, rest .15, to-smell .1       | breath pull .3, breath take .3, make(breath) .4
spit          | v trans    | spit/spat/spat [p:on] | .68 2 | @mouth               | vomit .15, mock .15, throw .05                 | mouth throw .3
bite          | v trans    | bite/bit/bitten      | .74 5  | @tooth               | eat .2, pierce .15, to-hurt .15, seize .1, to-quarrel .05 | tooth seize .3, tooth cut .3
suck          | v trans    | suck                 | .74 3  | @breast              | drink .25, suckle .25, kiss .1                 | mouth pull .2
urinate       | v intr     | urinate              | .64 2  | taboo.25             | flow .05, to-rain .05                          | water throw .3, water pour .3
`);

export const LIFE = rows('life', `
life          | n abstract | life/lives           | .70 18 | +person              | soul .2, health .2, age .15, breath .1, world .1, food .1 | abstract(live) .8
live          | v state    | live                 | .74 16 | +person              | dwell .35, healthy .15, eat .05                | breath f:have .2
living        | adj        | living/- [pred:alive] | .68 10 | +person             | healthy .2, fresh .15, swift .05, green .05    | having(life) .4, having(breath) .3
be-born       | v intr     | be born              | .60 9  | @birth +person       | become .15, grow .1, rise .1, begin .1         | light see .2, mother fall .15
give-birth    | v trans    | bear/bore/borne [r:-] | .72 8 | @birth               | carry .2, bring .05, create .1, make .1        | child make .4, child bring .4, causative(be-born) .3
pregnant      | adj        | pregnant/-           | .50 3  | @pregnant-woman      | heavy .15, full .15, belly .05                 | having(belly) .3, having(child) .3, two body .2, full belly .3
suckle        | v trans    | suckle               | .62 3  | @breast              | feed .2, to-milk .1, give-birth .05            | causative(suck) .6, breast give .4, causative(drink) .3
grow          | v intr     | grow/grew/grown      | .60 9  | +person              | increase .35, become .2, rise .15, big .1, old .05 | become(big) .5
death         | n abstract | death                | .70 12 | @corpse taboo.3 +god | plague .15, underworld .15, end .1, fate .1, corpse .1 | abstract(die) .8
die           | v intr     | die                  | .78 16 | @corpse taboo.35     | starve .15, finish .05, wither .05             | life finish .3, breath go-out .3, light lose .15
dead          | adj        | dead/-               | .68 12 | @corpse taboo.3 +month | corpse .35, ghost .15, dry .05               | lacking(breath) .3, lacking(life) .3
corpse        | n body     | corpse               | .50 5  | @ taboo.3            | body .2, ghost .15, dead .15, meat .05         | dead body .6, dead flesh .3
funeral       | n abstract | funeral              | .42 3  |                      | grief .1, procession .1, grave .1              | abstract(bury) .5, dead feast .25, dead rite .3
bury          | v trans    | bury                 | .60 8  | @tomb                | to-hide .2, cover .2, to-plant .1              | earth put .4, earth to-hide .3, earth cover .3, grave put .2
grave         | n place    | grave                | .58 8  | @tomb                | tomb .4, pit .25, underworld .1, mound .1, bed .05 | place(bury) .5, dead pit .4, dead bed .15
tomb          | n place    | tomb                 | .50 8  | @ !town              | grave .35, stela .1, shrine .1                 | dead house .5, stone grave .4, eternal house .35, soul house .2
coffin        | n thing    | coffin               | .42 2  | @chest               | box .2, boat .03, grave .1                     | dead box .5, stone box .3, dead boat .1
mourn         | v trans    | mourn                | .50 5  | @mourner             | weep .35, grief .2, sing .03                   | dead weep .5, make(grief) .3
sleep         | v state    | sleep/slept/slept    | .72 13 | @sleeper             | lie-down .15, rest .2, dream .1, die .08, dwell .05 | eye close .15
wake          | v intr     | wake/woke/woken      | .55 5  |                      | rise .3, live .05, guard .1                    | sleep rise .3, eye open .3
dream         | n abstract | dream                | .62 4  |                      | omen .15, sleep .2, desire .05, story .05      | sleep image .3, night image .2, patient(sleep) .3
to-dream      | v say-that | dream/dreamt/dreamt [p:of comp:that] | .55 3 |                 | see .1, prophesy .1, to-hope .05               | dream see .6, sleep see .4, make(dream) .3
old-age       | n abstract | old age~             | .50 3  |                      | age .15, wisdom .1, winter .02                 | abstract(old) .7, white hair .15
`);

export const SICKNESS = rows('sickness', `
sickness      | n abstract | sickness             | .50 8  | taboo.15             | plague .3, pain .25, demon .1, disaster .05    | abstract(sick) .7, bad breath .15, bad wind .1
sick          | adj        | sick                 | .56 8  |                      | weak .2, bad .15, sad .15, mad .05             | having(sickness) .4, negative(healthy) .3, negative(strong) .15
plague        | n abstract | plague               | .48 5  | taboo.2 +god         | sickness .25, disaster .15, death .1, curse .1 | big sickness .4, big death .3, god hand .25, death wind .15
fever         | n abstract | fever                | .52 3  |                      | sickness .15, hot .1                           | fire sickness .4, hot sickness .4, abstract(hot) .3
pain          | n abstract | pain                 | .52 7  |                      | grief .3, sickness .25, work .05, bitter .05   | abstract(to-hurt) .5, abstract(suffer) .3
to-hurt       | v trans    | hurt/hurt/hurt       | .50 5  |                      | pain .1, wound .1, grief .05                   | pain give .4, make(pain) .5, causative(suffer) .3
wound         | n thing    | wound                | .55 5  |                      | sore .3, scar .3, hole .1, pain .1             | patient(pierce) .4, patient(strike) .4, patient(cut) .3
sore          | n thing    | sore                 | .55 2  |                      | wound .3, leprosy .15, sickness .1             | skin wound .3, bad wound .2, skin fire .1
scar          | n thing    | scar                 | .48 1  |                      | sign .2, wound .2                              | wound sign .5, wound footprint .2, old wound .3
leprosy       | n stuff    | leprosy~             | .42 2  | taboo.2              | sore .15, curse .1                             | skin sickness .5, white sickness .3, bad skin .2
cough         | v intr     | cough                | .58 2  |                      | sickness .1, vomit .05                         | chest strike .1, throat strike .1
vomit         | v intr     | vomit                | .52 2  |                      | spit .3, throw .05                             | belly throw .3, food give-back .3
heal          | v trans    | heal                 | .50 6  | +person              | save .2, repair .2, live .1                    | make(healthy) .5, causative(live) .4, health give .3
health        | n abstract | health~              | .50 5  | +person              | peace .25, hail .2, life .2                    | abstract(healthy) .8, abstract(whole) .4
medicine      | n stuff    | medicine             | .46 4  |                      | herb .35, poison .2, magic .15                 | instrument(heal) .5, heal herb .4, heal water .3
poison        | n stuff    | poison               | .48 3  | +person              | medicine .2, gall .1, magic .1, bitter .1      | death water .35, bad herb .3, snake water .3
`);
