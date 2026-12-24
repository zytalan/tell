/** What grows by itself and what is grown. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const PLANTS = rows('plants', `
tree          | n plant    | tree                 | .78 20 | @ +person+place+god  | wood .35, forest .2, oak .15, pillar .1, beam .1, stick .05
wood          | n stuff    | wood~                | .68 14 | @log                 | timber .3, tree .2, forest .2, stick .15, fire .1, boat .03 | tree flesh .2, tree bone .1, patient(cut) .1
timber        | n stuff    | timber~              | .48 7  | @log                 | beam .35, wood .2, ship .05                    | house wood .4, long wood .2, patient(cut) .3, patient(build) .1
branch        | n plant    | branch               | .60 6  | @                    | stick .2, arm .15, finger .05, stream .05, descendant .05 | tree arm .5, tree hand .2, tree horn .1
leaf          | n plant    | leaf/leaves          | .76 8  | @ +month             | herb .15, letter .1, ear .05, feather .05, thin .05 | tree hair .2, tree feather .15, tree ear .1, tree tongue .05
root          | n plant    | root                 | .78 6  | @                    | beginning .15, cause .15, medicine .15, sinew .15, foundation .1, family .1, foot .03 | tree foot .3, tree sinew .2, earth branch .15
trunk         | n plant    | trunk                | .50 3  | @log                 | pillar .15, body .15, wood .1, boat .05        | tree body .4, tree leg .15, tree bone .1
bark          | n plant    | bark~                | .68 4  |                      | skin .3, leather .1, shell .05, boat .05, writing .03 | tree skin .7, tree hide .2, tree cloak .05
thorn         | n plant    | thorn                | .66 4  | @                    | point .15, bush .15, needle .15, nail .1, tooth .05 | tree needle .3, tree tooth .2, tree claw .15
flower        | n plant    | flower               | .56 7  | @ +person+place+month | bloom .1, colour .05, beautiful .05, fruit .05, girl .03 | patient(bloom) .3, field star .05, grass star .05
fruit         | n plant    | fruit                | .56 10 | @ +person+month      | apple .2, seed .15, child .1, profit .1, harvest .1, food .05 | tree food .3, tree child .1, sweet seed .1
seed          | n plant    | seed                 | .74 10 | @ +god+month         | descendant .25, grain .25, fruit .1, family .05, beginning .05 | patient(sow) .6, fruit bone .2, fruit stone .15, tree egg .1
grass         | n plant    | grass                | .66 9  | @ +place+month       | herb .25, pasture .2, straw .2, fodder .2, green .15 | cattle food .15, earth hair .15, green hair .05
reed          | n plant    | reed                 | .62 9  | @ ~marsh ~river +person+place+god | flute .15, pen .15, arrow .1, cubit .05, stick .05 | water grass .3, marsh grass .3, water stick .15
herb          | n plant    | herb                 | .50 6  | @leaf                | medicine .4, grass .15, spice .15, poison .1, magic .05 | medicine grass .4, small grass .1, good grass .1
bush          | n plant    | bush                 | .50 4  | @thorn               | forest .15, thorn .15, tree .05                | small tree .5, diminutive(tree) .3, thorn tree .2
# trees
oak           | n plant    | oak                  | .62 5  | @tree ~forest ~mountain +person+place+god | tree .25, hard .05, strong .05 | hard tree .2, thunder tree .1, king tree .1, pig tree .05
pine          | n plant    | pine                 | .60 5  | @tree ~forest ~mountain ~cold ~snow +place | resin .25, torch .15, tree .05 | resin tree .5, needle tree .3, torch tree .1
cedar         | n plant    | cedar                | .54 5  | @ ~mountain +place   | timber .1, incense .05, pillar .02             | sweet wood .15, god tree .1, mountain tree .15, incense tree .15
birch         | n plant    | birch                | .70 4  | @tree ~cold ~snow ~forest +person | bark .05, white .02               | white tree .5, bark tree .2, bright tree .2
willow        | n plant    | willow               | .56 3  | @tree ~river ~marsh +place | basket .1, bend .05                      | water tree .4, river tree .3, basket tree .2, bend tree .1
palm          | n plant    | palm                 | .56 6  | @ ~warm ~desert +person+place | date .25, victory .02                 | date tree .6, feather tree .1
date          | n plant    | date                 | .56 6  | @palm ~warm ~desert  | fruit .1, honey .1, sweet .05                  | palm fruit .5, honey fruit .2, desert bread .02
olive         | n plant    | olive                | .56 5  | @ ~warm +place       | oil .2                                         | oil fruit .6, oil tree .3
fig           | n plant    | fig                  | .58 5  | @fruit ~warm +person | fruit .05, sweet .05                           | sweet fruit .2, milk fruit .1, seed fruit .1
apple         | n plant    | apple                | .58 5  | @fruit ~forest ~mountain +person | fruit .2, breast .02               | red fruit .3, round fruit .1, yellow fruit .1
pomegranate   | n plant    | pomegranate          | .44 2  | @ ~warm +person      | apple .1                                       | seed apple .4, red apple .2, blood fruit .1
nut           | n plant    | nut                  | .64 4  |                      | seed .1, shell .05, testicle .03, head .02     | hard fruit .3, bone fruit .15, stone fruit .15
vine          | n plant    | vine                 | .56 4  | @ ~warm +place       | wine .1, rope .1, vineyard .1                  | wine tree .5, grape tree .3, wine rope .1
grape         | n plant    | grape                | .52 4  | @ ~warm              | wine .1, fruit .05                             | vine fruit .5, wine fruit .4
# crops
grain         | n stuff    | grain~               | .56 18 | @grain-ear !farming +place+god | barley .3, wheat .2, seed .2, food .15, bread .05, ounce .03 | collective(seed) .4, field seed .3, bread seed .2, field food .1
barley        | n stuff    | barley~              | .64 11 | @grain-ear !farming  | grain .35, beer .05, wheat .05                 | beer grain .3, beard grain .2, field grain .1
wheat         | n stuff    | wheat~               | .62 9  | @grain-ear !farming  | grain .25, flour .1, bread .05                 | white grain .4, bread grain .4, flour grain .2
millet        | n stuff    | millet~              | .56 4  | @grain-ear !farming  | grain .25, porridge .1                         | small grain .4, porridge grain .15, bird grain .15
rice          | n stuff    | rice~                | .56 4  | @grain-ear !farming ~warm ~marsh | grain .2, food .15                 | water grain .4, marsh grain .3
flax          | n stuff    | flax~                | .58 4  | !farming             | linen .4, thread .15                           | linen grass .4, thread grass .3, thread herb .2
sesame        | n stuff    | sesame~              | .48 4  | @pod !farming ~warm  | oil .15                                        | oil seed .5, oil grain .3
bean          | n plant    | bean                 | .58 5  | @pod !farming        | seed .05, testicle .02                         | big seed .2, green seed .15, flat seed .1
onion         | n plant    | onion                | .52 5  | @ !farming           | garlic .2                                      | sharp root .3, weep herb .15, white root .1
garlic        | n stuff    | garlic~              | .50 4  | @onion !farming      | onion .2                                       | sharp onion .3, white onion .3, spear onion .15, tooth onion .1
# what else is gathered
papyrus       | n stuff    | papyrus~             | .46 4  | @reed ~marsh ~warm   | scroll .25, reed .2, letter .05                | writing reed .3, river reed .2, boat reed .1
lotus         | n plant    | lotus                | .44 3  | @ ~marsh ~warm +person+god | flower .2                                | water flower .5, river flower .15, sun flower .1
spice         | n stuff    | spice                | .42 5  | !market              | herb .15, incense .1, medicine .1              | food herb .3, smell herb .3, foreign herb .2
resin         | n stuff    | resin~               | .54 4  |                      | incense .35, bitumen .15, amber .15            | tree blood .4, tree tear .3, tree water .15, pine water .1
bloom         | v intr     | bloom                | .48 4  | @flower              | open .1, shine .1, grow .1                     | flower open .4, make(flower) .4
wither        | v intr     | wither               | .46 4  |                      | dry .15, die .15, weak .1, old .05             | become(dry) .5, leaf die .2, leaf fall .15
`);

export const FARMING = rows('farming', `
field         | n place    | field                | .68 17 | @ !farming +place    | earth .15, plain .15, land .15, property .1, outside .1, pasture .1, battle .03 | plough earth .4, seed earth .3, place(to-plough) .4, place(sow) .3
garden        | n place    | garden               | .52 7  | @ !farming +place    | field .15, vineyard .15, fold .03              | wall field .3, tree field .3, house field .3, herb field .15
vineyard      | n place    | vineyard             | .46 4  | @vine !wine +place   | garden .15, wine .05                           | vine field .5, wine garden .4, vine garden .3
harvest       | n abstract | harvest              | .54 10 | @sheaf !farming +person+month | autumn .25, summer .1, year .1, profit .05, food .05 | abstract(reap) .6, abstract(gather) .3, grain time .15
furrow        | n place    | furrow               | .58 4  | @plough !farming     | line .25, ditch .15, path .1, boundary .05     | patient(to-plough) .5, plough road .2, plough footprint .2
plough        | n thing    | plough               | .64 8  | @ !farming +month    | acre .1, star .02                              | instrument(to-plough) .4, ox hoe .3, earth knife .2, earth hook .1
to-plough     | v trans    | plough               | .68 7  | @plough !farming     | dig .15, to-work .1, sow .1, write .03         | earth cut .3, earth turn .3, earth open .2, plough pull .1
hoe           | n thing    | hoe                  | .54 5  | @ !farming           | plough .15, axe .1                             | instrument(dig) .5, earth axe .3, earth hook .1
sickle        | n thing    | sickle               | .56 4  | @ !farming +god      | knife .1, sword .1, hook .1, moon .02          | instrument(reap) .5, crooked knife .4, grain knife .3
yoke          | n thing    | yoke                 | .68 5  | @ !farming           | pair .2, acre .15, obey .05, load .05          | neck wood .4, ox wood .3, instrument(join) .3
sow           | v trans    | sow/sowed/sown       | .66 7  | @ !farming +month    | scatter .2, to-plant .2, throw .1, beget .05   | seed throw .4, seed scatter .3, seed put .3
to-plant      | v trans    | plant                | .54 6  | @sprout !farming     | set-up .15, sow .1, build .05, create .03      | causative(grow) .3, tree put .2, root put .2
reap          | v trans    | reap                 | .58 6  | @sickle !farming     | cut .2, gather .15, kill .03                   | grain cut .5, sickle cut .3, make(harvest) .2
thresh        | v trans    | thresh               | .52 3  | !farming +month      | strike .15, trample .15, crush .1              | grain trample .4, grain strike .4
threshing-floor | n place  | threshing floor [at:on] | .48 3 | !farming +place    | floor .1, halo .1, assembly .05, market .03    | place(thresh) .6, grain floor .3, round floor .1
winnow        | v trans    | winnow               | .50 2  | @pitchfork !farming  | scatter .1, choose .05                         | wind throw .4, grain throw .2, chaff throw .2
straw         | n stuff    | straw~               | .58 4  | !farming             | fodder .2, bed .05, yellow .05                 | grain grass .3, patient(thresh) .15, yellow grass .15, patient(spread) .15
chaff         | n stuff    | chaff~               | .52 2  | !farming             | straw .2, dust .15, shell .05                  | grain skin .4, grain dust .3, patient(winnow) .2, grain shell .15
sheaf         | n thing    | sheaf/sheaves        | .50 3  | @ !farming           | bundle .3, heap .1                             | grain bundle .5, patient(tie) .2, straw bundle .1
ear-of-grain  | n plant    | ear of grain         | .58 4  | @grain-ear !farming +person+god | grain .15, point .05                | grain head .5, grain horn .1, grain beard .1
ripe          | adj        | ripe                 | .52 4  | @grain-ear           | sweet .1, old .1, soft .05, yellow .05         | patient(cook) .2, having(fruit) .15, harvest yellow .1
fertile       | adj        | fertile              | .42 4  | @grain-ear           | rich .15, fattened .1, good .1, black .03      | having(fruit) .3, having(seed) .2, having(fat) .2
barren        | adj        | barren               | .48 4  |                      | empty .2, dry .1, naked .05                    | lacking(child) .4, lacking(seed) .3, lacking(fruit) .3
irrigate      | v trans    | irrigate             | .46 4  | @canal !irrigation   | pour .1, fill .05                              | water give .4, causative(drink) .4, water to-lead .3
dig           | v trans    | dig/dug/dug          | .60 8  | @hoe                 | pierce .1, carve .1, bury .1, to-plough .1, seek .05 | hole make .3, make(pit) .3, earth strike .2
`);
