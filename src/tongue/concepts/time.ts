/** Times of the day and the year, beginnings and ends. Columns: see rows.ts. */
import { rows } from './rows.ts';

export const TIME = rows('time', `
time          | n time     | time [at:at]         | .50 15 |                      | season .15, day .1, age .1, hour .1            | day measure .2, sun road .1
day           | n time     | day [at:on in-time:on] | .76 26 | @sun +person+god   | sun .1, time .1, light .05, feast .03          | light time .3, sun time .2
night         | n time     | night [at:at in-time:at] | .80 17 | @ +person+god    | darkness .2, evening .15                       | dark time .3, sleep time .2, moon time .1
dawn          | n time     | dawn [at:at in-time:at] | .62 5 | @rising-sun +person+god | morning .35, east .2, light .05           | first light .4, sun rise .3, red sky .2
morning       | n time     | morning              | .54 9  | @rising-sun +person  | tomorrow .35, dawn .15, east .1                | day head .3, dawn time .3, day beginning .2, rise time .2
noon          | n time     | noon [at:at in-time:at] | .52 4 | @sun               | south .25, middle .05, day .03                 | day middle .5, middle day .4, f:quant:half day .3, high sun .3, day heart .2
evening       | n time     | evening              | .56 8  | +person+god          | west .2, night .15, yesterday .1               | day end .4, sun enter .3, sun fall .2, small night .1
hour          | n time     | hour [at:at in-time:at] | .42 4 | !town              | time .2, moment .1                             | day share .4, day piece .3, guard time .3, night share .2
month         | n time     | month                | .74 14 | @moon-crescent       | moon .25, time .03                             | moon time .3, moon road .15
new-moon      | n time     | new moon [at:at in-time:at] | .52 4 | @moon-crescent  | month .2, feast .1                             | new moon .6, young moon .3, black moon .2, moon child .1
full-moon     | n time     | full moon [at:at in-time:at] | .52 4 | @               | feast .05                                      | full moon .6, round moon .3, big moon .2
year          | n time     | year                 | .74 20 |                      | age .1, season .05, harvest .03                | sun turn .2, twelve month .1
new-year      | n time     | new year [at:at in-time:at] | .44 3 |                 | feast .15, springtime .1                       | new year .6, year head .5, year beginning .4, year door .1
season        | n time     | season               | .42 5  |                      | time .2, year .05                              | year share .4, year piece .3, year time .2
springtime    | n time     | spring               | .58 6  | @sprout +person+month | summer .1, year .05                           | green time .4, flower time .4, grass time .3, lamb time .2
summer        | n time     | summer               | .66 8  | @sun +person+month   | year .15, heat .1, harvest .1, south .05       | hot time .5, sun time .3
autumn        | n time     | autumn               | .54 5  |                      | harvest .25, winter .05, year .05              | harvest time .5, fruit time .3, small winter .2
winter        | n time     | winter               | .72 9  | @snow +person+month  | year .2, rainy-season .15, cold .1, snow .1, north .05 | cold time .5, snow time .3, rain time .2, long night .1
rainy-season  | n time     | rainy season         | .48 4  | @rain +month         | winter .25, rain .1, flood .05                 | rain time .6, water time .2
age           | n time     | age                  | .46 6  |                      | generation .2, life .15, time .15, old-age .15, world .1, year .1 | long time .5, life time .3, person life .2
moment        | n time     | moment               | .42 5  |                      | time .1, hour .05                              | small time .5, diminutive(time) .3, breath time .2, eye close .1
beginning     | n abstract | beginning [at:at]    | .48 8  |                      | cause .1, head .05, foundation .05             | abstract(begin) .6, first time .3, time head .2
end           | n abstract | end [at:at in-time:at] | .52 10 |                    | edge .2, boundary .1, death .1, tail .05       | abstract(finish) .5, last thing .2, thing tail .05
begin         | v want-to  | begin/began/begun [comp:to] | .48 12 |                | open .05, create .05, enter .05, rise .05      | head take .2, head put .2, make(beginning) .2
finish        | v trans    | finish               | .48 12 |                      | cease .15, close .1, fill .05, pay .05, die .05 | end make .4, end arrive .2, make(full) .1
cease         | v want-to  | cease [comp:to]      | .44 8  |                      | finish .2, rest .15, be-silent .1, stand .1    | hand pull .2, foot hold .2
continue      | v want-to  | continue [comp:to]   | .40 6  |                      | stay .15, follow .1                            | road hold .3, long do .2, again do .2
wait          | v trans    | wait [p:for]         | .46 10 |                      | stay .2, to-hope .15, to-guard .1, look .05    | road look .4, look sit .2
eternal       | adj        | eternal/-            | .42 4  | +god                 | old .05, holy .05                              | lacking(end) .6, like(mountain) .15, like(star) .1
`);
