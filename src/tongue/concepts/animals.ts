/** Beasts wild and tame, their parts, the herd and the hunt. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const BEASTS = rows('beasts', `
beast         | n animal   | beast                | .52 9  | @deer                | cattle .15, deer .25, wild .05, prey .1        | wild cattle .1, forest cattle .1, four leg .2, wild living .1, agent(breathe) .1
lion          | n animal   | lion                 | .62 8  | @ ~warm ~steppe ~desert +person+god | king .1, hero .05, dog .02      | big cat .1, beast king .2, king beast .1, desert dog .1
wolf          | n animal   | wolf/wolves          | .72 10 | @ ~forest ~steppe ~mountain ~cold ~snow +person+place+month taboo.3 | dog .2, robber .1, jackal .1 | forest dog .4, wild dog .3, grey dog .1, sheep thief .1
bear          | n animal   | bear                 | .56 7  | @ ~forest ~mountain ~cold ~snow +person+place taboo.6 | beast .1, strong .05 | honey beast .3, brown beast .3, forest old-man .2
fox           | n animal   | fox                  | .52 5  | @ +person            | jackal .2, clever .1, thief .03                | tail beast .3, red dog .1
jackal        | n animal   | jackal               | .50 3  | @wolf ~desert ~steppe ~warm +god | fox .2, dog .05                    | desert dog .3, small wolf .3, grave dog .1
deer          | n animal   | deer/deer            | .64 9  | @ ~forest ~mountain ~steppe +person+place+god | beast .2, prey .1, cattle .05 | horn beast .4, forest cow .1, having(horn) .3
wild-bull     | n animal   | wild bull            | .52 4  | @ox ~forest ~steppe ~marsh +person+god | bull .2, ox .05              | wild bull .6, forest bull .3, mountain bull .2
boar          | n animal   | boar                 | .54 4  | @pig ~forest ~marsh +person | pig .3                                  | wild pig .5, forest pig .4, tooth pig .1
hare          | n animal   | hare                 | .56 4  | @                    |                                                | grey beast .1, ear beast .2, field cat .05, agent(leap) .1
elephant      | n animal   | elephant             | .44 2  | @ ~warm              | ivory .3                                       | hand beast .2, nose beast .2, ivory beast .1, big beast .1
crocodile     | n animal   | crocodile            | .48 3  | @lizard ~warm taboo.1 +god | dragon .2                                | water beast .15, river dragon .2, tree snake .02, river lion .1
monkey        | n animal   | monkey               | .44 2  | @ ~warm              | foolish .05, ghost .02                         | small person .1, tree person .15, forest person .15
cat           | n animal   | cat                  | .44 5  | @                    | lion .02, hare .02                             | mouse hunter .2, house beast .1, small lion .05
mouse         | n animal   | mouse/mice           | .72 6  | @                    | thief .05, small .03                           | grain thief .15, agent(steal) .15, grey thief .1
bird          | n animal   | bird                 | .64 12 | @flying-bird +person+place+month | hen .2, eagle .1, omen .1          | agent(to-fly) .4, wing beast .2, having(feather) .2, sky beast .1
eagle         | n animal   | eagle                | .64 6  | @ +person+god        | vulture .25, bird .1, standard .05             | big bird .2, bird king .2, white bird .05, sky lion .05
vulture       | n animal   | vulture              | .52 3  | @eagle ~warm ~desert ~mountain ~steppe | eagle .3                     | bone bird .2, corpse bird .3, naked bird .05
owl           | n animal   | owl                  | .52 3  | @ taboo.15 +god      | sorcerer .1, omen .05, ghost .05               | night bird .4, big eye .05, death bird .15
crow          | n animal   | crow                 | .62 6  | @bird +person        | black .1                                       | black bird .4
dove          | n animal   | dove                 | .54 6  | @bird +person+god    | peace .02                                      | grey bird .15, house bird .2
swallow-bird  | n animal   | swallow              | .52 3  | @bird +person        |                                                | springtime bird .2, wall bird .1, mud bird .15
goose         | n animal   | goose/geese          | .66 5  | @duck +god           | bird .1, foolish .02                           | water bird .4, white bird .2, reed bird .1
snake         | n animal   | snake                | .56 9  | @ taboo.45 +god+place | worm .15, dragon .25, poison .05, evil .05    | earth rope .1, earth beast .1, long worm .2, agent(bite) .15
scorpion      | n animal   | scorpion             | .54 3  | @ ~warm ~desert ~steppe taboo.15 +god | evil .05                      | poison spider .2, fire tail .1, agent(pierce) .1
frog          | n animal   | frog                 | .48 3  | @                    |                                                | marsh singer .15, rain singer .1
fish          | n animal   | fish/fish            | .82 13 | @ +person+place+month | food .02                                      | water beast .1, river meat .05
shell         | n thing    | shell                | .54 3  | @                    | cup .1, trumpet .1, bowl .05, coin .05, skin .05, sherd .1 | sea stone .2, fish house .1
whale         | n animal   | whale                | .54 2  | @fish ~sea +god      | dragon .2, fish .05                            | big fish .4, sea beast .3, sea dragon .1
worm          | n animal   | worm                 | .72 5  | @                    | snake .2, dragon .05, locust .02               | earth snake .3, small snake .2
louse         | n animal   | louse/lice           | .82 4  | @ant                 |                                                | head beast .1
fly           | n animal   | fly                  | .72 6  | @                    | bee .1                                         | agent(to-fly) .2, meat bird .05, dung bee .1
bee           | n animal   | bee                  | .68 5  | @ +person            | honey .1, fly .1                               | honey fly .5
ant           | n animal   | ant                  | .62 4  | @                    |                                                | earth worm .05, mound beast .1, red louse .05
spider        | n animal   | spider               | .52 3  | @                    |                                                | agent(weave) .3, agent(spin) .3, thread beast .15
butterfly     | n animal   | butterfly/butterflies | .42 2 | @                    | soul .15, ghost .05                            | dead soul .05, flower bird .2, soul bird .1
locust        | n animal   | locust               | .50 4  | @ ~warm ~steppe ~desert | famine .05, crowd .05                       | red fly .05, agent(leap) .2
# parts
horn          | n body     | horn                 | .82 9  | @ +place+god         | head .1, trumpet .3, point .1, peak .1, crown .05, power .05, cup .05 | head bone .3, bull tooth .05
tail          | n body     | tail                 | .64 5  | @fox                 | end .2, buttocks .1, back .05                  | back hair .1, end bone .1
wing          | n body     | wing                 | .62 7  | @ +person            | feather .3, arm .15, side .1, shoulder .1, protect .02 | bird arm .4, bird hand .2, feather arm .2
feather       | n body     | feather              | .66 5  | @                    | wing .25, hair .1, leaf .05, pen .15           | bird hair .5, bird leaf .15, wing hair .3
claw          | n body     | claw                 | .66 4  | @paw                 | fingernail .4, hoof .15, hook .1, hand .02     | bird finger .2, beast fingernail .3, foot horn .2
hoof          | n body     | hoof/hooves          | .58 3  | @paw                 | foot .1, claw .2, fingernail .1                | foot horn .3, horse fingernail .2, horse foot .15
hide          | n body     | hide                 | .58 7  | @                    | skin .35, leather .35, shield .05, garment .1, blanket .05 | cow skin .4, beast skin .5
fur           | n stuff    | fur                  | .50 4  | @hide ~cold ~snow ~forest ~mountain | wool .1, hair .2, hide .2, cloak .1 | soft hide .2, beast hair .4, winter hide .15
egg           | n body     | egg                  | .80 6  | @                    | testicle .1, seed .05, white .02               | bird seed .15, hen child .1, bird stone .1
nest          | n place    | nest                 | .72 3  | @                    | bed .1, house .05, village .03                 | bird house .4, bird bed .2, egg house .1
`);

export const HERDING = rows('herding', `
cattle        | n group    | cattle*              | .62 14 | @ox !herding         | property .35, herd .2, goods .15, silver .05, beast .1 | big beast .1, house beast .2, collective(cow) .4
cow           | n animal   | cow                  | .82 12 | @ !herding +god+person | cattle .3, bull .02                          | milk beast .2, female(bull) .3, woman ox .1
bull          | n animal   | bull                 | .70 9  | @ox !herding +person+god | ox .25, hero .05                           | man cow .3, cattle husband .2
ox            | n animal   | ox/oxen              | .70 11 | @ !herding           | bull .15, cattle .2, cow .05                   | plough bull .3, plough beast .2, yoke cattle .2, yoke beast .15
calf          | n animal   | calf/calves          | .60 5  | @ !herding           | child .05, cow .1                              | cow child .5, diminutive(cow) .4
sheep         | n animal   | sheep/sheep          | .78 15 | @ !herding           | cattle .15, ewe .2, property .05               | wool beast .3, white cattle .05, small cattle .2
ram           | n animal   | ram                  | .62 6  | @ !herding +person+god | battering-ram .15, sheep .1                  | man sheep .4, horn sheep .2, sheep husband .1
ewe           | n animal   | ewe                  | .72 5  | @sheep !herding      | sheep .35                                      | mother sheep .3, female(ram) .4, woman sheep .3
lamb          | n animal   | lamb                 | .60 7  | @sheep !herding +person+month | sheep .1, child .02                   | sheep child .5, diminutive(sheep) .4, new sheep .1
goat          | n animal   | goat                 | .68 9  | @ !herding +person+god | kid .1, sheep .05                            | hair sheep .1, beard sheep .1, black sheep .1, mountain sheep .1
kid           | n animal   | kid                  | .56 4  | @goat !herding       | goat .2, child .05, lamb .1                    | goat child .5, diminutive(goat) .4
pig           | n animal   | pig                  | .72 8  | @ !farming           | dirty .05, boar .1                             | mud beast .1, dirty beast .05, house boar .1
horse         | n animal   | horse                | .72 13 | @ !horse +person+god+month | donkey .05                               | swift beast .15, mountain donkey .3, foreign donkey .2, agent(run) .1
donkey        | n animal   | donkey               | .58 9  | @ass !herding        | foolish .05, load .05                          | load beast .4, ear beast .1, grey beast .1
mule          | n animal   | mule                 | .46 3  | @ass !horse          | donkey .1                                      | horse donkey .4, donkey horse .3, f:quant:half horse .1
camel         | n animal   | camel                | .56 5  | @ !camel             | cattle .05, ship .02                           | desert horse .3, desert donkey .2, sea donkey .05, mound horse .1
dog           | n animal   | dog                  | .84 14 | @ +god               | slave .02, wolf .03, guard .02                 | house wolf .2, agent(follow) .05, sheep guard .02
hen           | n animal   | hen                  | .52 5  | @cock !farming       | bird .15                                       | house bird .4, egg bird .3, dawn bird .1, dawn singer .1
herd          | n group    | herd                 | .54 9  | @sheep !herding      | cattle .2, crowd .1, tribe .05, property .1    | patient(to-herd) .4, collective(cow) .2, collective(sheep) .3, patient(to-lead) .1
pasture       | n place    | pasture [at:on]      | .54 7  | @grass !herding +place | field .15, steppe .15, dwell .03, grass .15  | grass land .3, grass place .4, place(to-herd) .4, place(feed) .3
fold          | n place    | fold                 | .50 4  | @ !herding +place    | village .1, camp .1, house .05, halo .1        | sheep house .5, herd wall .2, sheep wall .2, place(lie-down) .2
fodder        | n stuff    | fodder~              | .46 4  | @grass !herding      | straw .2, food .05, grass .15                  | cattle food .4, dry grass .4, instrument(feed) .2
to-herd       | v trans    | herd                 | .52 6  | @shepherd !herding   | feed .15, to-lead .15, to-rule .1              | cattle guard .1, sheep to-lead .2, causative(eat) .05
to-milk       | v trans    | milk                 | .72 4  | @cow !herding        | press .1, pull .05, suckle .1                  | milk pull .3, breast press .2, make(milk) .3
shear         | v trans    | shear/sheared/shorn  | .54 3  | @shears !herding     | cut .25, plunder .05                           | wool cut .5, sheep cut .2, hair cut .3
wool          | n stuff    | wool~                | .74 12 | @bundle-of-wool !herding +month | hair .15, thread .1, cloth .1, fur .1 | sheep hair .5, patient(shear) .3
whip          | n thing    | whip                 | .42 3  | @ !herding           | fetter .05, stick .1                           | hide rope .3, ox rope .2, instrument(strike) .3, strike rope .2
tame          | adj        | tame                 | .46 2  | !herding             | gentle .2, obey .05                            | inhabitant(house) .3, having(yoke) .15
`);

export const HUNTING = rows('hunting', `
hunt          | n abstract | hunt                 | .50 6  | @archer              | prey .1, war .05                               | abstract(to-hunt) .7, abstract(pursue) .3
to-hunt       | v trans    | hunt                 | .54 7  | @archer              | seek .15, pursue .25, seize .1, to-fish .05    | beast pursue .4, make(prey) .2, forest go .1
prey          | n thing    | prey~                | .46 4  | @deer                | booty .25, meat .15, deer .1                   | patient(to-hunt) .6, patient(seize) .2, patient(kill) .2
trap          | n thing    | trap                 | .50 4  | @                    | net .1, deceive .05, pit .1, danger .05        | instrument(catch) .5, foot rope .2
net           | n thing    | net                  | .62 6  | @                    | trap .15, veil .05, sack .1                    | knot rope .1, thread trap .2, fish cloth .1, instrument(to-fish) .2
hook          | n thing    | hook                 | .54 3  | @                    | claw .1, thorn .1, sickle .05, nail .1         | patient(bend) .4, crooked needle .2, fish thorn .3, instrument(hang) .1
to-fish       | v intr     | fish                 | .52 5  | @fish ~sea ~river ~marsh | catch .05                                  | make(fish) .3, fish seize .3, fish catch .4
`);
