/** Hunger, food and drink, and the work of the kitchen. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const FOOD = rows('food', `
food          | n stuff    | food~                | .56 17 | @eat                 | meal .25, bread .2, grain .15, meat .15, provisions .1, life .03 | patient(eat) .6, eat thing .4, mouth thing .1
bread         | n stuff    | bread~               | .62 16 | @ !farming           | food .3, meal .15, grain .1, cake .1, wage .05 | patient(bake) .4, grain cake .3, oven food .15, flour food .2
dough         | n stuff    | dough~               | .56 3  | !farming             | clay .1, porridge .05, bread .05               | patient(knead) .5, wet flour .4, bread clay .1
flour         | n stuff    | flour~               | .58 8  | @quern !farming      | dust .15, grain .1, white .05                  | patient(grind) .6, quern dust .15, bread dust .1
porridge      | n stuff    | porridge~            | .54 4  | @bowl                | broth .15, food .15, beer .03                  | grain broth .4, flour broth .3, soft food .15
broth         | n stuff    | broth~               | .52 4  | @cauldron            | porridge .1, water .03                         | meat water .6, patient(boil) .3, bone water .2
meat          | n stuff    | meat~                | .68 10 | @                    | flesh .4, food .2, prey .05                    | beast flesh .3, cow flesh .1, patient(slaughter) .2
fat           | n stuff    | fat~                 | .66 8  | @meat                | oil .35, butter .25, fertile .05, rich .05     | white flesh .3, meat oil .3, white meat .2
milk          | n stuff    | milk~                | .80 10 | @breast +person+month | breast .15, white .05, cheese .03             | patient(to-milk) .4, breast water .3, white water .2, patient(suckle) .2
butter        | n stuff    | butter~              | .52 5  | !herding             | fat .25, oil .25                               | milk fat .5, milk oil .3, cow fat .2, cow cheese .15
cheese        | n stuff    | cheese               | .54 5  | @ !herding           |                                                | hard milk .4, patient(press) .2, sour milk .2, milk stone .15
honey         | n stuff    | honey~               | .80 6  | @honeycomb +person   | sweet .3, bee .15, date .05, beloved .05       | bee water .2, bee food .15, flower water .1
oil           | n stuff    | oil~                 | .58 12 | @jar                 | fat .3, perfume .15, butter .1, lamp .03       | olive fat .3, patient(press) .3, sesame fat .2, lamp fat .1
beer          | n stuff    | beer~                | .56 10 | @beer-jar !farming   | wine .1                                        | patient(brew) .5, grain water .3, barley water .3, bread water .1
wine          | n stuff    | wine~                | .66 9  | @wine-jar !wine +month | drunk .05, beer .05, vine .05                | grape beer .4, grape water .3, red beer .2, vine water .2
cake          | n thing    | cake                 | .44 4  | @bread !farming      | bread .2, offering .05                         | honey bread .5, sweet bread .5, round bread .15
meal          | n abstract | meal                 | .46 6  | @eat                 | food .2, feast .2, evening .03                 | abstract(eat) .5, eat time .3, bread time .1
provisions    | n stuff    | provisions*          | .42 4  | @sack                | ration .25, food .2, load .1                   | road food .6, road bread .4, army food .1
hunger        | n abstract | hunger~              | .60 8  | +month               | famine .35, desire .15                         | eat desire .4, food desire .3, abstract(hungry) .5, belly fire .1
hungry        | adj        | hungry               | .50 6  |                      | poor .1, thin .1, greedy .1                    | having(hunger) .6, lacking(food) .2, belly empty .3
thirst        | n abstract | thirst~              | .62 4  |                      | desire .15                                     | drink desire .4, water desire .3, dry throat .2, abstract(thirsty) .5
thirsty       | adj        | thirsty              | .52 3  |                      | dry .2, greedy .05                             | having(thirst) .6, lacking(water) .3, throat dry .2
sated         | adj        | sated                | .42 3  |                      | full .3, tired .05, glad .05                   | belly full .4, having(food) .2, patient(fill) .2
drunk         | adj        | drunk                | .46 4  | @beer-jar            | mad .05, glad .05                              | patient(drink) .3, having(beer) .3, beer full .3, beer mad .1
starve        | v intr     | starve               | .46 5  |                      | die .15, wither .05, lack .05                  | hunger die .6, hunger suffer .3, become(hungry) .3
eat           | v trans    | eat/ate/eaten        | .80 22 | @                    | destroy .15, bite .1, swallow .1, drink .05, burn-down .05, use .05 | food take .1, mouth put .1
drink         | v trans    | drink/drank/drunk    | .82 16 | @                    | swallow .15, eat .1, suck .1                   | water swallow .3, water eat .15
swallow       | v trans    | swallow              | .58 3  |                      | drink .15, destroy .05, eat .05                | throat send .1, throat pull .1, causative(go-down) .15
feed          | v trans    | feed/fed/fed         | .52 7  | @eat                 | to-herd .2, protect .05, to-help .03           | causative(eat) .6, food give .4, mouth fill .1
cook          | v trans    | cook                 | .58 8  | @cauldron            | boil .2, bake .15, roast .1, burn .05          | food make .3, fire put .15, food burn .05
boil          | v trans    | boil                 | .56 5  | @cauldron            | cook .3, angry .1, swell .05                   | water cook .5, water burn .15, pot cook .15
bake          | v trans    | bake                 | .58 5  | @bread               | cook .15, roast .1, dry .03                    | bread cook .4, bread make .3, oven cook .3, make(bread) .2
roast         | v trans    | roast                | .50 4  | @meat                | burn .1, bake .15, cook .1                     | fire cook .5, meat burn .2, dry cook .15
grind         | v trans    | grind/ground/ground  | .64 6  | @quern               | crush .3, rub .15                              | grain crush .5, make(flour) .4, stone rub .3
knead         | v trans    | knead                | .54 3  |                      | press .15, mix .15, build .03, trample .05     | dough press .4, make(dough) .4, flour mix .3, hand press .2
strain        | v trans    | strain               | .44 2  |                      | purify .1, press .1                            | sieve pour .4, cloth pour .3, make(clean) .1
brew          | v trans    | brew                 | .50 4  | @beer-jar !farming   | mix .1, boil .15, cook .05                     | beer cook .4, beer make .5, make(beer) .4
slaughter     | v trans    | slaughter            | .48 6  | @knife               | kill .35, to-sacrifice .2, cut .1              | throat cut .5, knife kill .3, beast kill .2
raw           | adj        | raw/-                | .56 3  |                      | fresh .2, green .1, cruel .05                  | having(blood) .2, negative(ripe) .2, blood fresh .1
`);
