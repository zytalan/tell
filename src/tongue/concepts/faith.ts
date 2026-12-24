/** Gods and what is done for them, writing and school, music, and the days when everything goes wrong. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const FAITH = rows('faith', `
god           | n god      | god                  | .68 22 | @ +person+place+month | sky .2, lord .15, ghost .1, image .1, demon .05 | sky lord .3, high lord .3, patient(worship) .2, having(light) .15, patient(call) .15
goddess       | n god      | goddess              | .56 8  | @idol +person+god    | lady .1, queen .05                             | female(god) .7, sky lady .3, holy lady .2
temple        | n place    | temple               | .48 12 | @ !temple +place     | shrine .15, house .1, palace .05, storehouse .03 | god house .7, holy house .4, big house .2
shrine        | n place    | shrine               | .46 5  | @temple +place       | temple .3, altar .15, grave .05, house .05     | holy place .4, small temple .4, diminutive(temple) .3, god hut .2
altar         | n thing    | altar                | .46 4  | @                    | hearth .15, table .1, shrine .1                | place(to-sacrifice) .5, god table .4, sacrifice stone .4, offering table .3, blood stone .2
priest        | n man      | priest               | .48 10 | @                    | sorcerer .15, diviner .15, teacher .05, father .03 | agent(to-sacrifice) .5, god servant .4, holy man .3, god man .3, temple man .3
priestess     | n woman    | priestess            | .44 3  | @priest !temple      | sorcerer .1, lady .05, bride .02               | female(priest) .6, god woman .3, god wife .3, god bride .2, holy woman .2
prophet       | n person   | prophet              | .42 3  |                      | diviner .25, mad .1, messenger .05             | agent(prophesy) .6, god mouth .3, god messenger .3, agent(see) .2
diviner       | n person   | diviner              | .42 4  |                      | sorcerer .2, physician .1, priest .1           | omen person .4, omen priest .3, liver man .15, bird man .15, star man .1
image         | n thing    | image                | .46 8  | @idol                | shadow .1, face .1, god .1, sign .05           | patient(carve) .4, stone person .2, god stone .2, abstract(same) .2
worship       | v trans    | worship              | .44 5  | @raised-arms         | to-honour .2, serve .2, bow-down .15, to-fear .15, pray .15 | god serve .4, god fear .2, knee fall .2, foot kiss .15
pray          | v say-that | pray [comp:that]     | .50 8  | @raised-arms         | request .3, speak .05, bow-down .05, worship .1 | god request .4, god speak .3, god call .3, hand lift .15
prayer        | n abstract | prayer               | .46 5  | @raised-arms         | vow .15, hymn .15, word .1                     | abstract(pray) .7, god word .2, heart word .1
to-sacrifice  | v ditrans  | sacrifice            | .48 6  | @altar               | slaughter .3, kill .1, pour .05, give .03      | god slaughter .3, blood give .3, god give .3, make(holy) .3, god feed .2
sacrifice     | n thing    | sacrifice            | .48 6  | @altar               | offering .3, feast .15, meat .1                | abstract(to-sacrifice) .5, patient(to-sacrifice) .5, blood gift .3, god meat .2
offering      | n thing    | offering             | .46 7  | @spouted-jar         | gift .25, sacrifice .2, tribute .1             | god gift .5, altar gift .2, god bread .2, patient(pour) .2, patient(put) .1
incense       | n stuff    | incense~             | .48 5  | @incense-burner !market | perfume .25, smoke .15, resin .1, smell .05 | god smoke .4, sweet smoke .4, holy smoke .4, smell resin .3
vow           | n abstract | vow                  | .42 4  |                      | oath .25, prayer .15, gift .05                 | abstract(promise) .5, god oath .3, god debt .2
feast         | n abstract | feast                | .48 8  | @dancer              | meal .15, day .1, joy .1                       | holy day .4, god day .4, big meal .4, sacrifice day .2, joy day .2
procession    | n abstract | procession           | .38 2  |                      | journey .1, line .1, funeral .05, crowd .05    | god journey .3, holy walk .3, feast road .2, abstract(walk) .1
rite          | n abstract | rite                 | .44 5  |                      | custom .3, law .1, magic .1, secret .05        | god custom .4, holy deed .4, god work .4, holy work .3
holy          | adj        | holy                 | .48 10 | +person+place+god+month | pure .2, bright .1, whole .05, secret .05   | having(god) .4, patient(bless) .2, like(god) .2
pure          | adj        | pure                 | .50 6  | +person              | clean .3, holy .15, innocent .1, bright .1, true .05, white .03 | negative(dirty) .4, patient(wash) .3, water clean .3, like(water) .2
purify        | v trans    | purify               | .44 4  | @water               | wash .25, heal .05                             | make(pure) .7, holy wash .3, smoke wash .1, fire wash .1
sin           | n abstract | sin                  | .44 5  |                      | crime .35, mistake .2, evil .15, debt .05      | god crime .4, holy crime .2, god debt .1, bad road .15
bless         | v trans    | bless                | .44 6  | @raised-arms +person | praise .2, greet .2, to-curse .03              | good say .5, hand put .3, make(holy) .2, god greet .2
curse         | n abstract | curse                | .48 7  |                      | evil .15, spell .15, oath .1, sickness .05     | abstract(to-curse) .6, bad word .5, evil word .4, bad spell .2
to-curse      | v trans    | curse                | .48 7  |                      | swear .15, blame .1                            | bad say .5, evil say .4, apply(curse) .4
omen          | n abstract | omen                 | .46 6  | @star                | sign .3, fate .15, bird .1                     | god sign .5, sky sign .4, fate sign .3, bird sign .3
prophesy      | v say-that | prophesy [comp:that] | .42 3  |                      | say .1, sing .05                               | fate say .5, f:adp:before say .3, god speak .3, omen say .3
fate          | n abstract | fate                 | .46 6  | +god                 | share .2, death .1, end .05, time .05          | patient(say) .3, life share .4, life thread .3, god share .2, patient(spin) .2
ghost         | n person   | ghost                | .50 5  | @ taboo.35           | demon .3, soul .3, shadow .2, wind .03         | dead soul .4, dead person .4, dead shadow .3, grave person .2, night person .15
demon         | n person   | demon                | .44 6  | @mask taboo.25       | ghost .2, evil .15, sickness .1, god .1, enemy .05 | bad god .3, evil wind .3, bad ghost .2, night god .2, sickness god .2
soul          | n abstract | soul                 | .52 8  | +person              | life .3, breath .2, ghost .2, mind .15, person .1, heart .1 | life breath .3, heart breath .15, breath bird .1, inside person .1
underworld    | n place    | underworld           | .50 5  | the taboo.1          | pit .15, grave .2, darkness .1, death .1       | dead land .4, below land .3, dark land .3, low world .3, dead town .2
giant         | n person   | giant                | .46 4  | +place               | hero .1, demon .15, big .05, old-man .03       | big man .5, high man .4, big person .4, augmentative(man) .4, rock man .1
dragon        | n animal   | dragon               | .46 4  | @snake taboo.2 +god  | snake .2, demon .1, river .02                  | big snake .5, augmentative(snake) .4, sky snake .3, sea snake .3, snake king .2
magic         | n abstract | magic~               | .44 5  |                      | spell .2, medicine .15, power .1, poison .1, craft .1 | sorcerer craft .5, secret craft .4, night craft .3, word power .2
sorcerer      | n person   | sorcerer             | .44 5  | taboo.1              | physician .2, priest .15, old-woman .05        | magic person .4, medicine man .3, spell singer .2, herb woman .2, night man .15
spell         | n abstract | spell                | .44 4  | @knot                | song .2, magic .2, word .15, curse .1          | magic word .5, magic song .4, medicine word .3, patient(sing) .3, knot word .1
anoint        | v trans    | anoint               | .42 3  |                      | smear .35, bless .1, heal .05                  | apply(oil) .6, oil smear .5, oil pour .4
splendour     | n abstract | splendour~           | .42 5  | @winged-sun +person+god | glory .35, beauty .2, light .2, fear .1     | abstract(bright) .4, god light .4, abstract(shine) .3, king light .2, god fire .2
`);

const SCRIPT = rows('writing', `
write         | v trans    | write/wrote/written  | .48 9  | @reed-pen            | engrave .15, paint .1, carve .1                | sign make .4, make(sign) .3, sign put .3, sign paint .3, reed press .2
writing       | n abstract | writing~             | .44 5  | @writing-tablet +god | letter .15, tablet .05                         | abstract(write) .7, collective(sign) .3, sign craft .3
tablet        | n thing    | tablet               | .48 8  | @writing-tablet      | letter .3, brick .05                           | writing clay .4, writing stone .3, writing wood .3, writing brick .2
letter        | n thing    | letter               | .46 8  | @scroll              | message .25, tablet .1, sign .05               | message tablet .4, patient(send) .3, word tablet .3, far word .1
scroll        | n thing    | scroll               | .44 4  | @                    | letter .15, hide .03                           | writing hide .4, writing leaf .3, writing leather .3, writing bark .2, patient(turn) .15
pen           | n thing    | pen                  | .44 2  | @reed-pen            |                                                | instrument(write) .6, writing reed .4, writing feather .3, writing stick .2
ink           | n stuff    | ink~                 | .44 2  |                      | black .1, dye .05                              | writing water .4, black water .3, writing charcoal .2, lamp ash .15
scribe        | n person   | scribe               | .46 7  | @ +person+god        | official .15, wise .1, teacher .1              | agent(write) .6, tablet man .4, writing man .3, sign man .2
read          | v trans    | read/read/read       | .44 6  |                      | to-count .15, call .1, learn .1, gather .03    | sign say .3, sign to-count .2, tablet call .2, sign see .2, sign gather .15
copy          | v trans    | copy                 | .40 3  |                      | write .15                                      | again write .4, second write .3, make(same) .2
archive       | n place    | archive              | .38 3  | @writing-tablet      | storehouse .1, box .1                          | tablet house .6, tablet storehouse .4, letter house .3, tablet box .2
school        | n place    | school               | .40 4  |                      |                                                | tablet house .4, learn house .4, place(learn) .4, place(teach) .3, scribe house .3
pupil         | n person   | pupil                | .40 3  |                      | child .1, servant .05, son .05                 | agent(learn) .6, school child .4, school son .3, tablet child .2
list          | n thing    | list                 | .42 4  |                      | line .15, account .1, number .05, tablet .05   | name line .3, name tablet .3, collective(name) .3
inscription   | n thing    | inscription          | .40 4  |                      | writing .2, stela .1, letter .05               | patient(engrave) .5, stone writing .4, stone word .2, wall writing .2
`, { needs: 'writing' });

const LEARNING = rows('writing', `
sign          | n thing    | sign                 | .50 9  | @knot                | omen .2, footprint .1, scar .1, seal .1, word .05, standard .05, name .03 | instrument(recognise) .3, patient(show) .2, patient(cut) .1
seal          | n thing    | seal                 | .46 6  | @ !town              | sign .2, ring .1, coin .05                     | sign stone .3, name stone .3, instrument(to-seal) .3, clay sign .2, name ring .1
to-seal       | v trans    | seal                 | .42 4  | @seal !town          | close .3, press .1, finish .1                  | apply(seal) .5, seal press .4, clay close .3, clay press .2
teacher       | n person   | teacher              | .42 5  | @old-person          | master .25, elder .1, guide .05, father .03    | agent(teach) .6, school father .3, word master .2
teach         | v ditrans  | teach/taught/taught [r:-] | .46 6 |                  | show .25, learn .2, to-lead .1, tell .05       | causative(know) .5, causative(learn) .4, road show .2, sign show .15
learn         | v trans    | learn/learnt/learnt  | .46 6  |                      | know .25, teach .15, hear .05                  | word take .3, wisdom take .2, heart put .2, wisdom eat .05
line          | n thing    | line                 | .46 4  | @stroke              | furrow .1, boundary .1, thread .1, list .05, edge .05 | patient(pull) .3, linen thread .2, straight sign .2, long sign .1
stela         | n thing    | stela/stelae         | .42 4  | @ !state +place             | pillar .15, stone .15, boundary-stone .1, image .05, grave .05 | stand stone .5, writing stone .3, name stone .3, long stone .3, patient(set-up) .3
engrave       | v trans    | engrave              | .40 4  | @chisel              | carve .3, write .3, dig .05                    | stone write .5, stone carve .3, deep cut .2, sign cut .2
erase         | v trans    | erase                | .40 3  | !writing                      | rub .25, destroy .2, forget .15                | sign rub .4, name destroy .2, name break .15, name kill .15
`);

export const WRITING = [...SCRIPT, ...LEARNING];

export const MUSIC = rows('music', `
song          | n abstract | song                 | .54 6  | @harp +person        | hymn .15, spell .15, story .1, lament .1, word .05 | patient(sing) .5, abstract(sing) .5, sweet word .2
sing          | v trans    | sing/sang/sung       | .60 8  |                      | praise .15, call .15, play-music .15, speak .05 | song say .3, make(song) .3, voice pull .15
singer        | n person   | singer               | .46 4  | +person              | priest .05, beggar .05                         | agent(sing) .7, song man .3, song woman .3
dance         | v intr     | dance                | .52 5  | @dancer              | play .2, leap .1, turn .1                      | foot play .3, foot strike .2, song walk .1
drum          | n thing    | drum                 | .52 4  | @                    | thunder .05, pot .03                           | strike hide .3, empty tree .2, instrument(strike) .2, dance hide .2
flute         | n thing    | flute                | .52 3  | @                    | reed .15, throat .03                           | song reed .4, blow reed .4, instrument(blow) .3, blow bone .15
harp          | n thing    | harp                 | .50 4  | @                    | bow .02                                        | song bow .3, instrument(play-music) .3, song wood .2, gut bow .1
trumpet       | n thing    | trumpet              | .48 3  | @                    | horn .15                                       | blow horn .4, war horn .4, bronze horn .3, call horn .2
play-music    | v trans    | play                 | .48 4  | @harp                | play .15, sing .1, touch .05                   | causative(sing) .3, song make .3, harp strike .3
play          | v intr     | play                 | .50 5  |                      | dance .15, mock .15, play-music .15, laugh .1  | joy make .15, reciprocal(laugh) .1, child do .05
game          | n abstract | game                 | .44 4  |                      | battle .05, joy .05                            | abstract(play) .6, play work .1
hymn          | n abstract | hymn                 | .42 3  | @raised-arms         | song .2, prayer .15                            | god song .5, praise song .4, holy song .4, temple song .3
lament        | n abstract | lament               | .44 3  | @mourner             | grief .1, prayer .05, song .05                 | weep song .5, dead song .4, grief song .4, abstract(mourn) .4
`);

export const DISASTER = rows('disaster', `
disaster      | n abstract | disaster             | .42 6  | taboo.1              | evil .15, grief .1, loss .1, war .03           | bad star .3, bad fate .3, big evil .3, god anger .3, bad day .2
flood         | n abstract | flood                | .56 7  | @water +god+month    | river .1, disaster .15, sea .05                | high water .4, big water .3, abstract(flow) .2, river anger .15
drought       | n abstract | drought              | .50 5  |                      | famine .15, heat .15, summer .05, thirst .05   | abstract(dry) .5, dry year .3, dry time .3, rain hunger .2
famine        | n abstract | famine               | .48 6  |                      | hunger .4, death .1, drought .1, disaster .1   | big hunger .5, hunger year .4, hunger time .3, empty year .2
earthquake    | n abstract | earthquake           | .46 3  | +god                 | disaster .1, thunder .05                       | earth shake .6, abstract(shake) .3, earth anger .2
collapse      | v intr     | collapse             | .44 5  | @fall                | fall .35, break .1, die .03                    | down fall .5, break fall .3, wall fall .3
ruin          | n place    | ruin                 | .46 5  | @mound +place        | mound .3, desert .1                            | patient(destroy) .4, patient(collapse) .3, old wall .3, empty house .3, break house .3
drown         | v intr     | drown                | .46 3  | @swimmer             | sink .3, die .1                                | water die .6, water sink .3
desolate      | adj        | desolate             | .42 4  |                      | empty .3, alone .1, sad .1, dry .05            | lacking(people) .4, people empty .3, patient(leave) .3, patient(destroy) .2
survive       | v intr     | survive              | .42 4  |                      | live .3, stay .15, flee .05                    | f:adp:over live .4, live stay .2, back stay .2
survivor      | n person   | survivor             | .40 3  |                      | remainder .2, fugitive .15                     | agent(survive) .6, remainder people .3, sword remainder .15
danger        | n abstract | danger               | .40 4  |                      | fear .15, evil .15                             | death road .2, narrow place .2, abstract(to-fear) .2, death edge .15
`);
