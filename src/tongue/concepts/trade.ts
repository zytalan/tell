/** Roads and boats, buying and owing, weights and measures. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const TRAVEL = rows('travel', `
road          | n place    | road [at:on]         | .58 17 | @ +place+god         | path .3, journey .15, street .15, custom .1, river .03 | place(walk) .3, place(go) .3, patient(trample) .15
path          | n place    | path [at:on]         | .54 6  | @road                | road .3, footprint .1, custom .05, line .05    | foot road .5, small road .4, diminutive(road) .3, goat road .15
crossroads    | n place    | crossroads* [at:at]  | .42 2  | @ +place             | market .05                                     | four road .3, two road .3, cross road .3
journey       | n abstract | journey [at:on]      | .46 8  | @road                | road .15, war .05, once .05, day .03           | abstract(to-travel) .6, abstract(walk) .2, day road .2
to-travel     | v motion   | travel               | .46 8  |                      | wander .15, go .15, walk .1, suffer .03        | road go .5, road walk .3, far go .2
traveller     | n person   | traveller            | .42 4  | @runner              | stranger .2, guest .1, merchant .1             | agent(to-travel) .6, road person .5, agent(walk) .2, agent(pass-by) .2
guide         | n person   | guide                | .44 3  | +god                 | teacher .15, chief .1, interpreter .05         | agent(to-lead) .6, road friend .2, road head .1
caravan       | n group    | caravan              | .42 4  | @ass !market         | journey .1, line .1, crowd .05                 | donkey line .2, donkey crowd .3, merchant crowd .2, road people .2
boat          | n thing    | boat                 | .62 11 | @ +person+place+god  | ship .3, trunk .05, bowl .03, coffin .02       | instrument(cross) .3, water wood .2, instrument(to-row) .2, water bowl .15
ship          | n thing    | ship                 | .54 9  | @ !sail              | boat .3                                        | big boat .6, sea boat .5, sail boat .4, sea house .1, sea horse .1
raft          | n thing    | raft                 | .50 3  | @ ~river ~sea ~marsh | boat .1, bridge .1                             | reed boat .4, tie wood .3, tree boat .2, beam boat .2
oar           | n thing    | oar                  | .58 4  | @ ~sea ~river        | wing .05                                       | instrument(to-row) .6, boat arm .3, water arm .1
to-row        | v motion   | row                  | .58 4  | @oar ~sea ~river     | to-sail .15, pull .03                          | oar pull .4, boat push .3, boat pull .3, water strike .1
to-sail       | v motion   | sail                 | .48 5  | @ship !sail          | to-travel .1, swim .05, to-fly .05, depart .05 | ship go .4, sea go .4, sea walk .1
sail          | n thing    | sail                 | .52 4  | @ !sail              | cloth .1, ship .1, wing .05, veil .05          | wind cloth .5, ship cloth .4, ship wing .15
anchor        | n thing    | anchor               | .46 2  | @ !sail              | hook .1                                        | ship stone .4, boat stone .4, ship hook .3
harbour       | n place    | harbour              | .48 7  | @ship ~sea ~river +place | gulf .1, market .1, quarter .1, fort .03   | ship house .3, ship place .3, ship gate .2, place(arrive) .15, boat fold .1
bridge        | n thing    | bridge [at:on]       | .52 5  | @ +place             | beam .1, ford .1, dam .05, road .05            | instrument(cross) .3, wood road .3, river road .3, river beam .2
wheel         | n thing    | wheel                | .62 6  | @ !wheel +god        | cart .15, ring .05, round .1, year .03         | agent(turn) .3, round wood .3, cart foot .3
cart          | n thing    | cart                 | .56 7  | @ !wheel             | chariot .25, wheel .15, load .05               | instrument(carry) .2, wheel box .2, wheel house .15, ox boat .1
bridle        | n thing    | bridle               | .50 3  | @ !horse             | rope .1, fetter .05, yoke .03                  | horse rope .4, mouth rope .4, head rope .3
ride          | v motion   | ride/rode/ridden     | .50 5  | @rider !horse        | sit .1, go .1, to-travel .05                   | horse sit .4, horse go .3, back sit .3
load          | n thing    | load                 | .52 6  | @carry               | bundle .1, tribute .1, tax .05, measure .05, pain .03 | patient(carry) .6, carry thing .3, back weight .2
`);

export const TRADE = rows('trade', `
trade         | n abstract | trade~               | .44 7  | @scales !market +god | craft .1, market .1, journey .1, work .1       | abstract(exchange) .4, market work .3, abstract(sell) .3, abstract(buy) .3
market        | n place    | market [at:at]       | .46 8  | @scales !market +place | price .15, assembly .1, street .1, town .1   | trade place .4, place(buy) .4, place(sell) .4, place(gather) .2
goods         | n thing    | goods*               | .42 6  |                      | property .3, thing .15, load .05, cattle .05   | patient(sell) .4, trade thing .3, house thing .2, good thing .2
buy           | v trans    | buy/bought/bought    | .52 12 | @scales              | sell .15, take .1, pay .1, hire .05, marry .03 | price give .3, silver take .1, reciprocal(give) .1
sell          | v ditrans  | sell/sold/sold       | .52 11 | @scales              | give .15, buy .15, exchange .1, betray .05     | causative(buy) .3, price take .3, market give .15
exchange      | v trans    | exchange             | .44 5  |                      | change .2, sell .15                            | reciprocal(give) .6, goods change .3
price         | n abstract | price [at:at]        | .52 9  | @scales              | wage .15, honour .05, fine .05, weight .05     | silver weight .2, buy silver .3, abstract(sell) .3, abstract(weigh) .2
cheap         | adj        | cheap                | .42 3  | !market              | easy .1, bad .1, good .05, small .03           | price low .3, price good .2, price small .3
expensive     | adj        | expensive            | .42 3  | !market              | precious .3, heavy .1, beloved .1              | having(price) .4, price high .3, price heavy .3
pay           | v ditrans  | pay/paid/paid        | .48 11 | @scales              | give .1, weigh .1, deliver .1, finish .05      | silver weigh .4, silver give .4, make(whole) .15, make(peace) .1
wage          | n thing    | wages*               | .48 6  | !market              | price .15, reward .15, ration .15, share .05   | work price .4, work silver .3, day silver .3, day bread .2
hire          | v trans    | hire                 | .44 4  | !market              | buy .15, borrow .05, pay .05                   | work buy .4, wage give .3, wage take .1
debt          | n thing    | debt                 | .50 7  |                      | crime .15, sin .1, load .05, loss .03          | patient(owe) .6, patient(borrow) .3, silver load .15
owe           | v ditrans  | owe                  | .46 5  |                      | must .35, lack .05                             | debt f:have .4, debt carry .2
lend          | v ditrans  | lend/lent/lent       | .42 4  |                      | borrow .25, give .1                            | causative(borrow) .4, debt give .3
borrow        | v trans    | borrow               | .42 4  |                      | lend .25, request .1, take .1                  | debt take .4, take give-back .1
interest      | n stuff    | interest~            | .40 3  | !market              | profit .2, child .02, fruit .05                | silver child .4, debt child .3, abstract(grow) .3, silver calf .2
pledge        | n thing    | pledge               | .42 3  |                      | hostage .3, vow .1, oath .1                    | patient(hold) .3, trust thing .2, debt seal .1
profit        | n abstract | profit               | .40 4  | !market              | interest .2, booty .05, fruit .05              | trade fruit .3, abstract(increase) .3, silver fruit .2
loss          | n abstract | loss                 | .42 4  |                      | disaster .1, debt .1, death .03                | abstract(lose) .7
account       | n abstract | account              | .42 8  | @tally !town         | list .15, number .15, story .15, debt .05      | abstract(to-count) .6, patient(to-count) .3, number tablet .3
remainder     | n abstract | remainder            | .42 6  |                      | debt .1, survivor .05                          | patient(leave) .6, patient(stay) .2, leave share .2
ration        | n thing    | ration               | .42 7  | @bowl !town          | share .3, wage .2, food .1, provisions .1      | bread share .4, grain share .4, day food .3, food share .3, month grain .2
partner       | n person   | partner              | .42 5  | @clasped-hands       | friend .25, ally .1, brother .03               | trade brother .3, trade friend .3, share person .3, silver brother .2
measure       | n thing    | measure              | .48 14 | @jug                 | bowl .05, jar .05, law .05, time .03           | instrument(to-measure) .6, abstract(to-measure) .3, grain bowl .3
to-measure    | v trans    | measure              | .52 6  | @reed +god           | weigh .1, to-count .1, think .05, to-judge .05 | rope pull .2, grain pour .1, rope put .15, make(equal) .1
weight        | n thing    | weight               | .48 6  | @                    | pound .3, load .1, honour .05, heavy .1        | scales stone .5, abstract(weigh) .4, abstract(heavy) .3, heavy stone .2
weigh         | v trans    | weigh                | .50 7  | @scales +god         | to-measure .15, pay .15, think .05, hang .05, lift .05 | scales put .3, causative(hang) .2
scales        | n thing    | scales*              | .44 5  | @ !market +god       | justice .03                                    | instrument(weigh) .6, two bowl .3, weigh wood .2
ounce         | n thing    | ounce                | .42 8  | @weight !market      | coin .15, weight .1, silver .1                 | small weight .5, small stone .3, grain weight .2, diminutive(pound) .2
pound         | n thing    | pound                | .44 7  | @weight !market      | weight .15                                     | big weight .3, weight stone .3, sixty ounce .3
ingot         | n thing    | ingot                | .40 3  | @ !copper            | metal .15, brick .02                           | metal brick .4, patient(cast) .3, metal bread .2, metal tongue .2, copper hide .15
coin          | n thing    | coin                 | .46 6  | @token !coinage      | silver .2, price .05                           | silver piece .5, sign silver .4, silver seal .3, small silver .2, king face .1
cubit         | n thing    | cubit                | .56 6  | @arm                 | elbow .2, arm .15, measure .03                 | arm measure .5, elbow measure .4
pace          | n thing    | pace                 | .50 4  | @footprint           | foot .15, footprint .1, walk .05               | foot measure .5, abstract(walk) .3, leg measure .2
acre          | n thing    | acre                 | .48 5  | @field !farming      | field .25, yoke .1                             | yoke field .3, ox day .3, plough day .3, morning field .2, day field .2
`);
