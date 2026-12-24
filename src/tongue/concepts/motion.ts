/** Coming and going, the postures of the body. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const MOTION = rows('motion', `
go            | v motion   | go/went/gone         | .72 36 | @leg                 | walk .2, depart .15, die .05, run .05, become .05 | road take .1
come          | v motion   | come/came/come       | .74 32 | @enter               | arrive .2, become .1, return .05, go .05       | here go .4
go-out        | v motion   | go out/went out/gone out [from:of] | .52 14 | @exit          | depart .2, rise .05, be-born .05, shine .03    | outside go .5, door go .2, door cross .1
enter         | v motion   | enter [to:-]         | .56 14 | @                    | begin .05, sink .05                            | inside go .5, house go .2
arrive        | v motion   | arrive [to:at]       | .50 13 |                      | come .15, find .05, touch .05                  | road finish .3, shore touch .15, come finish .2, foot put .1
return        | v motion   | return               | .50 15 | @turn                | turn .25, give-back .05, answer .05            | back go .5, back come .4, again come .3
go-up         | v motion   | go up/went up/gone up | .52 10 | @up                 | rise .25, grow .1, ride .05                    | up go .6, high go .3, hill go .1
go-down       | v motion   | go down/went down/gone down | .52 10 | @down          | fall .15, sink .15                             | down go .6, low go .3
rise          | v intr     | rise/rose/risen      | .52 10 | @rising-sun          | go-up .2, stand .3, wake .15, grow .1, swell .1, appear .1, to-rebel .05 | up stand .4, up go .2
fall          | v intr     | fall/fell/fallen     | .66 13 | @                    | go-down .2, collapse .15, sink .15, die .1, become .05, lie-down .05 | down go .2, earth touch .1
walk          | v motion   | walk                 | .60 15 | @leg                 | go .3, wander .1, to-travel .1, live .03       | foot go .5, leg go .3
run           | v motion   | run/ran/run          | .60 10 | @runner              | flee .2, flow .2, hasten .15, leap .1          | swift go .5, swift walk .3
hasten        | v intr     | hurry                | .44 7  | @runner              | run .15, go .05, try .05                       | swift go .4, make(swift) .3, swift do .2
cross         | v trans    | cross                | .54 8  | @through             | pass-by .25                                    | f:adp:through go .4, f:adp:over go .4, water go .2
pass-by       | v intr     | pass by              | .50 9  |                      | cross .2, go .15, finish .05, die .05          | side go .4, f:adp:before go .2
follow        | v trans    | follow               | .52 10 |                      | pursue .3, obey .15, serve .05                 | f:adp:behind go .5, footprint go .4
to-lead       | v trans    | lead/led/led         | .54 10 | @shepherd            | bring .2, to-rule .1, to-herd .15, pull .1, marry .05 | causative(go) .5, f:adp:before go .3, hand pull .2
flee          | v motion   | flee/fled/fled       | .50 9  | @runner              | run .2, leave .1, to-fear .1, to-fly .05       | fear run .5, run go-out .2, back show .2
pursue        | v trans    | pursue               | .46 6  | @runner              | to-hunt .25, follow .15, seek .15              | f:adp:behind run .5, footprint run .2
wander        | v intr     | wander               | .48 6  |                      | to-travel .2, walk .1, turn .1, lose .05       | far walk .3, road lose .3, empty walk .2
approach      | v motion   | approach [to:-]      | .44 6  |                      | arrive .2, come .15, touch .1, attack .05      | near come .5, near go .4
depart        | v motion   | set out/set out/set out | .44 9 |                    | go .2, leave .2, go-out .15, die .05           | road take .4, foot lift .3, camp break .2, tent pull .15
turn          | v intr     | turn                 | .58 10 | @                    | return .25, become .2, change .15, bend .1, spin .05 | round go .3, face give .1
leap          | v intr     | leap/leapt/leapt     | .56 3  |                      | dance .15, run .1, to-fly .1, attack .1        | foot throw .2, high go .2
swim          | v intr     | swim/swam/swum       | .68 4  | @swimmer             | to-sail .15, wash .1, flow .03                 | water walk .2, arm go .1
sink          | v intr     | sink/sank/sunk       | .50 5  |                      | drown .25, go-down .15, fall .1                | water go-down .4, water fall .2
to-fly        | v motion   | fly/flew/flown       | .66 6  | @flying-bird         | flee .1, leap .05, run .05                     | wing go .4, sky go .3, bird go .2
push          | v trans    | push                 | .50 5  | @open-hand           | press .2, throw .1, strike .1, move .1         | hand press .2, arm press .15
pull          | v trans    | pull                 | .54 8  |                      | to-lead .1, suck .05, carry .05, bend .05      | rope take .3, hand bring .1
carry         | v trans    | carry                | .60 16 | @                    | bring .25, lift .15, take .1, suffer .1, wear .05 | back put .3, back take .2, shoulder take .2
lift          | v trans    | lift                 | .52 8  | @raised-arms         | carry .2, take .15, weigh .1, build .05        | causative(rise) .5, up take .3, up put .3
throw         | v trans    | throw/threw/thrown   | .58 10 |                      | shoot .15, put .1, leave .05, lose .05, strike .05, sow .05 | hand send .2, far send .1
shake         | v intr     | shake/shook/shaken   | .52 5  |                      | move .15, to-fear .15, dance .03               | swift move .2
move          | v intr     | move                 | .48 8  |                      | go .1, shake .1, depart .1, change .05         | place change .3, place leave .1
meet          | v trans    | meet/met/met         | .50 9  | @clasped-hands       | find .15, assemble .15, fight .1, join .1      | reciprocal(see) .4, face see .3, road find .2, reciprocal(come) .2
assemble      | v intr     | assemble             | .44 7  | @crowd               | gather .3, meet .1                             | together come .5, together sit .2, one come .2
scatter       | v trans    | scatter              | .48 6  |                      | spread .15, sow .1, destroy .1, divide .1, lose .05 | far throw .2, dust throw .2
surround      | v trans    | surround             | .44 5  | @around              | besiege .3, close .1, embrace .05, turn .05    | ring make .4, round stand .4, wall make .1
visit         | v trans    | visit                | .42 5  |                      | see .15, meet .1                               | see come .4, see go .3, door come .1
swell         | v intr     | swell/swelled/swollen | .54 3 |                      | grow .15, rise .1, increase .1                 | become(big) .3, belly grow .2, become(thick) .2
increase      | v intr     | increase             | .44 7  | @many                | grow .25, rise .1                              | f:quant:many become .3, become(big) .2, become(great) .1
decrease      | v intr     | decrease             | .42 4  |                      | lack .15, finish .1, sink .05, wither .05      | become(small) .5, small become .4
become        | v intr     | become/became/become | .52 14 |                      | grow .05, arrive .02                           | begin f:cop .1
change        | v intr     | change               | .44 7  | @turn                | exchange .25, become .1, turn .1               | become(different) .3, f:quant:other become .2
appear        | v intr     | appear               | .44 7  | @rising-sun          | shine .1, go-out .1, be-born .05, arrive .05   | eye come .2, face show .3, f:adp:before come .2
`);

export const POSTURE = rows('posture', `
sit           | v state    | sit/sat/sat          | .70 16 | @stool               | dwell .35, stay .2, reign .1                   | buttocks put .2
stand         | v state    | stand/stood/stood    | .74 18 | @man                 | stay .2, rise .15, cease .15                   | foot hold .1
lie-down      | v intr     | lie down/lay down/lain down | .62 10 | @sleeper       | sleep .35, rest .15, die .05                   | ground sleep .2
kneel         | v intr     | kneel/knelt/knelt    | .48 4  | @kneeling-person     | bow-down .3, pray .1, surrender .05            | knee bend .5, knee put .4
bow-down      | v intr     | bow down             | .46 6  | @kneeling-person     | worship .25, bend .2, greet .1, surrender .05  | head bend .5, face fall .3, back bend .2, ground kiss .2
lean          | v intr     | lean [at:on]         | .46 3  |                      | bend .15, trust .15, rest .05                  | shoulder put .2, back give .1
hang          | v intr     | hang/hung/hung       | .50 5  | @hook                | weigh .1, wait .03                             | high tie .3, rope hold .1
stay          | v state    | stay                 | .48 15 |                      | dwell .25, wait .25, stand .1, survive .05, live .05 | place hold .3, back sit .1
dwell         | v state    | dwell/dwelt/dwelt    | .48 14 | @house               | stay .15, sit .1, live .1                      | house sit .4, house f:have .2, house live .2
rest          | v intr     | rest                 | .50 7  | @sleeper             | sleep .15, stay .15, be-silent .05, die .03    | work leave .3, breath take .2
`);
