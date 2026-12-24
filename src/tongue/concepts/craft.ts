/** Tools and workshops, metals and stones, cloth and dress. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const CRAFT = rows('craft', `
tool          | n thing    | tool                 | .44 6  |                      | weapon .15, thing .1, goods .05                | instrument(to-work) .5, work thing .4, instrument(make) .3, hand thing .2
craft         | n abstract | craft                | .44 5  | +god                 | work .15, wisdom .1, magic .1, power .05       | hand work .4, hand wisdom .3, abstract(clever) .3
work          | n abstract | work~                | .52 12 |                      | deed .2, forced-labour .15, craft .1, pain .1, field .03 | abstract(to-work) .7
to-work       | v intr     | work                 | .52 13 |                      | do .2, make .2, to-plough .15, serve .15, suffer .05 | work do .4, make(work) .4, hand use .05
workshop      | n place    | workshop             | .40 3  | !town                |                                                | place(to-work) .5, work house .5, smith house .3
hammer        | n thing    | hammer               | .54 5  | @ +god               | axe .05, stone .03                             | instrument(strike) .4, strike stone .3, instrument(forge) .3, hand stone .2
axe           | n thing    | axe                  | .60 7  | @ +god               | hoe .1, hammer .05, sword .03                  | instrument(split) .4, instrument(cut) .3, wood knife .2, tree knife .1
saw           | n thing    | saw                  | .46 3  | @ !copper            | knife .1, sickle .05                           | tooth knife .5, tooth blade .2, instrument(cut) .2
chisel        | n thing    | chisel               | .44 3  | @ !copper            | pen .1, knife .05                              | instrument(carve) .6, stone knife .2, instrument(engrave) .3
knife         | n thing    | knife/knives         | .56 9  | @                    | sword .2, blade .15                            | instrument(cut) .5, cut stone .2, hand blade .2, small sword .15
blade         | n thing    | blade                | .50 4  | @knife               | knife .2, sword .15, edge .15, leaf .05        | sharp edge .3, knife tooth .2, sharp stone .2, knife leaf .1
nail          | n thing    | nail                 | .50 4  | @ !copper            | thorn .05, fingernail .05, bolt .05            | copper thorn .3, wood thorn .2, iron thorn .15, instrument(join) .2
bellows       | n thing    | bellows*             | .42 2  | @ !copper            | lung .1, sack .05                              | instrument(blow) .4, blow sack .4, wind sack .4, fire sack .15
kiln          | n thing    | kiln                 | .48 4  | @ !pottery           | oven .3, hearth .05                            | pot oven .4, brick oven .2, pot fire .2, place(burn) .2
mould         | n thing    | mould                | .42 2  | !pottery             | image .05, box .03                             | brick mother .2, brick box .3, instrument(cast) .3, clay mother .15
rope          | n thing    | rope                 | .58 6  | @                    | fetter .15, line .1, belt .1, sinew .1, thread .1, cubit .03 | instrument(tie) .3, big thread .2, grass thread .2, hide thread .1
knot          | n thing    | knot                 | .52 3  | @                    | bundle .15, marriage .05, magic .05, difficult .03 | patient(tie) .5, rope head .2
stick         | n thing    | stick                | .54 7  | @staff               | staff .3, whip .1, wood .1, beam .05, tree .05 | hand wood .3, dry branch .3, diminutive(wood) .3, small wood .2, diminutive(branch) .2
charcoal      | n stuff    | charcoal~            | .56 3  |                      | ember .3, black .15, ink .05                   | black wood .3, burn wood .3, wood ember .2, dead fire .15
forge         | v trans    | forge                | .48 4  | @anvil !copper       | make .1, strike .1, create .05                 | metal strike .4, metal make .4, hammer strike .3, fire make .1
cast          | v trans    | cast/cast/cast       | .46 3  | !copper              | pour .2, melt .1                               | metal pour .5, copper pour .3, causative(melt) .3
carve         | v trans    | carve                | .52 5  | @chisel              | engrave .3, write .25, cut .15, dig .1         | wood cut .3, stone cut .3, image cut .3
paint         | v trans    | paint                | .44 4  | @brush               | write .25, to-dye .15, smear .15, colour .03   | apply(colour) .5, colour smear .4, colour put .4, make(red) .15
`);

export const STONES = rows('stone', `
metal         | n stuff    | metal                | .44 5  | @ingot !copper       | copper .3, ore .15, iron .1, weapon .05        | shine stone .3, melt stone .3, bright stone .2, earth bone .05
ore           | n stuff    | ore                  | .44 2  | !copper              | metal .15, stone .1                            | metal stone .5, metal earth .3
mine          | n place    | mine                 | .40 4  | !copper +place       | pit .2, cave .1, underworld .02                | place(dig) .4, metal pit .4, ore pit .4, stone pit .3, mountain pit .2
copper        | n stuff    | copper~              | .56 11 | @ingot !copper +place | bronze .35, metal .3, cauldron .05, coin .05, red .05 | red metal .5, red stone .3, soft metal .1
tin           | n stuff    | tin~                 | .52 5  | @ingot !bronze +place | lead .15, white .02                           | white metal .4, white lead .3, white copper .2, foreign lead .15, bronze stone .15
bronze        | n stuff    | bronze~              | .52 8  | @ingot !bronze       | copper .25, metal .15, weapon .1               | tin copper .4, hard copper .4, strong copper .3, yellow copper .2
gold          | n stuff    | gold~                | .62 9  | +person+place+god    | yellow .1, coin .05, precious .03              | yellow metal .4, sun metal .3, yellow silver .2, sun stone .1, god flesh .05
silver        | n stuff    | silver~              | .58 14 | +person+place        | coin .3, price .15, white .05, wage .05        | white gold .4, white metal .4, moon metal .3, bright metal .2
lead          | n stuff    | lead~                | .52 3  | !copper              | tin .2, weight .05, heavy .05                  | heavy metal .4, black tin .3, soft metal .3, black metal .3, grey metal .2
iron          | n stuff    | iron~                | .56 7  | !iron +person+place  | metal .1, sword .1, hard .05, weapon .05       | sky metal .5, black metal .4, star metal .3, black copper .3, hard metal .3
salt          | n stuff    | salt~                | .78 10 | +place               | sea .05, ration .03, wage .02                  | sea sand .15, sea stone .15, white sand .1, bitter sand .1
flat-stone    | n thing    | flat stone           | .46 4  |                      | hearth .1, grave .05, threshold .1             | flat stone .7, wide stone .4, thin stone .2
obsidian      | n stuff    | obsidian~            | .44 3  |                      | glass .2, knife .1, mirror .05                 | volcano stone .3, black flint .4, black stone .3, knife stone .2, night stone .1
flint         | n stuff    | flint~               | .56 5  |                      | knife .15, stone .1, blade .1, fire .05        | fire stone .4, knife stone .4, arrow stone .1
gem           | n thing    | gem                  | .44 5  | @bead +person        | bead .15, seal .05, stone .05, eye .02         | precious stone .5, bright stone .3, colour stone .2
lapis         | n stuff    | lapis lazuli~        | .48 3  | +person              | blue .35, gem .15                              | blue stone .5, sky stone .4, night stone .15, blue gem .3
turquoise     | n stuff    | turquoise~           | .46 3  |                      | blue .25, gem .1, green .1                     | sky gem .2, green gem .2, sea stone .2, blue green .1
carnelian     | n stuff    | carnelian~           | .46 3  |                      | red .15, gem .15, bead .1, seal .05            | blood stone .4, red gem .3, red stone .3, bead stone .2, flesh stone .1
jade          | n stuff    | jade~                | .50 3  |                      | gem .2, green .1, axe .05                      | green stone .4, axe stone .2, king stone .1
marble        | n stuff    | marble~              | .44 3  | +place               | image .05, stone .05, white .03                | white stone .4, image stone .3, temple stone .2, snow stone .1
alabaster     | n stuff    | alabaster~           | .42 2  |                      | jar .05, perfume .03                           | milk stone .3, jar stone .3, soft marble .2, moon stone .15
bitumen       | n stuff    | bitumen~             | .50 3  |                      | resin .15, black .1                            | earth resin .4, black oil .3, stone oil .3, black mud .2
cinnabar      | n stuff    | cinnabar~            | .42 2  |                      | red .25, ink .05, blood .02                    | blood earth .3, red dust .2, red earth .2, dragon blood .15
ochre         | n stuff    | ochre~               | .52 3  |                      | red .2, yellow .15, brown .05, earth .05       | red earth .5, yellow earth .4, paint earth .2
malachite     | n stuff    | malachite~           | .42 2  |                      | green .3, copper .1                            | copper stone .3, green stone .3, green earth .3, copper flower .2
orpiment      | n stuff    | orpiment~            | .40 1  |                      | yellow .25, gold .05, poison .05               | gold colour .4, yellow stone .3, gold earth .3
amber         | n stuff    | amber~               | .50 3  |                      | resin .15, gem .1, yellow .05                  | sea resin .4, burn stone .3, stone resin .3, sun stone .3, honey stone .2, sea gem .2
sulphur       | n stuff    | sulphur~             | .44 2  |                      | yellow .15                                     | yellow stone .3, burn stone .3, smell stone .2, fire earth .2
pearl         | n thing    | pearl                | .44 2  | @bead ~sea +person   | bead .1, gem .1                                | shell stone .4, sea gem .3, sea tear .1, moon bead .1
ivory         | n stuff    | ivory~               | .44 3  |                      | tooth .1, white .03                            | elephant tooth .6, elephant bone .3, white bone .3, beast tooth .2
glass         | n stuff    | glass~               | .42 4  | !glass               | bead .1, ice .03, cup .03                      | cast stone .4, melt stone .3, kiln gem .3, ice stone .15, water stone .1
`);

export const CLOTH = rows('cloth', `
cloth         | n stuff    | cloth                | .54 12 | @ !weaving           | garment .35, linen .15, blanket .1, sail .05, wool .05 | patient(weave) .6, wool garment .1, thread skin .1
garment       | n thing    | garment              | .52 10 | @robe                | cloth .2, cloak .2, armour .05, skin .05       | patient(wear) .6, body cloth .3, body skin .05
cloak         | n thing    | cloak                | .44 4  | @robe                | garment .2, blanket .15                        | shoulder cloth .4, big garment .3, outside garment .3, rain garment .2
belt          | n thing    | belt                 | .54 4  | @                    | rope .1, ring .1, thigh .02                    | belly rope .4, instrument(tie) .3, hide rope .2, belly ring .1
hat           | n thing    | hat                  | .44 3  | @                    | helmet .25, crown .15, veil .1                 | head cloth .5, head hide .2, instrument(cover) .1, head basket .1
veil          | n thing    | veil                 | .42 2  |                      | cloth .1, net .05, bride .05, shadow .03       | face cloth .5, bride cloth .2, instrument(to-hide) .3
sandal        | n thing    | sandal               | .54 5  | @                    | foot .05, heel .03                             | foot leather .4, foot hide .4, foot garment .3, road hide .1
hem           | n thing    | hem                  | .48 3  |                      | edge .3, end .1, boundary .1, lip .03          | garment edge .5, cloth lip .3, cloth end .2, garment mouth .1
blanket       | n thing    | blanket              | .44 3  |                      | cloak .15, bed .15, cloth .1                   | bed cloth .4, sleep cloth .3, night garment .2, sleep hide .2
linen         | n stuff    | linen~               | .58 5  | @cloth !weaving      | flax .2, cloth .2, sail .05, white .03         | flax cloth .5, white cloth .3, thin cloth .2, priest cloth .1
thread        | n thing    | thread               | .58 6  | @spindle             | line .1, rope .1, sinew .05, fate .05, hair .05 | patient(spin) .6, thin rope .2, wool rope .2, spindle hair .1
needle        | n thing    | needle               | .56 4  | @                    | thorn .1, nail .1, point .1, hook .05          | instrument(sew) .6, cloth thorn .3, bone thorn .2, thread bone .2
spindle       | n thing    | spindle              | .58 4  | @                    | fate .02, stick .03                            | instrument(spin) .6, thread stick .3, wool stick .3, thread wood .2
loom          | n thing    | loom                 | .50 4  | @ !weaving           | bed .03, cloth .03                             | instrument(weave) .4, place(weave) .4, cloth wood .3
spin          | v trans    | spin/spun/spun       | .60 5  | @spindle +god        | turn .15, weave .1                             | thread make .4, thread pull .3, wool turn .3, make(thread) .3
weave         | v trans    | weave/wove/woven     | .64 6  | @loom +god           | tie .1, sew .1, build .05, create .05          | cloth make .5, make(cloth) .4, thread tie .3, thread join .2
sew           | v trans    | sew/sewed/sewn       | .68 4  | @needle              | join .1, repair .1, tie .1                     | cloth join .4, needle join .3, needle pierce .1
dye           | n stuff    | dye                  | .44 4  | !dye                 | colour .3, purple .1, red .1, ink .05, herb .05 | instrument(to-dye) .5, colour water .4, cloth colour .3, cloth blood .1
to-dye        | v trans    | dye                  | .46 3  | !dye                 | paint .15, red .05                             | apply(dye) .3, colour give .3, apply(colour) .3, make(red) .3
wash          | v trans    | wash                 | .68 8  | @water               | purify .2, swim .1, rub .03                    | make(clean) .4, water rub .3, water strike .1
leather       | n stuff    | leather~             | .50 5  | @hide                | hide .15, skin .1, belt .05, scroll .05        | soft hide .3, dry hide .3, cow hide .2, dead skin .1
wear          | v trans    | wear/wore/worn       | .52 8  | @robe                | carry .1, tie .05, cover .05                   | garment put .3, apply(garment) .3, cloth carry .2
naked         | adj        | naked/-              | .64 4  |                      | poor .2, empty .1, alone .05, true .03         | lacking(garment) .5, lacking(cloth) .3, having(skin) .1
bracelet      | n thing    | bracelet             | .48 3  | @ring                | ring .2, fetter .05                            | arm ring .6, hand ring .4, arm gold .2
necklace      | n thing    | necklace             | .48 3  | @                    | bead .1, neck .05                              | neck bead .4, neck ring .3, bead rope .3, neck gold .2
bead          | n thing    | bead                 | .48 4  | @                    | gem .1, pearl .05, drop .05, eye .03           | neck stone .4, thread stone .3, hole stone .3, diminutive(gem) .2
comb          | n thing    | comb                 | .58 3  | @                    | tooth .03, claw .02                            | hair tooth .4, hair claw .1, hair hand .1, hair bone .1
mirror        | n thing    | mirror               | .42 2  | @ !copper            | image .05, face .03                            | face copper .4, instrument(look) .3, face water .2, face bronze .2
perfume       | n stuff    | perfume              | .42 4  |                      | oil .2, incense .15, smell .15                 | smell oil .5, sweet oil .4, flower oil .3, sweet smell .3
`);
