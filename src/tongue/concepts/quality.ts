/** Colours, qualities of things, and character. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const COLOUR = rows('colour', `
colour        | n abstract | colour               | .44 5  |                      | dye .2, skin .05, face .03                     | thing skin .2, thing face .1
white         | adj        | white                | .66 13 | +person+place+god    | bright .2, clean .1, grey .05, pure .05, beautiful .03 | like(milk) .2, like(snow) .2, like(salt) .1
black         | adj        | black                | .66 13 | +person+place        | dark .35, dirty .1, blue .05, bad .05          | like(charcoal) .2, patient(burn) .2, like(night) .15, like(crow) .15
red           | adj        | red                  | .74 12 | +person+place+god    | brown .1, yellow .05, angry .02, beautiful .03 | like(blood) .35, like(fire) .15, having(ochre) .1
green         | adj        | green                | .60 8  | @leaf +place         | blue .3, fresh .15, yellow .1, young .05, raw .05, living .05 | like(grass) .4, like(leaf) .3
blue          | adj        | blue                 | .48 6  | +place               | green .25, grey .1, black .1, dark .05         | like(sky) .4, like(lapis) .3, like(sea) .1
yellow        | adj        | yellow               | .52 5  | +person              | green .15, ripe .05, gold .05                  | like(gold) .3, like(straw) .2, like(gall) .1, like(sun) .1
brown         | adj        | brown                | .46 3  | +person              | red .15, black .1, dark .1                     | like(earth) .3, like(hide) .1, like(bear) .1
grey          | adj        | grey                 | .52 4  | +person              | old .15, white .1, blue .05                    | like(ash) .4, like(wolf) .1, like(dove) .1
purple        | adj        | purple/-             | .40 2  | !dye                 | red .15, precious .05                          | like(wine) .2, like(dye) .2, like(shell) .1
dark          | adj        | dark                 | .54 8  | @night +person       | black .25, secret .05, brown .05, sad .03, blind .03 | having(darkness) .3, lacking(light) .3, like(night) .2
bright        | adj        | bright               | .52 8  | @sun +person+god     | white .15, beautiful .1, clean .05, famous .05, holy .03, clever .03 | having(light) .4, like(sun) .2, like(fire) .1
spotted       | adj        | spotted/-            | .46 3  |                      | brown .05, dirty .03                           | patient(paint) .3, having(colour) .3, like(snake) .1
`);

export const QUALITY = rows('quality', `
big           | adj        | big                  | .56 28 | +person+place        | great .4, thick .1, high .05, old .05          | like(mountain) .1, f:neg small .05
great         | adj        | great                | .50 20 | +person+place+god    | big .25, noble .1, holy .05, first .03         | f:very big .3, like(king) .1
small         | adj        | small                | .56 22 | +person+place        | young .15, thin .1, short .1, narrow .05       | negative(big) .2, like(child) .1
long          | adj        | long                 | .72 15 | +person+place        | tall .15, far .15, slow .05, high .05          | like(rope) .1, negative(short) .05
short         | adj        | short                | .56 8  |                      | small .2, low .1, near .05                     | negative(long) .3, patient(cut) .3
tall          | adj        | tall                 | .50 6  | @tree +person        | high .3, long .2, big .15                      | stand long .2, like(tree) .1
high          | adj        | high                 | .56 12 | @up +place+god       | tall .2, great .1, deep .05, noble .1, loud .05 | like(mountain) .2, having(top) .2
low           | adj        | low                  | .52 8  | @down +place         | short .15, deep .1, bad .05, poor .05          | negative(high) .4, having(bottom) .1
deep          | adj        | deep                 | .56 7  | +place+god           | low .1, high .05, dark .05, secret .05         | lacking(bottom) .2, like(well) .15, having(bottom) .1
wide          | adj        | wide                 | .56 9  | +person+place+god    | big .1, flat .1, generous .1                   | negative(narrow) .3, having(side) .1
narrow        | adj        | narrow/narrower/narrowest | .52 5 |                  | thin .15, difficult .15, small .1              | negative(wide) .4, patient(press) .3, like(throat) .05
thick         | adj        | thick                | .54 5  |                      | fattened .15, big .1, strong .05, foolish .03  | negative(thin) .3, having(flesh) .2
thin          | adj        | thin                 | .58 5  |                      | narrow .15, weak .15, small .1, sharp .05      | lacking(flesh) .3, like(leaf) .15, like(thread) .15
heavy         | adj        | heavy                | .64 8  | @weight              | difficult .2, pregnant .1, slow .1, great .05, expensive .05, sad .05 | having(weight) .4, like(stone) .2
lightweight   | adj        | light                | .60 5  | @feather             | easy .2, swift .15, small .05, cheap .05       | lacking(weight) .4, like(feather) .3, negative(heavy) .3
full          | adj        | full                 | .70 11 |                      | sated .15, whole .15, pregnant .05, rich .05   | patient(fill) .5
empty         | adj        | empty                | .52 9  |                      | poor .1, barren .05, naked .05, false .05, free .05, hungry .05 | lacking(thing) .3, negative(full) .2
new           | adj        | new                  | .80 14 | +person+place+month  | fresh .25, young .15, first .05, different .03 | negative(old) .05
old           | adj        | old                  | .58 15 | +person+place        | ripe .05, first .03, weak .05, wise .05        | having(year) .3, having(age) .2, patient(grow) .1
young         | adj        | young                | .66 9  | +person              | new .2, small .1, fresh .1, foolish .03        | negative(old) .3, like(child) .2
hot           | adj        | hot                  | .58 11 |                      | warm .15, angry .1, sharp .05, sick .03        | having(heat) .3, having(fire) .3, patient(burn) .2
warm          | adj        | warm                 | .56 5  |                      | hot .25, gentle .05                            | having(sun) .2, f:quant:half hot .1, like(blood) .05
cold          | adj        | cold                 | .58 10 | +place+month         | fresh .1, dead .05, hard .05                   | having(winter) .2, like(ice) .2, lacking(fire) .2
wet           | adj        | wet                  | .54 6  |                      | fresh .05, soft .05, green .05                 | having(water) .5, negative(dry) .2
dry           | adj        | dry                  | .66 8  | +place+month         | thirsty .15, hard .1, barren .05, thin .05, empty .03 | lacking(water) .4, negative(wet) .2
hard          | adj        | hard                 | .54 8  |                      | difficult .3, strong .2, cruel .1, dry .05     | like(stone) .3, negative(soft) .2, like(bone) .1
soft          | adj        | soft                 | .52 6  |                      | gentle .2, weak .2, ripe .05, wet .03          | negative(hard) .3, like(wool) .2, like(butter) .15
sharp         | adj        | sharp                | .58 7  |                      | bitter .1, clever .1, swift .1, hot .03        | having(edge) .3, having(tooth) .2, like(knife) .2
round         | adj        | round                | .54 5  | @ring                | whole .05, ring .05                            | like(ring) .2, like(wheel) .2, like(egg) .1
flat          | adj        | flat                 | .54 4  |                      | wide .15, equal .15, low .05, straight .05     | like(floor) .15, patient(press) .15, like(hand) .1
straight      | adj        | straight             | .54 7  | +person              | just .25, true .2, right .2, long .05, good .05 | negative(crooked) .3, patient(pull) .2, like(arrow) .15
crooked       | adj        | crooked              | .52 4  |                      | wicked .15, bad .1, false .1, left .05, lame .05 | patient(bend) .5, negative(straight) .4, like(snake) .1
strong        | adj        | strong               | .50 15 | @fist +person+god    | hard .15, healthy .1, brave .1, big .05, loud .05 | having(power) .5, having(sinew) .2, having(bone) .15, like(bull) .1
weak          | adj        | weak                 | .46 8  |                      | soft .15, sick .15, thin .1, poor .1, cowardly .05 | lacking(power) .5, negative(strong) .3, lacking(bone) .1
sweet         | adj        | sweet                | .66 7  | +person+place        | good .15, beloved .05, fresh .05, beautiful .05 | having(honey) .4, like(honey) .4
sour          | adj        | sour                 | .56 3  |                      | bitter .2, rotten .05, sharp .1                | milk dead .1, having(gall) .05
bitter        | adj        | bitter               | .62 5  |                      | sour .15, sad .1, angry .05, sharp .05         | like(gall) .4, patient(bite) .2, having(gall) .1
fresh         | adj        | fresh                | .50 5  |                      | new .2, raw .1, cold .05, sweet .05, young .05 | having(dew) .1, like(dew) .1, negative(rotten) .1
rotten        | adj        | rotten               | .54 4  |                      | bad .2, dirty .1, soft .05, wicked .05         | having(worm) .3, having(smell) .2
good          | adj        | good/better/best     | .56 32 | +person+place+god    | beautiful .15, gentle .1, healthy .05, sweet .05, just .05 | negative(bad) .05, like(god) .02
bad           | adj        | bad/worse/worst      | .48 20 |                      | wicked .25, ugly .1, sick .1, rotten .05, poor .05, left .02 | negative(good) .4
beautiful     | adj        | beautiful            | .44 10 | +person+god          | good .2, beloved .05, bright .05, clean .05    | having(beauty) .3, having(face) .2, like(flower) .2, face good .3
ugly          | adj        | ugly                 | .42 4  |                      | bad .25, dirty .05                             | negative(beautiful) .5, face bad .4
clean         | adj        | clean                | .50 7  |                      | pure .3, innocent .1, white .05, empty .03     | patient(wash) .5, negative(dirty) .3
dirty         | adj        | dirty                | .46 6  |                      | bad .1, black .1, ugly .05                     | having(mud) .3, having(dung) .3, patient(smear) .2, negative(clean) .2
same          | adj        | same/-               | .50 10 | @equal               | equal .3, one .1                               | one face .2, like(brother) .05
different     | adj        | different            | .46 7  | @opposite            | foreign .15, bad .05                           | negative(same) .5, f:quant:other face .2
equal         | adj        | equal/-              | .46 6  | @                    | same .2, just .15, flat .1, enough .05         | one measure .3, like(brother) .1
right         | adj        | right/-              | .60 7  |                      | just .15, straight .1, good .1, true .05       | eat hand .3, strong hand .2, good side .2
left          | adj        | left/-               | .48 6  | taboo.3              | weak .15, bad .15, crooked .1                  | weak hand .3, heart side .3, shield hand .2, bad hand .1
near          | adj        | near                 | .50 12 |                      | short .05, easy .03                            | negative(far) .3, like(neighbour) .05
far           | adj        | far/farther/farthest | .58 12 | +place               | foreign .1, long .1, old .03                   | negative(near) .2, having(road) .2
swift         | adj        | swift                | .48 8  | +person+place        | strong .05, living .05, lightweight .05        | like(wind) .3, like(arrow) .2, having(foot) .1, like(horse) .1
slow          | adj        | slow                 | .48 5  | +place               | gentle .1, heavy .1, lazy .1                   | negative(swift) .4, like(ox) .2
loud          | adj        | loud                 | .46 4  | +god                 | strong .05, big .05                            | having(voice) .4, voice big .3, like(thunder) .2
quiet         | adj        | quiet/quieter/quietest | .48 5 |                     | gentle .1, slow .1, secret .05                 | lacking(voice) .4, voice small .2
rich          | adj        | rich                 | .46 8  |                      | great .1, fattened .05, strong .05             | having(property) .4, having(cattle) .3, having(silver) .3, having(house) .1
poor          | adj        | poor                 | .46 8  |                      | weak .1, bad .1, thin .05, hungry .05          | lacking(property) .4, lacking(bread) .3, lacking(silver) .2, lacking(cattle) .2
true          | adj        | true                 | .54 11 | +person              | loyal .15, straight .1, good .05               | having(truth) .3, patient(see) .1, like(oak) .05
false         | adj        | false                | .44 6  |                      | wicked .15, bad .1, empty .05                  | negative(true) .5, having(lie) .3
whole         | adj        | whole/-              | .56 7  |                      | healthy .3, full .1, pure .05                  | lacking(wound) .2, lacking(hole) .1
healthy       | adj        | healthy              | .48 9  | +person              | whole .15, strong .15, living .1, glad .05     | having(health) .4, negative(sick) .3, lacking(sickness) .3
blind         | adj        | blind/-              | .64 4  |                      | dark .05, foolish .05                          | lacking(eye) .5, eye dark .3, eye dead .3
deaf          | adj        | deaf/-               | .60 3  |                      | foolish .1                                     | lacking(ear) .5, ear dead .3
lame          | adj        | lame/-               | .56 3  |                      | weak .05, slow .05, crooked .05                | lacking(foot) .3, leg crooked .3, foot dead .2
tired         | adj        | tired                | .46 6  |                      | weak .15, lazy .1, sick .05, sad .05           | body heavy .3, having(work) .2, leg heavy .2
foreign       | adj        | foreign/-            | .44 6  |                      | different .15, wild .05, far .05, bad .03      | like(stranger) .4, having(foreign-land) .3
precious      | adj        | precious             | .46 6  | +person              | expensive .3, beloved .25, heavy .05, holy .05 | having(price) .4, like(gold) .2
secret        | adj        | secret               | .46 5  |                      | dark .1, holy .05, quiet .05                   | patient(to-hide) .6, lacking(light) .1, like(night) .1
difficult     | adj        | difficult            | .42 7  |                      | heavy .15, bad .1, expensive .05               | having(work) .3, negative(easy) .3, like(mountain) .1
easy          | adj        | easy                 | .42 5  |                      | lightweight .15, cheap .05, good .05           | negative(difficult) .3, lacking(work) .3, having(road) .1
wild          | adj        | wild                 | .46 6  |                      | mad .15, cruel .1, foreign .05                 | inhabitant(wilderness) .4, inhabitant(forest) .3, like(beast) .3, negative(tame) .3
fattened      | adj        | fat                  | .54 5  |                      | rich .15, thick .15, big .05, fertile .05      | having(fat) .5, patient(feed) .4
heat          | n abstract | heat~                | .50 5  | @sun +month          | summer .2, fever .15, sun .05, anger .05       | abstract(hot) .7, sun fire .2
`);

export const CHARACTER = rows('character', `
wise          | adj        | wise                 | .44 7  | +person+god          | clever .2, old .1, good .03                    | having(wisdom) .5, ear wide .2, having(heart) .2, patient(teach) .1
foolish       | adj        | foolish              | .42 6  |                      | mad .2, young .05, bad .05                     | lacking(mind) .4, negative(wise) .3, lacking(heart) .2, lacking(ear) .1, like(donkey) .1
mad           | adj        | mad                  | .42 4  |                      | foolish .2, angry .15, wild .1, sick .05       | having(demon) .4, lacking(mind) .3, patient(strike) .2, having(ghost) .15, having(god) .1
brave         | adj        | brave                | .44 6  | @lion +person        | strong .25, good .1, wild .05                  | having(courage) .5, having(heart) .4, having(liver) .3, like(lion) .2
cowardly      | adj        | cowardly/-           | .40 3  |                      | weak .2, bad .05                               | lacking(heart) .4, lacking(courage) .4, having(fear) .3, liver white .3, like(hare) .15
cruel         | adj        | cruel/crueller/cruellest | .42 5 |                   | wicked .2, hard .15, angry .05, wild .05       | lacking(pity) .5, heart hard .3, having(blood) .1, like(wolf) .1
gentle        | adj        | gentle/gentler/gentlest | .44 5 |                    | soft .15, quiet .15, good .1, tame .1, slow .05 | heart soft .3, hand soft .2, like(lamb) .1, like(dove) .05
just          | adj        | just                 | .44 6  | @scales +person+god  | good .15, straight .1, true .1, equal .1       | having(justice) .4, having(law) .2, like(scales) .1
greedy        | adj        | greedy               | .42 4  |                      | hungry .15, bad .05                            | having(desire) .4, belly big .2, throat wide .2, like(pig) .1, like(dog) .1
generous      | adj        | generous             | .40 4  | @open-hand           | noble .1, good .1, rich .1                     | hand wide .4, heart wide .3, having(gift) .3
proud         | adj        | proud                | .42 4  |                      | brave .1, high .05, great .05, foolish .05     | head high .4, nose high .3, heart high .3, patient(swell) .2
lazy          | adj        | lazy                 | .42 3  |                      | slow .15, weak .1, tired .1, bad .05           | lacking(work) .3, hand heavy .2, back heavy .1
loyal         | adj        | loyal                | .42 5  |                      | true .25, strong .05                           | patient(trust) .4, having(oath) .3, heart straight .3, heart one .2, like(dog) .1
clever        | adj        | clever/cleverer/cleverest | .42 5 |                  | wise .15, wicked .05, swift .05, sharp .05     | having(craft) .3, hand wise .3, head sharp .3, like(fox) .2, having(hand) .15
famous        | adj        | famous               | .40 4  | +person+place        | great .15, noble .1                            | having(name) .5, having(glory) .3, patient(hear) .3, patient(know) .2
noble         | adj        | noble/nobler/noblest | .42 6  | +person              | good .15, generous .15, great .1, rich .1, free .1 | having(father) .3, having(clan) .2, blood good .2, patient(know) .1
wicked        | adj        | wicked               | .42 6  |                      | bad .25, cruel .1, guilty .1, crooked .05      | having(evil) .5, having(sin) .3, heart black .3, heart crooked .3
courage       | n abstract | courage~             | .42 5  | @heart               | heart .1, power .1, anger .05                  | abstract(brave) .7, big heart .3, man heart .2, strong liver .15
wisdom        | n abstract | wisdom~              | .44 6  | @ear +god            | advice .1, craft .1, mind .05, magic .05       | abstract(wise) .7, abstract(know) .3, big ear .15
beauty        | n abstract | beauty               | .42 4  | @flower              | splendour .1, face .05                         | abstract(beautiful) .7, good face .3
honour        | n abstract | honour               | .44 6  |                      | glory .25, price .05, gift .05                 | abstract(to-honour) .6, big face .2, high name .2, name weight .1
evil          | n abstract | evil                 | .46 8  | taboo.1              | sin .2, disaster .15, pain .05, sickness .05, demon .05 | abstract(bad) .6, abstract(wicked) .3, bad thing .3
`);
