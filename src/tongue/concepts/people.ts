/** Kin, people of every age and standing, and those who are called by their work. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const KIN = rows('kin', `
father        | n man      | father               | .86 24 | +person+god          | uncle .15, elder .15, lord .1, god .1, ancestor .15, priest .05, grandfather .1
mother        | n woman    | mother               | .86 24 | @mother-and-child +person+god | aunt .15, womb .05, goddess .1, old-woman .05, earth .02
child         | n person   | child/children       | .64 26 | @ +person            | son .3, baby .2, boy .2, slave .1, servant .1, girl .1, young .1 | small person .4, patient(give-birth) .4, patient(beget) .2
son           | n man      | son                  | .80 24 | @child +person+god   | child .3, boy .3, young-man .1, descendant .1  | man child .4, patient(beget) .3
daughter      | n woman    | daughter             | .80 16 | +person+god          | girl .35, maiden .15                           | woman child .4, female(son) .4
baby          | n person   | baby/babies          | .42 6  |                      | child .3, boy .1, small .05                    | milk child .4, small child .3, diminutive(child) .4, patient(suckle) .3
brother       | n man      | brother              | .84 18 | +person+god          | elder-brother .2, friend .15, cousin .3, ally .1 | same womb .3, mother son .2
elder-brother | n man      | elder brother        | .60 7  |                      | brother .3, uncle .1, lord .05                 | big brother .6, old brother .4, first brother .2
younger-brother | n man    | younger brother      | .58 7  |                      | brother .3, child .05                          | small brother .6, young brother .3, diminutive(brother) .3
sister        | n woman    | sister               | .84 13 | +person+god          | cousin .15, aunt .05, wife .03                 | female(brother) .5, mother daughter .2, woman brother .1
twin          | n person   | twin                 | .52 2  |                      | pair .3, same .05                              | two child .3, two brother .3, pair child .3
husband       | n man      | husband              | .54 12 | @couple              | man .25, master .2, lord .1                    | house master .3, house man .3
wife          | n woman    | wife/wives           | .56 16 | @couple              | woman .3, lady .1, family .05                  | house woman .4, patient(marry) .3, bed woman .1
bride         | n woman    | bride                | .56 4  | @couple +person+god  | daughter-in-law .4, wife .25, maiden .1        | new woman .4, new wife .4, veil woman .2, patient(marry) .2
widow         | n woman    | widow                | .74 4  |                      | poor .05, orphan .05                           | lacking(husband) .5, alone woman .4, empty house .02
orphan        | n person   | orphan               | .56 3  |                      | poor .15, slave .1, servant .05                | lacking(father) .4, alone child .4, empty child .1
grandfather   | n man      | grandfather          | .58 7  |                      | ancestor .4, old-man .3, elder .1, uncle .1, bear .02 | big father .6, old father .4, father father .4
grandmother   | n woman    | grandmother          | .58 5  |                      | old-woman .35, midwife .1, ancestor .1         | big mother .6, old mother .4, mother mother .3
grandchild    | n person   | grandchild/grandchildren | .50 4 |                   | descendant .4, nephew .25, child .1            | child child .5, son son .2, diminutive(grandfather) .15
uncle         | n man      | uncle                | .52 5  |                      | mothers-brother .1, old-man .15, father .05    | father brother .6, small father .4, like(father) .2
mothers-brother | n man    | mother's brother     | .52 4  |                      | uncle .4, father-in-law .15, grandfather .05   | mother brother .7, diminutive(grandfather) .3
aunt          | n woman    | aunt                 | .50 4  |                      | mother-in-law .15, old-woman .1, mother .03    | mother sister .5, father sister .5, small mother .3
cousin        | n person   | cousin               | .42 3  |                      | brother .1, friend .05, nephew .1              | uncle child .5, uncle son .3, like(brother) .2
nephew        | n man      | nephew               | .54 3  |                      | grandchild .3, cousin .1, descendant .1        | brother son .5, sister son .5
father-in-law | n man      | father-in-law/fathers-in-law | .60 3 |                 | uncle .1, lord .03                             | wife father .5, husband father .4
mother-in-law | n woman    | mother-in-law/mothers-in-law | .60 3 | taboo.1         | aunt .1, old-woman .05                         | husband mother .5, wife mother .4
son-in-law    | n man      | son-in-law/sons-in-law | .58 3 |                     | guest .05, bride .03                           | daughter husband .6, girl husband .2
daughter-in-law | n woman  | daughter-in-law/daughters-in-law | .60 3 |                 | bride .3, wife .05                             | son wife .6, son woman .3
ancestor      | n person   | ancestor             | .48 8  | @old-person +god     | ghost .2, old-man .1, god .15, beginning .05   | old father .4, first father .4, grandfather father .2
descendant    | n person   | descendant           | .44 4  |                      | child .15, heir .15, generation .1             | seed child .2, follow child .2, patient(beget) .2, collective(child) .2
family        | n group    | family/families      | .48 12 |                      | clan .35, household .3, people .1, wife .1, servant .03 | house people .5, blood people .3, hearth people .2, collective(child) .15
clan          | n group    | clan                 | .46 6  |                      | tribe .35, family .3, people .15, village .1   | father house .3, father people .3, bone people .1, name people .1
generation    | n group    | generation           | .44 4  |                      | age .3, clan .15, descendant .1                | abstract(be-born) .4, abstract(beget) .3
marry         | v trans    | marry                | .48 6  | @couple              | take .05, join .1                              | wife take .5, woman to-lead .3, hand take .15, make(wife) .2
marriage      | n abstract | marriage             | .42 5  | @couple              | feast .1, alliance .15, dowry .05              | abstract(marry) .7, wife feast .2, bride feast .3
beget         | v trans    | beget/begot/begotten | .50 8  |                      | give-birth .25, create .05, sow .05            | child make .5, causative(be-born) .3, seed put .2
divorce       | v trans    | divorce              | .38 2  |                      | leave .2, release .15, banish .1               | wife leave .4, wife release .4, hem cut .1, causative(go-out) .1
dowry         | n thing    | dowry/dowries        | .44 3  |                      | gift .15, inheritance .1, property .1          | bride gift .4, daughter share .4, marriage gift .3
bride-price   | n thing    | bride price          | .46 3  |                      | dowry .2, price .15, gift .1                   | bride price .5, wife price .5
`);

export const PEOPLE = rows('people', `
person        | n person   | person/people        | .72 34 | @man +person         | man .3, people .25, body .1                    | earth child .1, two leg .05, agent(speak) .05
man           | n man      | man/men              | .76 30 | @ +person            | husband .35, person .35, hero .15, servant .1, brave .05
woman         | n woman    | woman/women          | .80 24 | @ +person            | wife .4, lady .1, mother .1, queen .05         | agent(give-birth) .15, female(man) .15
people        | n group    | people/peoples       | .56 20 | @crowd +person       | tribe .3, crowd .2, army .1, person .1, clan .1, village .05 | collective(person) .6, f:quant:all person .2
boy           | n man      | boy                  | .48 10 | @child               | son .3, servant .25, young-man .3, slave .1, child .2 | small man .4, man child .4, diminutive(man) .4
girl          | n woman    | girl                 | .48 9  |                      | daughter .3, maiden .35, slave-woman .15       | small woman .3, woman child .4, diminutive(woman) .4, female(boy) .3
young-man     | n man      | young man/young men  | .48 6  |                      | soldier .2, hero .15, servant .15, son .05     | young man .7, new man .1
maiden        | n woman    | maiden               | .50 5  |                      | girl .2, bride .2, slave-woman .1              | young woman .6, female(young-man) .3
old-man       | n man      | old man/old men      | .52 9  | @old-person          | elder .35, grandfather .25, husband .1, chief .1, ancestor .1 | old man .7, white beard .15, grey head .1
old-woman     | n woman    | old woman/old women  | .52 6  | @old-person          | grandmother .3, sorcerer .15, midwife .1, wife .05 | old woman .7, female(old-man) .3
friend        | n person   | friend               | .52 13 | @clasped-hands +person | ally .3, neighbour .1, beloved .1, guest .1, partner .1 | agent(to-love) .5, heart brother .2, bread brother .1, road brother .1
neighbour     | n person   | neighbour            | .46 8  |                      | friend .15, enemy .05, stranger .05            | near person .4, side person .3, wall friend .1, inhabitant(side) .3
stranger      | n person   | stranger             | .50 8  |                      | enemy .3, guest .3, foreign .2, slave .15, traveller .2 | far person .3, outside person .3, foreign person .4, inhabitant(foreign-land) .3
guest         | n person   | guest                | .58 6  |                      | stranger .25, merchant .15, friend .15, ghost .02 | agent(come) .3, agent(visit) .3, feast person .2, door person .1
crowd         | n group    | crowd                | .44 5  | @                    | army .15, people .2, heap .05                  | f:quant:many person .4, person heap .3, patient(assemble) .3
slave         | n person   | slave                | .44 10 | @captive !town       | servant .3, worker .1                          | patient(buy) .3, patient(seize) .3, foreign person .2, fetter person .1
slave-woman   | n woman    | slave woman/slave women | .42 5 | !town              | servant .15, wife .05                          | female(slave) .6, foreign woman .15, mountain woman .2
servant       | n person   | servant              | .46 12 | +person              | slave .25, worker .2, official .15, soldier .05 | agent(serve) .6, house person .3, house child .15
master        | n man      | master               | .46 8  |                      | lord .35, owner .4, teacher .2, husband .15    | house lord .4, house head .2, agent(own) .2
lord          | n man      | lord                 | .48 18 | @king +person+god    | god .2, king .15, master .3, owner .2, husband .1 | big man .4, high man .2, bread guard .15
lady          | n woman    | lady/ladies          | .48 10 | +person+god          | queen .25, wife .2, goddess .1, woman .15      | female(lord) .6, house woman .2, bread woman .1
hero          | n man      | hero/heroes          | .44 5  | @warrior +person     | soldier .2, brave .15, ancestor .05, god .05   | strong man .4, war man .3, brave man .4
beggar        | n person   | beggar               | .42 3  |                      | poor .3, thief .05                             | agent(request) .5, hunger person .2
`);

export const TRADES = rows('trades', `
smith         | n man      | smith                | .58 6  | @hammer !copper +person+god | carpenter .05, sorcerer .1              | agent(forge) .6, metal man .3, fire man .2
potter        | n person   | potter               | .50 4  | @potters-wheel !pottery |                                             | pot man .5, clay person .4, agent(knead) .1
carpenter     | n man      | carpenter            | .52 4  | @adze                | builder .3, smith .05                          | wood man .4, axe man .2, wood smith .2
weaver        | n woman    | weaver               | .50 5  | @loom !weaving       | spider .15                                     | agent(weave) .7, cloth woman .3
baker         | n person   | baker                | .46 3  | @bread !town         | servant .03                                    | agent(bake) .6, bread man .4, oven man .2
brewer        | n person   | brewer               | .46 3  | @beer-jar !town      |                                                | agent(brew) .6, beer woman .3, beer man .3
builder       | n man      | builder              | .48 4  | !town                | carpenter .15                                  | agent(build) .6, wall man .2, brick man .2
farmer        | n person   | farmer               | .46 6  | @plough !farming     | poor .05, foolish .03, servant .05             | agent(to-plough) .5, field man .4, plough man .3, inhabitant(field) .2
shepherd      | n person   | shepherd             | .56 8  | @ !herding +person+god | king .1, guard .15, boy .05                  | sheep guard .5, agent(to-herd) .5, sheep man .3
hunter        | n man      | hunter               | .54 5  | @archer +person      | soldier .1, archer .1                          | agent(to-hunt) .6, bow man .3, beast man .2
fisherman     | n man      | fisherman/fishermen  | .52 4  | ~sea ~river          | sailor .1                                      | agent(to-fish) .6, fish man .5, net man .2
sailor        | n man      | sailor               | .48 4  | @oar ~sea ~river     | robber .05, fisherman .05                      | boat man .5, sea man .4, agent(to-row) .3, agent(to-sail) .3
merchant      | n man      | merchant             | .50 8  | @scales !market      | stranger .15, rich .05                         | agent(sell) .4, agent(buy) .3, road man .3, silver man .2
physician     | n person   | physician            | .48 4  | @snake-staff         | sorcerer .15, wise .05                         | agent(heal) .6, herb man .3, medicine person .3, agent(know) .05
midwife       | n woman    | midwife/midwives     | .44 2  |                      | old-woman .1, grandmother .05                  | womb woman .3, navel woman .2, child woman .2, old mother .1
messenger     | n person   | messenger            | .46 8  | @runner              | prophet .1, servant .05, guide .05             | patient(send) .5, agent(run) .3, word man .2, road man .1
interpreter   | n person   | interpreter          | .46 3  | !market              | guide .1, merchant .05                         | tongue man .4, two tongue .3, language person .3
overseer      | n man      | overseer             | .42 5  | !town                | official .3, chief .15, governor .1            | agent(look) .4, work head .4, worker chief .3
worker        | n person   | worker               | .42 8  |                      | servant .15, slave .05, poor .05               | agent(to-work) .6, work person .3, hand person .2
`);
