/** Houses, what stands in them, settlements and vessels. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const HOUSE = rows('house', `
house         | n place    | house                | .70 28 | @ +person+place      | home .3, family .2, temple .15, room .15, dynasty .1, village .05, wife .02 | place(dwell) .5, dwell place .3, patient(build) .2, hearth place .1
home          | n place    | home [at:at to:-]    | .46 10 | @house               | house .2, village .2, family .1, hearth .05, land .05 | place(dwell) .4, hearth place .2, house place .2, sleep place .1
household     | n group    | household            | .42 6  | @house               | family .3, house .15, servant .1, property .1  | collective(house) .3, hearth people .2, house people .2, bread people .1
room          | n place    | room                 | .50 6  |                      | house .15, place .05, storehouse .05, grave .03 | inside house .3, house belly .2, diminutive(house) .2, house piece .15
door          | n thing    | door [at:at]         | .70 12 | @ +god               | gate .35, mouth .1, house .05                  | house mouth .4, place(enter) .3, instrument(close) .2, house lip .1
threshold     | n place    | threshold [at:on]    | .50 3  |                      | door .15, foundation .1, beginning .05, boundary .05 | door stone .3, door foot .3, door beam .2, door lip .1
bolt          | n thing    | bolt                 | .46 3  | !town                | nail .1, fetter .05, stick .03                 | instrument(close) .5, door nail .3, door stick .3
window        | n thing    | window [at:at]       | .42 4  | @                    | hole .15, eye .05, door .05, light .03         | wind eye .4, house eye .3, light hole .3, wind hole .2, light door .15
wall          | n thing    | wall [at:on]         | .56 15 | @ +place             | fort .2, side .1, boundary .1, town .1, dam .05, house .03 | house side .3, instrument(protect) .15, stand clay .1, house rib .1
roof          | n thing    | roof [at:on]         | .58 7  |                      | house .2, top .15, cover .05, sky .05          | house cover .4, house head .3, house top .3, instrument(cover) .3
floor         | n place    | floor [at:on]        | .56 6  |                      | ground .3, foundation .15, threshing-floor .15, bottom .1 | house ground .4, house bottom .3, house earth .2
foundation    | n thing    | foundation           | .48 6  |                      | bottom .2, beginning .2, ground .1, cause .1, root .03 | house root .4, wall foot .3, house foot .3, bottom stone .3, first stone .1
pillar        | n thing    | pillar               | .50 5  | @ +god               | stela .15, beam .1, tree .05, leg .03          | house leg .3, stand stone .3, stone tree .2, patient(set-up) .2, roof foot .1
beam          | n thing    | beam                 | .54 5  | @log                 | timber .2, bridge .1, bolt .05, rib .05, tree .05 | roof tree .4, roof wood .3, house tree .2, long wood .2, house bone .1
stairs        | n thing    | stairs* [at:on]      | .42 4  | @ !town              |                                                | instrument(go-up) .4, foot stone .3, up road .2, stone pace .2
hearth        | n place    | hearth [at:at]       | .60 8  | @ +person+god        | fire .25, house .2, home .15, family .15, altar .05 | fire place .5, fire stone .3, house fire .3, ash place .2
oven          | n thing    | oven                 | .56 5  | @kiln !farming       | kiln .4, hearth .15, womb .02                  | place(bake) .4, bread house .3, bread fire .3, fire pot .2, fire house .15
bed           | n thing    | bed [at:on]          | .58 7  | @                    | grave .05, nest .05, seat .05, marriage .03    | place(sleep) .5, place(lie-down) .5, sleep place .2
seat          | n thing    | seat [at:on]         | .54 5  | @stool               | throne .35, place .15, buttocks .05, council .03 | place(sit) .6, sit wood .2
table         | n thing    | table [at:at]        | .44 4  | @ !town              | meal .15, altar .1, feast .05                  | four foot .3, place(eat) .3, eat wood .2, flat wood .15
box           | n thing    | box                  | .48 5  | @chest               | coffin .15, chest .1, archive .05, basket .05  | wood jar .2, wood basket .2, wood house .15
lamp          | n thing    | lamp                 | .48 6  | @ +person+god        | light .15, sun .03, eye .02                    | oil fire .3, fire cup .3, instrument(shine) .3, light pot .2
broom         | n thing    | broom                | .48 3  | @brush               | comet .05, tail .03                            | instrument(sweep) .6, branch bundle .3, dust stick .1
storehouse    | n place    | storehouse           | .42 7  | @granary !town       | granary .3, property .05                       | goods house .4, place(keep) .4, property house .3, place(gather) .3
granary       | n place    | granary              | .46 5  | @ !farming           | storehouse .3                                  | grain house .7, grain pit .2, grain tower .1
tent          | n place    | tent                 | .56 6  | @                    | house .2, camp .15, family .05, cloth .03      | cloth house .4, hide house .4, wool house .2, road house .2, wander house .1
hut           | n place    | hut                  | .52 4  | @                    | house .3, village .03, shrine .03              | small house .4, reed house .4, diminutive(house) .3, branch house .3, grass house .2
tower         | n place    | tower                | .46 6  | @ !town +place       | fort .3, high .02                              | high house .5, look house .2, place(look) .3, high wall .2, mountain house .1
gate          | n place    | gate [at:at]         | .56 12 | @ !town +place       | door .25, town .15, mouth .05, council .05, market .05 | town door .5, big door .4, town mouth .3, wall door .3
street        | n place    | street               | .46 7  | @road !town +place   | road .3, quarter .15, outside .1, village .05  | town road .6, house road .3, stone road .2
town          | n place    | town                 | .52 24 | @town-in-a-ring !town +place | fort .3, village .1, kingdom .1, wall .05, people .05 | big village .4, wall place .3, f:quant:many house .3, house place .2, place(gather) .1
village       | n place    | village              | .56 12 | @hut +place          | town .3, house .1, people .1, clan .1, quarter .1, camp .05 | collective(house) .4, house heap .2, small town .3, dwell place .15
quarter       | n place    | quarter              | .42 4  | !town                | street .2, side .1, piece .05, village .1      | town side .3, town piece .4, town share .2
plaster       | n stuff    | plaster~             | .42 3  |                      | mud .1, clay .1, white .05, medicine .03       | patient(smear) .4, wall clay .3, white mud .3, wall skin .2, white clay .2
brick         | n thing    | brick                | .50 8  | @ !brick             | stone .1, wall .05, clay .05, tablet .05       | clay stone .5, house stone .2, earth stone .2, mould clay .2, fire clay .1
`);

export const VESSELS = rows('vessels', `
pot           | n thing    | pot                  | .54 12 | @jar !pottery        | jar .3, cauldron .15, head .05, sherd .05, womb .03 | cook jar .3, clay bowl .2, clay thing .2
jar           | n thing    | jar                  | .50 12 | @ !pottery +god      | pot .3, measure .2, jug .15, belly .03         | water pot .3, big pot .4, belly pot .15, wine pot .1, oil pot .1
bowl          | n thing    | bowl                 | .52 7  | @                    | cup .3, measure .05, shell .05, head .03       | small pot .3, flat pot .3, diminutive(pot) .3, wood cup .2
cup           | n thing    | cup                  | .52 7  | @                    | bowl .25, measure .1, fate .02                 | instrument(drink) .5, drink pot .4, drink horn .2, drink shell .1
jug           | n thing    | jug                  | .46 5  | @                    | jar .3, cup .05, measure .05                   | instrument(pour) .5, pour pot .4, handle pot .3, ear pot .2
cauldron      | n thing    | cauldron             | .52 4  | @ !copper            | pot .3                                         | copper pot .4, cook pot .4, instrument(boil) .4, bronze pot .2
basket        | n thing    | basket               | .56 8  | @                    | measure .1, sack .1, net .05, boat .03         | patient(weave) .3, reed pot .3, reed sack .2, reed box .2, instrument(carry) .15
sack          | n thing    | sack                 | .56 8  | @                    | bag .3, measure .15, belly .1, womb .03        | grain bag .4, hide pot .2, instrument(carry) .1, cloth pot .1
bag           | n thing    | bag                  | .52 5  | @purse               | sack .3, belly .1, testicle .05, silver .03    | small sack .4, diminutive(sack) .4, hide sack .4, silver sack .2, hand sack .2
waterskin     | n thing    | waterskin            | .48 3  | @sack                | sack .15, belly .05                            | water hide .5, water sack .4, goat hide .3
bucket        | n thing    | bucket               | .46 3  | @                    | jug .1, measure .1                             | well pot .4, wood pot .3, water basket .3
handle        | n thing    | handle               | .48 3  |                      | ear .1, hand .1, stick .05                     | instrument(hold) .4, pot ear .4, pot hand .15
sherd         | n thing    | sherd                | .48 3  |                      | piece .2, pot .1, shell .1, tablet .03         | pot piece .6, patient(break) .3, break pot .3, pot bone .1
quern         | n thing    | quern                | .66 4  | @                    | tooth .02, stone .05                           | instrument(grind) .6, flour stone .4, grain stone .3
sieve         | n thing    | sieve                | .48 2  |                      | net .1, basket .05                             | instrument(strain) .5, flour net .4, grain net .2, hole basket .2
bundle        | n thing    | bundle               | .46 5  | @sheaf               | sheaf .25, load .2, sack .05, heap .05         | patient(tie) .6, tie thing .1
`);
