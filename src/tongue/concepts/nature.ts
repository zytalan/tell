/** Country, water, sky, fire, and the words for where in or on a thing something is. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const LAND = rows('land', `
mountain      | n place    | mountain [at:on]     | .78 30 | @ +person+place+god  | hill .4, forest .35, stone .2, foreign-land .2, pasture .1, underworld .05 | big hill .5, high earth .2, big stone .2
hill          | n place    | hill [at:on]         | .66 15 | @ +place             | mountain .35, mound .3, heap .15, top .1       | small mountain .5, diminutive(mountain) .5, earth heap .2
peak          | n place    | peak [at:on]         | .50 4  | @mountain +place     | top .4, point .3, mountain .2                  | mountain head .6, mountain horn .3, mountain tooth .2
valley        | n place    | valley               | .58 12 | @ +place             | plain .3, river .2, field .15, pasture .15     | low land .35, river land .35, mountain belly .15
pass          | n place    | pass [at:at]         | .48 4  | ~mountain +place     | road .25, gate .15, valley .15                 | mountain gate .45, mountain road .3, mountain neck .2
cliff         | n place    | cliff [at:on]        | .50 5  | +place               | rock .35, bank .2, edge .15                    | stone wall .5, high rock .3
cave          | n place    | cave                 | .62 6  | @ +place             | pit .25, tomb .2, house .1, shrine .1, nest .1 | mountain mouth .3, stone house .3, earth house .2
plain         | n place    | plain [at:on]        | .58 12 | +place               | field .35, steppe .3, flat .15, valley .15     | flat land .6, wide land .4, low land .2
plateau       | n place    | plateau [at:on]      | .42 3  | +place               | pasture .25, plain .2, mountain .15            | high land .6, high plain .5, flat mountain .2
steppe        | n place    | steppe [at:on]       | .52 7  | ~steppe +place       | pasture .4, wilderness .35, outside .1         | grass land .6, wide land .3, grass sea .1
desert        | n place    | desert               | .50 9  | @desert-dune ~desert +place | wilderness .5, foreign-land .1, death .05 | dry land .4, sand land .4, empty land .3, thirst land .15
forest        | n place    | forest               | .64 18 | @tree ~forest +place | wood .4, tree .25, wilderness .3, mountain .15, outside .1 | collective(tree) .6, tree place .3, dark tree .15
wilderness    | n place    | wilderness           | .45 5  | +place               | desert .35, foreign-land .15, outside .1       | empty land .5, beast land .3, beast place .2
marsh         | n place    | marsh                | .60 9  | @ ~marsh ~river +place | mud .3, lake .2, pool .2, reed .1            | wet land .4, mud land .4, reed land .3, soft earth .2
island        | n place    | island [at:on]       | .62 8  | @ ~sea ~river +place | bank .1, alone .1                              | water land .4, sea land .3, sea mountain .2
cape          | n place    | cape [at:on]         | .45 3  | ~sea +place          | point .2, edge .15                             | land nose .4, land head .4, land tongue .25, sea horn .15
shore         | n place    | shore [at:on]        | .60 9  | ~sea +place          | bank .45, edge .25, side .2, harbour .15, sand .15 | sea edge .5, sea lip .35, sea side .3
earth         | n stuff    | earth~ [at:on]       | .82 36 | the +place+god       | ground .5, land .5, field .25, clay .25, world .3, dust .2, floor .1, person .05
ground        | n place    | ground~ [at:on]      | .68 18 | the                  | earth .35, floor .4, bottom .3, place .25, foundation .15 | earth back .2, foot earth .2
world         | n place    | world                | .50 7  | the                  | people .15, land .15, age .2, light .05        | sky earth .5, below sky .15, person age .15
land          | n place    | land                 | .70 30 | +place               | earth .3, people .2, field .2, kingdom .3, place .15, shore .1 | king earth .2, people earth .3
foreign-land  | n place    | foreign land         | .42 6  |                      | enemy .1, wilderness .1                        | stranger land .5, far land .4, mountain land .2
stone         | n stuff    | stone                | .86 33 | @ +person+place      | rock .45, weight .35, mountain .2, gem .25, hammer .2, knife .15, seed .15, hailstone .15, testicle .1
rock          | n place    | rock [at:on]         | .60 8  | @stone +place        | cliff .3, stone .4, mountain .2, fort .15      | big stone .7, mountain stone .3
sand          | n stuff    | sand~ [at:on]        | .66 8  | +place               | dust .3, shore .25, desert .2                  | stone flour .3, stone dust .3
dust          | n stuff    | dust~                | .55 9  |                      | ash .25, earth .3, sand .15, flour .15, smoke .15, fog .1 | dry earth .4, earth flour .3, earth smoke .2
mud           | n stuff    | mud~                 | .55 9  |                      | clay .4, marsh .3, dirty .25, dung .15         | wet earth .5, soft earth .35, water earth .25
clay          | n stuff    | clay~                | .60 9  |                      | mud .25, pot .25, brick .25, tablet .2, earth .15 | pot earth .5, fat earth .3, white earth .15
pit           | n place    | pit                  | .55 7  |                      | grave .4, hole .4, well .3, trap .25, ditch .2, underworld .1, prison .1 | earth hole .5, earth mouth .2, patient(dig) .4
volcano       | n place    | volcano/volcanoes [at:on] | .48 2 | @ ~mountain +place | underworld .1, peak .1                       | fire mountain .8, smoke mountain .4
mound         | n place    | mound [at:on]        | .52 5  | @ +place             | hill .4, tomb .35, heap .3, ruin .3            | earth heap .5, town heap .2, augmentative(heap) .2
`);

export const WATER = rows('water', `
water         | n stuff    | water~               | .93 45 | @ +place             | river .3, lake .1, sea .1, rain .15, tear .05, broth .05
river         | n place    | river [at:on]        | .74 26 | @ +person+place+god  | stream .2, water .15, valley .2, canal .15, boundary .1, road .05 | flow water .45, big water .4, long water .15
stream        | n place    | stream [at:on]       | .52 9  | @river +place        | river .3, ditch .15, canal .15, valley .15, spring .1 | small river .5, diminutive(river) .5, mountain water .2
spring        | n place    | spring [at:at]       | .62 10 | @ +place+god         | well .3, stream .2, beginning .15, cause .05   | water eye .5, water head .3, water mouth .25, cold water .1
lake          | n place    | lake [at:on]         | .60 8  | @ +place             | sea .25, pool .3, marsh .2                     | big pool .3, sweet sea .3, stand water .3, wide water .2
sea           | n place    | sea [at:on]          | .72 16 | @sea-waves ~sea the +place+god | lake .25, wave .05, west .1          | big water .5, salt water .4, big lake .25, bitter water .2
gulf          | n place    | gulf                 | .42 2  | ~sea +place          | harbour .35, strait .1                         | sea belly .35, sea arm .3, sea chest .15
strait        | n place    | strait [at:at]       | .42 2  | ~sea +place          | ford .15, narrow .1                            | narrow sea .5, sea throat .35, sea gate .3, sea neck .2
wave          | n thing    | wave                 | .58 5  | @sea-waves ~sea      | sea .15, flood .1                              | water hill .4, water horn .1, sea hill .2
pool          | n place    | pool [at:at]         | .50 5  | +place               | lake .3, marsh .15, well .15, pit .1           | stand water .4, small lake .4, water pit .4
river-mouth   | n place    | river mouth [at:at]  | .42 3  | ~sea +place          | harbour .2, marsh .15                          | river mouth .8, river tail .15, river gate .1
bank          | n place    | bank [at:on]         | .50 8  | ~river +place        | shore .35, side .3, edge .25, boundary .1      | river lip .4, river side .4, river edge .4
ford          | n place    | ford [at:at]         | .48 5  | ~river +place        | bridge .15, path .1                            | place(cross) .5, river road .3, foot water .2
canal         | n place    | canal [at:on]        | .50 8  | @ !irrigation +place | ditch .3, river .15, boundary .1               | dig river .4, field river .25, water road .3
ditch         | n place    | ditch                | .48 5  | ~river ~marsh        | canal .3, furrow .25, pit .2, boundary .15, grave .1 | patient(dig) .5, long pit .4, earth furrow .2
dam           | n thing    | dam [at:on]          | .42 3  | !irrigation          | wall .15, bridge .1, pool .1                   | water wall .6, river wall .4, river gate .1
aqueduct      | n thing    | aqueduct [at:on]     | .38 1  | !aqueduct            | canal .2                                       | water bridge .4, water road .4, stone river .4
well          | n place    | well [at:at]         | .66 10 | @ +place             | spring .25, pit .2                             | water pit .5, dig spring .3, water hole .3
drop          | n thing    | drop                 | .55 4  |                      | tear .2, bead .15, small .05                   | diminutive(water) .4, small water .3, patient(fall) .2
flow          | v intr     | flow                 | .55 8  | @river               | run .15, river .15, melt .15, pour .1, pass-by .05 | water go .4, water run .3
`);

export const SKY = rows('sky', `
sky           | n place    | sky                  | .80 22 | the +person+god      | god .25, cloud .15, high .1, day .1, top .05   | high place .2, god house .1
sun           | n thing    | sun                  | .84 28 | @ the +person+god    | day .5, god .15, light .1, summer .1, gold .05 | day eye .3, sky eye .2, sky fire .2, day lamp .1
moon          | n thing    | moon                 | .84 22 | @moon-crescent the +person+god | month .7, night .05, silver .05      | night sun .3, night lamp .2, night light .2
star          | n thing    | star                 | .84 14 | @ +person+god        | fate .25, god .15, omen .1                     | night eye .3, small sun .1, sky ember .15
light         | n stuff    | light~               | .64 16 | @sun +person+god     | day .3, lamp .3, dawn .2, bright .25, world .1, life .1, joy .05 | abstract(bright) .5, abstract(shine) .5
darkness      | n stuff    | darkness~            | .55 9  | @night               | night .35, evening .15, underworld .15, eclipse .15, fog .15 | abstract(dark) .8, night cover .1
shadow        | n thing    | shadow               | .64 7  |                      | soul .3, ghost .3, darkness .25, image .15     | dark image .3, sun back .15
cloud         | n thing    | cloud                | .66 9  | @                    | fog .35, sky .3, rain .15, darkness .1         | sky smoke .3, sky cover .2, rain bag .1
rain          | n stuff    | rain~                | .70 14 | @ +person+god+month  | storm .15, water .15, sky .1, rainy-season .15 | sky water .5
storm         | n thing    | storm                | .50 9  | @whirlwind +person+god+month | wind .25, anger .1, disaster .1, rain .1 | big wind .5, sky anger .2, black wind .2
thunder       | n stuff    | thunder~             | .60 6  | +person+god          | lightning .3, storm .2, god .1, drum .05       | sky voice .4, sky drum .3, god voice .2, sky lion .05
lightning     | n stuff    | lightning~           | .58 5  | @ +person+god        | thunder .2, fire .1, swift .1, sword .05       | sky fire .5, storm fire .25, sky arrow .2, sky snake .15
wind          | n thing    | wind                 | .80 14 | @ +person+god+month  | breath .2, soul .15, storm .2, side .1, ghost .1, news .03 | abstract(blow) .4, sky breath .3
snow          | n stuff    | snow~                | .78 7  | @ ~snow ~cold ~mountain +place+month | ice .15, winter .25, white .15 | white rain .4, sky flour .15, winter rain .3
ice           | n stuff    | ice~ [at:on]         | .66 4  | ~snow ~cold ~mountain +month | frost .35, cold .2, glass .1, snow .1  | hard water .4, cold stone .2, patient(freeze) .4
frost         | n stuff    | frost~               | .55 3  | ~snow ~cold ~mountain | ice .3, cold .25, dew .15, winter .1          | white dew .4, abstract(freeze) .4
hailstone     | n stuff    | hail~                | .50 2  |                      | ice .15, disaster .1                           | ice stone .4, sky stone .3, stone rain .3
fog           | n stuff    | fog~                 | .50 4  |                      | cloud .4, darkness .15, smoke .15              | low cloud .4, water smoke .3, earth cloud .3
dew           | n stuff    | dew~                 | .58 3  | +person              | frost .15, drop .15, sweat .1                  | night water .4, dawn water .3, grass water .25
rainbow       | n thing    | rainbow              | .45 1  | @                    | omen .15, bridge .05                           | sky bow .5, rain bow .4, god bow .3, sky belt .25, sky snake .1
north         | n place    | north~ [at:in]       | .50 6  | the                  | left .1, winter .05, darkness .05              | left side .3, cold side .3, bear side .1
south         | n place    | south~ [at:in]       | .50 6  | the                  | right .1, noon .1, summer .05                  | noon side .4, right side .3, sun side .2
east          | n place    | east~ [at:in]        | .52 7  | the                  | dawn .25, front .15, right .03                 | sun rise .5, dawn side .4, sun gate .1
west          | n place    | west~ [at:in]        | .52 6  | the                  | evening .25, underworld .15, back .1, sea .05  | sun enter .4, evening side .4, sun fall .3
comet         | n thing    | comet                | .42 1  | @                    | omen .35, disaster .1                          | hair star .4, tail star .4, broom star .3, smoke star .2
wandering-star | n thing   | wandering star       | .45 2  | @star +god           | star .2, fate .15, god .1                      | wander star .5, sheep star .2, god star .2
eclipse       | n thing    | eclipse              | .42 2  | @                    | omen .3, darkness .2, disaster .15             | sun death .35, dark sun .3, dragon eat .2, sun night .15
halo          | n thing    | halo                 | .42 1  |                      | crown .1, omen .2                              | moon house .3, moon fold .3, moon ring .3, moon crown .2
to-rain       | v weather  | rain                 | .66 10 | @rain                | flow .1, pour .1                               | rain fall .5, sky weep .1, make(rain) .5
shine         | v intr     | shine/shone/shone    | .58 11 | @sun +person         | burn .2, bright .35, beautiful .15, white .1, laugh .1, rejoice .1
blow          | v intr     | blow/blew/blown      | .66 7  | @wind                | breathe .3, swell .1, play-music .15, kindle .1 | wind go .2
freeze        | v intr     | freeze/froze/frozen  | .54 3  | @snow ~snow ~cold ~mountain | cold .15, hard .1, burn .05             | become(cold) .3, become(hard) .2, ice make .2
`);

export const FIRE = rows('fire', `
fire          | n stuff    | fire                 | .86 26 | @ +person+god+month  | hearth .3, burn .1, wood .15, anger .1, fever .1, light .1, family .05
flame         | n thing    | flame                | .52 5  | @fire +person        | fire .25, light .1, shine .1                   | fire tongue .5, abstract(burn) .2
smoke         | n stuff    | smoke~               | .74 7  | @                    | incense .25, fog .15, cloud .1, ash .05        | fire breath .3, fire cloud .3
ash           | n stuff    | ashes*               | .62 5  |                      | dust .3, grey .25, hearth .1, ruin .1          | fire dust .5, fire flour .25
ember         | n thing    | ember                | .50 3  |                      | charcoal .5, ash .15, hearth .1                | fire seed .3, fire stone .2, red wood .1
torch         | n thing    | torch                | .42 4  | @ +person            | lamp .3, light .1, flame .1                    | fire stick .5, night fire .2, light stick .3
burn          | v intr     | burn                 | .66 10 | @fire                | shine .2, cook .1, hot .15, to-hurt .1, angry .05 | fire eat .1
burn-down     | v trans    | burn down/burned down/burned down | .55 9 | @fire           | destroy .35, kindle .15, to-sacrifice .1       | causative(burn) .7, fire give .3, fire eat .15
kindle        | v trans    | kindle               | .52 5  | @fire                | burn .15, begin .05                            | fire make .4, fire strike .3, causative(burn) .4
melt          | v intr     | melt                 | .54 3  |                      | flow .15, soft .05, cast .1                    | water become .3, become(water) .3, become(soft) .2
quench        | v trans    | quench               | .48 4  |                      | destroy .1, kill .1, finish .05                | fire kill .6, causative(die) .1
`);

export const SPACE = rows('space', `
place         | n place    | place [at:in]        | .66 25 |                      | ground .15, town .15, village .1, seat .05     | place(stand) .4, place(sit) .3, foot place .1
side          | n place    | side [at:at]         | .56 16 |                      | rib .15, edge .25, bank .15, hand .05          | rib place .1
top           | n place    | top [at:on]          | .56 9  | @up                  | head .2, peak .3, high .2, roof .1             | high place .4, head place .3
bottom        | n place    | bottom [at:at]       | .55 8  | @down                | ground .3, foundation .3, buttocks .25, low .2, foot .05 | low place .4, foot place .25
middle        | n place    | middle               | .60 9  | @between             | belly .1, heart .1                             | heart place .3, belly place .2, f:quant:half place .2
front         | n place    | front [at:at]        | .52 6  | @face                | face .2, forehead .15, first .15, east .05     | face side .5, face place .3
edge          | n place    | edge [at:on]         | .55 7  |                      | side .3, lip .1, boundary .3, blade .2, end .2, hem .15 | side place .2
corner        | n place    | corner [at:at]       | .55 5  |                      | edge .2, horn .05, side .1, street .05         | wall horn .2, wall elbow .3, sharp place .1
point         | n thing    | point                | .50 5  |                      | peak .2, top .2, edge .15, end .15, thorn .1, arrow .05 | sharp head .3, sharp place .3, tooth place .1
hole          | n place    | hole                 | .58 8  |                      | pit .35, cave .2, mouth .1, window .15, wound .05 | patient(pierce) .4, empty place .2, small mouth .2
ring          | n thing    | ring                 | .55 5  | @ +place             | bracelet .3, round .2, assemble .05, crown .05 | round thing .1, finger rope .15, patient(bend) .3
heap          | n group    | heap                 | .50 6  |                      | mound .4, hill .2, crowd .1                    | patient(gather) .5, high place .1
piece         | n thing    | piece                | .48 7  |                      | share .4, sherd .25                            | patient(break) .5, patient(cut) .5, small share .2
`);
