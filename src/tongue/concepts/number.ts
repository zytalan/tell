/**
 * Numbers. A language counts by the pattern of its own numerals, so only the names that can be single words stand here;
 * `ten two` in the last column is one of the ways to say twelve. Columns: see rows.ts.
 */
import { rows } from './rows.ts';

export const NUMBER = rows('number', `
one           | num        | one                  | .90 34 | @stroke =1           | alone .2, same .15, first .15
two           | num        | two                  | .95 28 | =2                   | pair .15, second .1
three         | num        | three                | .94 20 | =3                   | third .05                                      | two one .1
four          | num        | four                 | .93 16 | =4                   |                                                | two two .15
five          | num        | five                 | .92 16 | @hand =5             | hand .1                                        | one hand .3
six           | num        | six                  | .88 11 | =6                   |                                                | five one .3, hand one .15
seven         | num        | seven                | .88 12 | =7                   |                                                | five two .3, hand two .1
eight         | num        | eight                | .88 10 | =8                   |                                                | five three .3, two four .1
nine          | num        | nine                 | .88 9  | =9                   |                                                | five four .3, one lack ten .3
ten           | num        | ten                  | .92 18 | @ring-impression =10 |                                                | two hand .4, two five .2
eleven        | num        | eleven               | .80 5  | =11                  |                                                | ten one .6, one remainder .2
twelve        | num        | twelve               | .80 8  | =12                  |                                                | ten two .6, two remainder .2
twenty        | num        | twenty               | .86 11 | =20                  |                                                | two ten .6, one person .2
thirty        | num        | thirty               | .86 8  | =30                  |                                                | three ten .7
forty         | num        | forty                | .86 6  | =40                  |                                                | four ten .7, two twenty .3
fifty         | num        | fifty                | .86 6  | =50                  |                                                | five ten .7, f:quant:half hundred .3
sixty         | num        | sixty                | .86 6  | =60                  |                                                | six ten .7, three twenty .3
hundred       | num        | hundred              | .84 10 | =100                 |                                                | ten ten .5, big ten .3, five twenty .1
six-hundred   | num        | six hundred          | .70 3  | =600                 |                                                | six hundred .6, ten sixty .4
thousand      | num        | thousand             | .76 7  | =1000                | army .03                                       | ten hundred .5, big hundred .3
ten-thousand  | num        | ten thousand         | .68 3  | =10000               |                                                | ten thousand .6, big thousand .3, hundred hundred .1
third-part    | n thing    | third                | .60 3  | =1/3                 |                                                | third share .4, three share .4, third piece .3
fourth-part   | n thing    | quarter              | .58 3  | =1/4                 | quarter .05                                    | four share .4, four piece .3
tenth-part    | n thing    | tenth                | .56 4  | =1/10                | tax .25, offering .15, tribute .05             | ten share .5, ten piece .2
number        | n abstract | number               | .46 7  | @tally               | account .15, price .03                         | abstract(to-count) .4, patient(to-count) .2
to-count      | v trans    | count                | .54 10 | @finger              | tell .15, read .1, think .1, pay .05           | number say .3, finger put .2, finger bend .2
first         | adj        | first/-              | .58 14 | +person+month        | old .1, great .05, one .05, new .03            | ordinal(one) .3, having(front) .3, like(head) .2
second        | adj        | second/-             | .56 8  | +person              |                                                | ordinal(two) .7, patient(follow) .3
third         | adj        | third/-              | .66 6  | +person              |                                                | ordinal(three) .9
last          | adj        | last/-               | .50 9  |                      | bad .03                                        | having(end) .4, having(back) .3, like(tail) .2
pair          | n group    | pair                 | .50 5  |                      | two .15, twin .15, yoke .1                     | two thing .3
`);
