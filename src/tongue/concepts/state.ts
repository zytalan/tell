/** Rulers and the ruled, office and tribute, law and its breach. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const RULE = rows('rule', `
king          | n man      | king                 | .54 26 | @ !state +person+god | lord .15, chief .1, god .05, priest .03        | big man .6, big chief .4, town lord .3, f:quant:all lord .2, land lord .2, people father .1
queen         | n woman    | queen                | .52 9  | @king !state +person+god | lady .25, wife .1, goddess .05             | king wife .5, female(king) .5, big lady .3
prince        | n man      | prince               | .44 5  | !state               | chief .15, heir .15, king .1, lord .1          | king son .7, king child .4, small king .3
chief         | n man      | chief                | .48 10 | @staff               | king .4, lord .2, commander .15, elder .15     | head man .5, big man .4, people head .4, first man .4
elder         | n man      | elder                | .50 7  | @old-person          | lord .2, chief .15, priest .15, judge .1, old-man .1 | old man .5, grey beard .3, old father .1, village father .2
governor      | n man      | governor             | .42 6  | !state               | lord .1, king .1, judge .05                    | province lord .4, land chief .4, land guard .3, town head .3, king hand .2
official      | n man      | official             | .42 7  | @scribe !state       | servant .1, scribe .1, elder .05               | king servant .4, king man .4, palace servant .3, palace man .3, seal man .2
council       | n group    | council              | .44 5  |                      | assembly .25, advice .15                       | collective(elder) .5, advice people .3, elder house .2, sit people .2
assembly      | n group    | assembly             | .44 5  | @crowd               | crowd .2, council .2, market .1, people .1, army .05 | abstract(assemble) .6, people council .2, people ring .2
throne        | n thing    | throne [at:on]       | .46 8  | @ !state             | kingdom .15, seat .1, power .1                 | king seat .6, high seat .4, god seat .2, gold seat .2
crown         | n thing    | crown                | .46 5  | @ !state             | kingdom .1, hat .05, halo .05                  | king hat .4, head ring .4, gold hat .3, head gold .3
staff         | n thing    | staff                | .52 5  | @ +god               | stick .25, power .1, tribe .05                 | walk stick .4, long stick .3, instrument(lean) .3, shepherd stick .3, king stick .3
palace        | n place    | palace               | .48 9  | @ !state             | fort .1, temple .1, kingdom .05                | big house .6, king house .6
kingdom       | n place    | kingdom              | .46 10 | @throne !state       | land .2, power .1, dynasty .1                  | king land .5, abstract(king) .5, throne land .2
province      | n place    | province             | .40 4  | !state               | land .2, kingdom .03                           | land piece .4, governor land .4, land share .3, kingdom share .3
tribe         | n group    | tribe                | .44 5  | @crowd               | people .3, clan .25, army .05                  | collective(clan) .4, big clan .4, father people .2, tent people .2
to-rule       | v trans    | rule                 | .46 9  | @sceptre             | to-lead .15, to-judge .15, to-order .15, hold .05 | land hold .4, people to-lead .3, staff hold .2, head sit .1
reign         | v state    | reign                | .42 9  | @throne !state       | to-rule .2, sit .03                            | throne sit .5, king sit .3, crown wear .2
dynasty       | n group    | dynasty              | .38 4  | !state               | family .15, house .1, generation .1            | king house .5, king family .4, throne house .2, king line .2
heir          | n person   | heir                 | .42 4  |                      | son .2, prince .15, descendant .15, owner .05  | agent(inherit) .5, house son .3, follow son .2, inheritance son .2
power         | n abstract | power                | .50 10 | @fist +person+god    | kingdom .1, army .05, can .05, hand .03        | abstract(strong) .5, abstract(can) .3, arm bone .05
order         | n abstract | order                | .46 7  | @speak               | law .15, word .15, message .1                  | abstract(to-order) .6, king word .4, strong word .3, lord mouth .1
to-order      | v want-to  | order [comp:to]      | .48 8  | @speak               | tell .15, send .1, to-rule .1                  | order give .5, word give .2, word send .2
obey          | v trans    | obey                 | .44 5  | @kneeling-person     | serve .15, hear .15, follow .1, believe .05    | order hear .4, word hear .3, word follow .3, ear give .2
appoint       | v trans    | appoint              | .38 5  |                      | choose .15, put .15, to-name .1, set-up .1     | seat put .3, hand fill .2, name call .2, causative(stand) .15
tribute       | n stuff    | tribute~             | .42 7  | @carry !state        | tax .3, gift .2, load .05                      | patient(bring) .4, vassal gift .3, king gift .3, year gift .2, fear gift .15
tax           | n stuff    | tax                  | .42 6  | !state               | tribute .25, forced-labour .1, load .1, share .1 | king share .5, palace share .3, field share .2, patient(take) .2, gate silver .15
forced-labour | n stuff    | forced labour~       | .40 4  | !state               | work .15, tax .15                              | king work .6, palace work .3, basket work .3, slave work .2
treaty        | n abstract | treaty               | .42 5  | @clasped-hands !state | alliance .3, agreement .25, oath .15, peace .15 | oath tablet .5, king oath .4, peace oath .4, peace tablet .3, brother oath .2
alliance      | n abstract | alliance             | .42 4  | @clasped-hands !state | treaty .2, ally .1, marriage .03              | abstract(join) .4, collective(ally) .4, friend oath .3
vassal        | n man      | vassal               | .38 4  | @kneeling-person !state | servant .25, slave .1                       | oath servant .4, tribute man .3, tribute king .2, f:adp:under king .2
rebel         | n person   | rebel                | .40 4  | !state               | enemy .2, robber .15                           | agent(to-rebel) .7, bad servant .2, enemy servant .1
rebellion     | n abstract | rebellion            | .40 4  | !state               | war .15, evil .05                              | abstract(to-rebel) .7, servant war .3, abstract(rise) .2
to-rebel      | v intr     | rebel                | .40 4  | !state               | refuse .15, rise .1, fight .1                  | f:adp:against rise .5, f:adp:against stand .3, yoke throw .3, yoke break .3, oath break .2
glory         | n abstract | glory~               | .44 5  | @winged-sun +person+god | honour .3, splendour .25, name .15          | big name .4, abstract(famous) .3, abstract(great) .3, patient(hear) .2
`);

export const LAW = rows('law', `
law           | n abstract | law                  | .46 9  | @staff !law          | custom .2, justice .15, word .05               | patient(put) .3, straight word .3, justice word .2, god word .15, old word .1
custom        | n abstract | custom               | .46 5  |                      | law .3, rite .15                               | father road .4, old road .3, ancestor road .2
judge         | n man      | judge                | .44 6  | !law +god            | governor .1, elder .05, lord .05               | agent(to-judge) .6, law man .4, justice man .2, gate elder .1
to-judge      | v trans    | judge                | .46 6  | !law +person+god     | think .1, to-rule .1, punish .1, divide .1     | law speak .3, word cut .3, lawsuit cut .3, make(straight) .15
lawsuit       | n abstract | lawsuit              | .42 4  | !law                 | quarrel .15, thing .15, cause .1, word .05     | law quarrel .4, abstract(accuse) .4, judge word .2, gate word .15
accuse        | v trans    | accuse [because:of about:of] | .42 4 |                 | blame .3, call .05                             | crime say .3, f:adp:against speak .3, law call .3, crime put .2
witness       | n person   | witness              | .46 8  | @eye                 | sign .05                                       | agent(see) .5, eye person .2, third person .15, agent(know) .2, agent(hear) .1
oath          | n abstract | oath                 | .52 8  | @raised-arms         | curse .2, treaty .15, vow .1, word .03         | patient(swear) .5, abstract(swear) .4, god name .3, life word .2
swear         | v say-that | swear/swore/sworn [comp:that] | .50 7 | @raised-arms    | to-curse .2, promise .15, speak .03            | oath say .5, god call .3, oath eat .2, oath take .2
agreement     | n abstract | agreement            | .42 5  | @clasped-hands       | treaty .3, peace .15, word .1                  | abstract(agree) .7, one word .3, one mouth .2, patient(tie) .2
crime         | n abstract | crime                | .44 5  |                      | sin .3, evil .1, debt .05, deed .05            | bad deed .5, wicked deed .3
guilty        | adj        | guilty/-             | .42 4  |                      | wicked .15, bad .1                             | having(crime) .5, having(debt) .3, having(sin) .3
innocent      | adj        | innocent             | .42 3  |                      | pure .15, clean .1, free .05, foolish .05      | lacking(crime) .5, negative(guilty) .5, hand clean .3, lacking(sin) .3
punish        | v trans    | punish               | .42 5  | @whip                | strike .15, to-hurt .1, teach .05, kill .05    | crime give-back .3, causative(pay) .2, crime strike .2, apply(whip) .2
fine          | n thing    | fine                 | .40 4  | !law                 | price .1, debt .1, tax .1                      | crime price .5, crime silver .4, patient(pay) .3, judge silver .2
prison        | n place    | prison               | .42 3  | @prisoner !law       | pit .1, darkness .05, fort .05                 | fetter house .5, dark house .3, place(hold) .3, pit house .3
fetter        | n thing    | fetter               | .46 3  | @chain               | prison .15, rope .1, bracelet .05, yoke .05    | instrument(tie) .4, leg ring .4, foot iron .3, foot ring .3, hand rope .2
steal         | v trans    | steal/stole/stolen   | .56 6  |                      | to-hide .15, take .1, plunder .1, deceive .05  | secret take .5, night take .3
thief         | n person   | thief/thieves        | .54 6  | taboo.1              | robber .3, spy .03, bad .03                    | agent(steal) .7, night person .2, hand person .05
robber        | n person   | robber               | .42 5  |                      | thief .3, enemy .1, rebel .1                   | agent(plunder) .6, road thief .5, forest man .15, road wolf .1
murder        | n abstract | murder               | .44 3  | @corpse taboo.1      | crime .1, blood .05, death .05                 | abstract(kill) .5, blood crime .4, blood deed .3, secret death .2
adultery      | n abstract | adultery~            | .42 2  |                      | sin .1, crime .05                              | bed crime .4, wife crime .3, foreign bed .3
deceive       | v trans    | deceive              | .44 6  |                      | to-lie .25, betray .15, mock .15, play .05     | false to-lead .3, lie give .3, make(foolish) .2, false speak .2
betray        | v trans    | betray               | .40 4  |                      | deceive .25, leave .15, sell .1, show .05      | enemy give .4, secret sell .3, oath break .3
banish        | v trans    | banish               | .40 3  |                      | pursue .15, send .15, to-curse .05             | causative(go-out) .4, far send .4, gate throw .2, boundary throw .2
fugitive      | n person   | fugitive             | .42 4  | @runner              | stranger .1, robber .1, beggar .1              | agent(flee) .7, flee slave .3, flee person .2
inherit       | v trans    | inherit              | .42 4  |                      | own .15, take .1, follow .05                   | inheritance take .4, share take .3, father take .15, dead take .1
inheritance   | n thing    | inheritance          | .42 5  |                      | property .2, share .1, land .05                | patient(inherit) .6, father share .4, father property .3, dead share .2
owner         | n person   | owner                | .48 7  |                      | master .35, lord .25, husband .05              | agent(own) .5, agent(hold) .3, thing lord .2, property lord .2
boundary      | n place    | boundary [at:on]     | .52 8  | @boundary-stone +place | edge .25, end .15, land .1, line .05         | land edge .4, field edge .4, land end .3
boundary-stone | n thing   | boundary stone       | .42 4  | @                    | boundary .15, stela .15, mound .05             | boundary stone .7, field stone .3, stand stone .2
free          | adj        | free                 | .48 6  | +person              | noble .15, innocent .1, empty .05              | patient(release) .3, lacking(yoke) .3, lacking(lord) .3, having(clan) .15
release       | v trans    | release              | .44 6  |                      | loosen .3, forgive .2, let .15, leave .1, send .1 | make(free) .6, fetter loosen .4, hand open .3, fetter break .2
forgive       | v trans    | forgive/forgave/forgiven | .42 4 |                   | release .15, forget .1, to-pity .1, give .03   | debt release .3, sin loosen .3, crime loosen .3, sin forget .3, sin wash .2
justice       | n abstract | justice~             | .44 6  | @scales +person+god  | law .2, truth .2                               | abstract(just) .7, abstract(straight) .3, straight road .2
`);
