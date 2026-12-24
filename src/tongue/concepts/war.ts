/** War, weapons, sieges and their aftermath. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const WAR = rows('war', `
war           | n abstract | war                  | .48 11 | @fight +god          | battle .3, quarrel .1, enemy .05, evil .03     | abstract(fight) .5, big quarrel .3, spear work .2, spear time .1
battle        | n abstract | battle               | .46 8  | @fight               | war .25, quarrel .05                           | abstract(fight) .6, abstract(strike) .3, abstract(meet) .3, war day .2, spear storm .1
fight         | v intr     | fight/fought/fought  | .52 8  | @                    | to-quarrel .2, strike .15, kill .05            | reciprocal(strike) .6, war make .4, make(war) .4
army          | n group    | army                 | .48 11 | @crowd !army               | troop .2, people .15, camp .1, crowd .1        | war people .5, collective(soldier) .5, spear people .4, collective(spear) .2
soldier       | n man      | soldier              | .44 10 | @warrior !army             | guard .1, hero .1, servant .1, young-man .03   | war man .5, spear man .4, agent(fight) .4, shield man .2, wage man .15, king man .15
commander     | n man      | commander            | .42 6  | @standard !army      | chief .2, governor .1, lord .1, king .05       | army head .5, war chief .4, soldier chief .3, agent(to-lead) .2
troop         | n group    | troop                | .42 5  | !army                | army .2, crowd .1, herd .05                    | hundred man .3, spear bundle .2, soldier herd .2, soldier share .2, soldier hand .15
guard         | n man      | guard                | .48 7  | @spear +person+god   | soldier .1, servant .05, shepherd .05, official .05 | agent(to-guard) .6, door man .3, gate man .2, night man .15
to-guard      | v trans    | guard                | .52 8  | @eye                 | keep .3, protect .3, look .15, to-herd .1, wait .1 | eye hold .2, stand look .2, night look .1
enemy         | n person   | enemy                | .50 12 | @captive             | stranger .25, evil .15, demon .05              | agent(hate) .5, war person .3, bad friend .3, bad person .2, bad neighbour .1
ally          | n person   | ally                 | .42 5  | @clasped-hands       | friend .25, brother .1, partner .1             | oath brother .5, war friend .4, oath friend .3, spear brother .2
peace         | n abstract | peace~               | .52 11 | +person+place+god    | health .2, agreement .15, hail .1, quiet .1, whole .05 | abstract(quiet) .3, abstract(whole) .3, abstract(agree) .3, war end .3
victory       | n abstract | victory              | .44 6  | @raised-arms +person | glory .15, power .1, booty .05                 | abstract(conquer) .5, abstract(defeat) .3, war glory .2, war gift .1
conquer       | v trans    | conquer              | .44 9  |                      | defeat .25, take .15, can .1, hold .1          | land take .4, town seize .3, spear take .3
defeat        | v trans    | defeat               | .42 9  | @strike              | strike .2, conquer .2, destroy .15, kill .05   | causative(fall) .4, war strike .3, head break .15, make(weak) .1
siege         | n abstract | siege                | .40 4  | !town                | war .05                                        | abstract(besiege) .7, wall war .3, town ring .2
besiege       | v trans    | besiege              | .40 5  | !town                | surround .3, close .15, press .1               | town sit .4, town surround .4, wall sit .3, town close .3
plunder       | v trans    | plunder              | .44 7  |                      | steal .25, destroy .1, seize .1                | booty take .5, make(booty) .3, house steal .3, make(empty) .2, make(naked) .15
booty         | n stuff    | booty~               | .44 6  | @sack                | prey .2, property .1, captive .1, goods .05    | patient(plunder) .5, war goods .4, spear goods .3, patient(seize) .3
raid          | n abstract | raid                 | .42 5  |                      | war .1, hunt .05                               | abstract(plunder) .4, war journey .2, night war .2, cattle war .2, cattle hunt .15
captive       | n person   | captive              | .42 7  | @                    | slave .45, enemy .1, hostage .1, stranger .03  | patient(seize) .5, patient(tie) .3, patient(catch) .3, rope man .2, spear slave .15
hostage       | n person   | hostage              | .40 3  | @prisoner !state            | pledge .3, guest .15, captive .1               | pledge person .5, pledge child .3, oath guest .2
fort          | n place    | fort                 | .46 9  | @tower +place        | town .35, tower .15, wall .1, palace .05       | strong house .4, strong place .3, guard house .3, wall house .2, war house .2
camp          | n place    | camp                 | .44 6  | @tent +place         | fort .15, army .1, tent .1, village .1         | collective(tent) .5, tent place .4, army place .3, army bed .1
weapon        | n thing    | weapon               | .48 8  | @mace                | tool .15, sword .1, power .05                  | instrument(fight) .5, war tool .4, instrument(kill) .3, war bronze .1
sword         | n thing    | sword                | .50 8  | @ !copper +person+god | knife .2, blade .1, weapon .1, war .03        | long knife .5, big knife .5, war knife .4, bronze knife .2
spear         | n thing    | spear                | .56 9  | @ +person+god        | arrow .1, soldier .05, stick .05, weapon .05   | instrument(pierce) .3, war stick .3, throw stick .3, sharp stick .3, long thorn .1
bow           | n thing    | bow                  | .66 8  | @ +person+god        | rainbow .05, arrow .05, weapon .05             | patient(bend) .5, instrument(shoot) .4, bend stick .3, sinew wood .15
arrow         | n thing    | arrow                | .60 7  | @ +god               | spear .05, reed .03, thorn .05                 | patient(shoot) .4, reed spear .3, small spear .3, feather stick .3, bow reed .2
sling         | n thing    | sling                | .50 2  | @                    | rope .1                                        | stone rope .5, instrument(throw) .4, stone bow .2
shield        | n thing    | shield               | .50 6  | @ +person+god        | protect .05, hide .05, door .02                | instrument(protect) .5, war hide .2, arm cover .2, hand wall .2
helmet        | n thing    | helmet               | .46 3  | @ !copper            | hat .15, pot .03                               | war hat .5, head shield .4, bronze hat .3, head bronze .3
armour        | n stuff    | armour~              | .44 4  | @ !copper            | weapon .15, garment .05                        | war garment .5, bronze garment .3, metal skin .3, chest shield .2
chariot       | n thing    | chariot              | .50 6  | @ !chariot +god      | cart .25                                       | war cart .6, horse cart .4, swift cart .2
standard      | n thing    | standard             | .42 3  | @ !army              | sign .2, troop .2                              | army sign .4, sign stick .4, war sign .3, god stick .15
battering-ram | n thing    | battering ram        | .38 2  | @ !army              | ram .05                                        | wall ram .5, ram beam .4, war ram .3, gate hammer .2
signal-fire   | n thing    | signal fire          | .40 3  | @torch               | sign .15, torch .1                             | sign fire .6, news fire .3, guard fire .2, hill fire .2
spy           | n man      | spy/spies            | .42 3  | @eye                 | thief .1, guard .05, eye .03                   | eye man .3, agent(look) .3, secret man .2, enemy eye .2, king ear .15
march         | v motion   | march                | .44 7  | !army                | go .15, walk .15, depart .1, to-travel .1      | army go .4, war go .4, war walk .3
attack        | v trans    | attack               | .44 8  |                      | strike .25, fight .15, seize .1                | f:adp:against go .3, top fall .3, f:adp:against run .2
surrender     | v intr     | surrender            | .40 4  | @raised-arms         | obey .15, serve .05, give .03                  | gate open .3, weapon put .3, hand lift .2, neck give .15
kill          | v trans    | kill                 | .64 14 | @corpse              | slaughter .15, strike .2, destroy .1, to-hurt .05 | causative(die) .5, dead strike .3, make(dead) .2, life take .2
archer        | n man      | archer               | .44 4  | @                    | hunter .15, soldier .1                         | bow man .6, agent(shoot) .5, arrow man .2
rider         | n man      | rider                | .42 4  | @ !horse             | messenger .15, soldier .1, lord .05            | agent(ride) .6, horse man .5
shoot         | v trans    | shoot/shot/shot      | .56 5  | @archer              | throw .15, to-hunt .05                         | arrow throw .5, bow pull .3, arrow send .2
to-wound      | v trans    | wound                | .46 5  | @blood-drop          | to-hurt .3, strike .1, cut .05                 | make(wound) .5, wound give .4, blood make .1
`);
