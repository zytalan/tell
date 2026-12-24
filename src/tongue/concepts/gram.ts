/**
 * How words wear down into grammar. A word used often in one turn of phrase loses its body: the back of the house becomes
 * a word for "behind", then for "after"; "he goes to eat" becomes a future; "eat thing" becomes an ending for food.
 *
 * The table goes by what is reached:
 *
 *   > target          `f:adp:behind` a free function word; `n case=loc` an ending; `agent()` a pattern of word formation
 *   source weight note
 *
 * Source and target need not agree in anything but this road between them. The note names a language of our own world
 * where it happened, or the turn of phrase that leads there. No `drift` in the rows ends in a function word: those roads
 * are all here.
 */
import type { Features, FuncId } from '../types.ts';
import type { Derivation, DerivationId, GramPath, GramTarget } from './types.ts';

function target(text: string): GramTarget {
  if (text.startsWith('f:')) return { t: 'word', func: text.slice(2) as FuncId };
  if (text.endsWith('()')) return { t: 'affix', pattern: text.slice(0, -2) as DerivationId };
  const m = /^(n|v|adj) ([a-z]+)=(\w+)$/.exec(text);
  if (!m) throw new Error(`gram: unknown target "${text}"`);
  return { t: 'ending', pos: m[1] as 'n' | 'v' | 'adj', when: { [m[2]!]: m[3]! } as Partial<Features> };
}

function paths(text: string): GramPath[] {
  const out: GramPath[] = [];
  let to: GramTarget | undefined;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    if (line.startsWith('> ')) {
      to = target(line.slice(2).trim());
      continue;
    }
    const m = /^(\S+)\s+(\.\d+)\s+(.+)$/.exec(line);
    if (!m || !to) throw new Error(`gram: cannot read "${line}"`);
    out.push({ from: m[1]!, to, weight: Number(m[2]), note: m[3]! });
  }
  return out;
}

const WORDS = `
# ---- where -------------------------------------------------------------------------------------------------------
> f:adp:at
inside      .8   the adverb takes a noun: inside the house
belly       .6   K'iche' pam, belly and inside
heart       .5   Akkadian ina libbi, in the heart of
house       .35  French chez, from casa, house
stay        .3   he stayed the town: Chinese zai, to be somewhere
dwell       .25  he dwells the town
middle      .25  in the middle, until the middle is forgotten
place       .2   the place of the king: at the king's
> f:adp:to
arrive      .5   Chinese dao, to arrive
go          .5   he walked went the town
give        .35  Chinese gei, to give
face        .2   with the face to the town
side        .2   to the side of the king
hand        .15  into the hand of: said of what is handed over
f:adp:for   .15  what is meant for him goes to him
> f:adp:from
leave       .35  he came left the town
hand        .3   Akkadian ina qati, from the hand of
come        .3   he came from there: the coming is left
go-out      .3   he fled went out the town
depart      .2   he walked set out the town
back        .1   from behind it, away from it
> f:adp:through
road        .6   Latin via, the road
cross       .4   Vietnamese qua, to cross
pass-by     .35  he went passed the gate
middle      .2   what is gone through is gone through the middle
> f:adp:with
take        .5   Chinese na, to take: he took axe felled tree
use         .45  Chinese yong, to use
hand        .45  the hand is the first tool
f:adp:along .4   English with: company first, tools after
hold        .25  he held axe felled tree
f:adp:through .15 Latin per: the tool is the way
f:adp:at    .1   cooked in the pot, cooked with the pot
> f:adp:along
follow      .45  Chinese gen, to follow
together    .45  English together with
side        .35  at the side of the king
friend      .35  the king, his companion the priest
join        .3   he went joined the priest
people      .15  Finnish kanssa, from kansa, people
f:have      .15  a man having a dog came
meet        .1   he met the priest, went
> f:adp:for
give        .5   Ewe na, to give: he cooked gave guest
f:adp:to    .4   what goes to him is for him
f:adp:before .25 Old English for, also before
share       .15  the share of the king: said in accounts
f:adp:because .15 the cause and the aim
> f:adp:against
meet        .3   Swedish mot, kin of to meet
face        .25  face to face with
front       .25  the front turned to him
enemy       .2   he went the enemy of
f:adp:over  .15  Hebrew al, over and against
f:adp:to    .15  he went to him with a spear
> f:adp:because
cause       .6   English because, by cause
f:adp:from  .4   he died from hunger
f:adp:for   .3   he hid for fear
f:adp:through .2 through him we are alive
face        .2   Hebrew mi-pne, from the face of
word        .15  Hebrew al devar, on the word of
> f:adp:about
f:adp:over  .4   German über, over
word        .35  the word of the king: news about him
f:adp:from  .35  Latin de, down from
surround    .25  English about, once around
name        .15  in the name of the king
f:adp:because .1 he wept because of her, about her
> f:adp:in-time
f:adp:at    .6   time is spoken of as a place
time        .35  the time of the harvest: at harvest
day         .25  the day of the flood
inside      .15  inside the year
> f:adp:during
f:adp:through .35 English throughout the night
stay        .25  English during, from a verb to last
f:adp:in-time .25 from the point to the stretch
f:adp:for   .15  English for ten days
long        .15  German zehn Tage lang, ten days long
time        .15  the time of ten days
f:adp:over  .1   over the winter
> f:adp:like
same        .4   the same as his father
body        .35  English like, from lic, body
equal       .35  he is equal a lion
image       .3   Hebrew ki-demut, in the image of
road        .2   in the way of his father
f:adp:as    .2   he sat there as a king
face        .15  he has the face of his father
thus        .15  thus a lion
> f:adp:as
f:adp:like  .5   he sat like a king, he sat as king
become      .25  he became a smith, lived
place       .2   English instead: in the place of
f:adp:for   .15  they took him for a king
f:cop       .15  he sat was king
name        .1   by the name of
> f:adp:by
hand        .45  Hebrew be-yad, by the hand of
f:adp:from  .4   Latin ab, German von: the deed comes from the doer
f:adp:through .35 French par, from per, through
f:adp:with  .35  the tool becomes the doer
side        .25  English by, once beside
name        .2   by the name of the god: said in oaths
life        .15  Akkadian nish, by the life of the king: said in oaths
mouth       .1   by the mouth of the god
> f:adp:under
below       .6   the adverb takes a noun
foot        .5   at the foot of the hill
bottom      .5   at the bottom of the hill
ground      .35  Swahili chini, once on the ground
belly       .2   Mixtec: the belly of a beast is its underside
buttocks    .15  the underside of who sits
root        .15  at the root of the tree
shadow      .15  Akkadian ina tsilli, in the shadow of
> f:adp:over
head        .6   Akkadian ina muhhi, on the skull of
top         .6   English on top of
above       .6   the adverb takes a noun
back        .35  Mixtec: the back of a beast is its upper side
sky         .25  on the side of the sky
high        .15  high the wall: over the wall
shoulder    .15  on the shoulder of
> f:adp:before
face        .6   Hebrew lifne, to the face of
front       .6   English in front of
forehead    .5   Latin ante, kin of a Hittite word for forehead
eye         .35  before the eyes of
breast      .35  Swahili mbele, once the breast
head        .15  at the head of the army
first       .15  the first of them walks before them
> f:adp:behind
back        .7   Icelandic að baki, at the back of
footprint   .45  Welsh ar ôl, on the track of
buttocks    .35  what the body has behind
heel        .35  on the heels of
tail        .2   at the tail of the herd
follow      .15  he came followed the king
> f:adp:between
middle      .7   French parmi, holds a word for middle
two         .4   English between, by two
heart       .2   in the heart of the houses
> f:adp:price
f:adp:for   .5   English for ten measures of grain
price       .45  the price of a cow: for a cow
exchange    .35  he gave a cow exchanged grain
place       .35  English instead: in the place of a cow
f:adp:against .25 German gegen Geld, against money
f:adp:with  .2   to buy with silver
> f:adp:without
outside     .5   English without, once outside
lack        .45  he came lacked his wife
leave       .4   he came left his wife
f:neg       .3   not, set before a noun
empty       .3   empty of bread
lose        .25  he came lost his wife
loosen      .15  loose from
far         .1   far from bread
# ---- joints between clauses ----------------------------------------------------------------------------------------
> f:link:when
time        .6   Japanese toki, time: the time he came
f:ask:when  .5   English when
day         .4   the day he came
f:adp:in-time .35 in his coming
f:adp:at    .3   at his coming
then        .3   Old English tha, then and when
hour        .25  French lorsque, holds a word for hour
> f:link:because
cause       .5   English because
f:adp:because .5 the noun makes room for a clause
f:link:after .35 English since: after it, because of it
f:link:when .3   Latin cum, when and because
f:link:while .3  German weil, once while
f:ask:why   .3   Italian perché, why and because
f:adp:for   .3   for they were hungry
say         .2   saying he dies, she wept
f:adp:from  .15  from their being hungry
f:link:as   .15  as he was old
> f:link:if
f:link:when .5   German wenn, when and if
f:q         .45  is it raining? we stay: Russian yesli, holds the word of questions
f:cop       .35  Swahili ikiwa, it being
say         .3   say it rains
let         .25  let it rain, we stay
give        .2   English given that
f:opt       .15  may it rain, we stay
> f:link:until
f:adp:to    .5   to his death, to when he died
arrive      .45  Chinese dao, to arrive
end         .3   the end, he died
wait        .2   wait, he comes
finish      .2   finish, he comes
f:link:while .2  English while, in the north of the country also until
enough      .15  Tok Pisin inap, enough
> f:link:so-that
f:adp:to    .4   English in order to
f:adp:for   .4   French pour que, for that
say         .35  he hid, saying they shall not see me
f:link:that .3   that he may live
want        .25  she prayed wanting he lives
go          .2   he went to see
give        .2   Thai hai, to give
thus        .15  English so
come        .15  he came to see
f:opt       .15  she prayed, may he live
> f:link:after
f:adp:behind .5  behind his coming
afterwards  .5   he came, afterwards they ate
finish      .35  they ate finished, they slept
f:adp:from  .3   from his coming on
footprint   .25  Welsh ar ôl, on the track of
pass-by     .2   the winter passed, they went
back        .2   at the back of his coming
> f:link:before
f:adp:before .6  before his coming
first       .35  first they ate, then he came
not-yet     .35  he had not yet come, they ate
front       .25  the front of his coming
formerly    .25  formerly they ate, he came
> f:link:although
f:link:if   .4   English even if
f:link:while .3  English while
also        .3   Japanese -te mo, also with
f:quant:all .25  English although, all though
want        .25  Latin quamvis, as you want
f:opt       .2   French soit: be he old
f:link:but  .15  he is old, but
> f:link:as
f:adp:like  .6   English like my father did
thus        .4   English as, once all so
road        .3   the way he did it
same        .2   the same he did
equal       .1   equal to what he did
> f:link:while
time        .5   English while, once a time
f:adp:during .45 during his sleeping
f:link:when .35  when he slept
stay        .25  he stayed sleeping, she went
f:adp:along .2   with her singing they rowed
> f:link:and
f:adp:along .7   Swahili na, with and and
also        .45  the king, the priest also
f:link:then .35  he came, then he ate
together    .35  the king, the priest together
two         .3   the king, the priest, the two
again       .3   Chinese you, again
follow      .2   Chinese gen, to follow
mix         .15  Chinese he, once to mix
> f:link:or
f:quant:other .5 English or, once other
want        .4   Latin vel, kin of to want
f:q         .35  barley? wheat?
f:cop       .3   French soit, be it
f:link:if   .3   if barley, if wheat
perhaps     .25  perhaps barley, perhaps wheat
choose      .2   choose barley, wheat
> f:link:but
outside     .4   English but, once outside
only        .4   Chinese zhishi, only
f:more      .35  French mais, from magis, more
f:adp:against .25 against this
truly       .2   Latin verum, truly
f:link:and  .2   Hebrew we-, and and but
f:quant:other .2 on the other side
> f:link:then
then        .6   the adverb stands first and only joins
afterwards  .5   he ate, afterwards slept
f:link:and  .3   he ate and slept
thus        .3   English so
finish      .2   he ate, finished, slept
> f:link:that
f:dem:that  .7   English that: I know that, he comes
say         .7   Ewe be, to say
f:ask:what  .5   French que, what and that
f:rel       .35  one word joins both kinds of clause
f:adp:like  .3   Greek hos, as and that
f:link:so-that .3 Greek hina, once so that
thing       .3   Japanese koto, thing
word        .2   the word, he comes
# ---- the verb phrase -----------------------------------------------------------------------------------------------
> f:neg
f:quant:no  .45  English not, from nought
lack        .45  Chinese mei, once to lack
leave       .35  he left eating: he did not eat
refuse      .35  he refused to eat: he did not eat
pace        .3   French pas, a step
thing       .2   French rien, from a word for thing
drop        .2   French goutte, a drop
piece       .2   French mie, a crumb
cease       .2   he ceased to eat
f:adp:without .15 without eating
> f:proh
cease       .5   Welsh paid, cease
f:neg       .5   not, with a command
leave       .45  leave weeping: do not weep
refuse      .35  Latin noli, be unwilling
forbid      .3   it is forbidden to weep
to-guard    .25  Latin cave, guard yourself
to-fear     .15  be afraid to do it
> f:q
f:link:or   .5   did he come or, and the rest is left out
f:neg       .45  Chinese ma, once a word for not
f:ask:what  .4   Polish czy, from a case of what
f:link:if   .3   English ask if he came
perhaps     .25  perhaps he came?
know        .2   do you know, he came?
say         .15  say, he came?
> f:cop
stand       .5   Spanish estar, from stare, to stand
sit         .5   Spanish ser, in part from sedere, to sit
f:pro:3sg   .5   Hebrew hu, he: the king, he my father
dwell       .45  English was, kin of a word for dwelling
become      .45  what has become so is so
f:dem:this  .4   Chinese shi, once this
stay        .4   he stays sick
live        .3   he lives a slave
lie-down    .3   the town lies by the river
f:dem:that  .3   the king, that my father
grow        .2   English be, kin of a word for growing
> f:have
hold        .6   Spanish tener, from tenere, to hold
take        .45  what he has taken he has
seize       .4   English have, kin of Latin capere, to seize
own         .4   to be the owner of anything at all
f:adp:along .4   Swahili kuwa na, to be with
keep        .3   what he keeps he has
receive     .2   what he has received he has
> f:opt
let         .5   English let him live
can         .35  English may, once to have the power
want        .35  I want he lives
give        .3   Russian davai, give
come        .25  come, let us eat
f:link:that .25  French qu'il vive, that he live
to-hope     .2   I hope he lives
say         .1   say he lives
> f:fut
want        .6   English will, once to want
go          .6   English going to
come        .4   Swedish kommer att, comes to
must        .35  he must die, he will die
owe         .35  English shall, once to owe
f:have      .35  French chanterai, to sing I have
become      .35  German werden, to become
f:opt       .2   the wish becomes an expectation
then        .15  then he comes
seize       .15  Hungarian fog, to seize
tomorrow    .15  tomorrow he comes
> f:done
finish      .7   Chinese le, from liao, to finish
f:have      .5   English I have eaten
already     .4   Singapore English he eat already
leave       .35  he ate left it
pass-by     .3   Chinese guo, to pass
put         .3   Japanese shimau, to put away
come        .3   French je viens de, I come from
throw       .25  Korean beorida, to throw away
f:cop       .25  English he is come
go          .2   he ate went
> f:heard
say         .7   Spanish of the Americas dizque, says that
hear        .4   I hear he died
word        .15  the word is, he died
# ---- the noun phrase -----------------------------------------------------------------------------------------------
> f:art:def
f:dem:that  .8   French le, from ille, that
f:dem:this  .4   this man, spoken of before
f:pro:3sg   .25  he, the king
> f:art:indef
one         .9   English an, once one
f:quant:other .1 another man, a man
> f:dem:this
here        .5   this man here
behold      .4   French ce, holds ecce, behold
near        .15  the near one
> f:dem:that
there       .55  that man there
behold      .25  look, the man
far         .15  the far one
> f:rel
f:dem:that  .6   English the man that came
f:ask:who   .5   English the man who came
f:ask:what  .4   English of the country: the man what came
f:ask:where .3   Swiss German wo, where
f:gen       .25  Chinese de, of and who
f:pro:3sg   .25  the man, he came
f:dem:this  .25  the man, this came
person      .15  the man, the person came
thing       .15  the jar, the thing broke
here        .15  Tok Pisin ia, here
> f:gen
f:adp:from  .6   French de, down from
property    .4   Thai khong, goods
f:adp:to    .35  French à moi, to me: mine
f:dem:that  .35  the house, that of the king
thing       .3   the king's thing: the king's
f:adp:at    .3   Irish ag, at: the house at me
f:rel       .25  the house which is the king's
f:adp:for   .2   the house for the king
hand        .15  in the hand of the king
> f:more
pass-by     .35  he is big, passes me
above       .35  above me in size
f:adp:from  .3   Hebrew min, from: big from me
defeat      .3   Swahili kushinda, to defeat
f:quant:many .3  much, against little
big         .25  big, against small
again       .25  French encore, again and yet more
f:quant:other .25 another, one more
f:adp:over  .2   over me in size
increase    .2   he is big, increases
> f:very
truly       .5   English very, once true
f:quant:many .4  Spanish muy, from multum, much
big         .35  big good
wholly      .3   he is wholly good
great       .3   great good
strong      .3   English mighty good
bad         .25  English badly needed
pain        .25  German sehr, once sore
f:more      .15  he is more than good
dead        .1   English dead tired
> f:total
f:quant:all .5   all, at the foot of the account
top         .4   Latin summa, the topmost line
head        .35  the head of the account
heap        .35  the heap of the counting stones
gather      .35  what has been gathered
whole       .3   the whole
together    .3   together, thirty measures
end         .2   the end of the count
> f:ord
f:gen       .3   the day of three
number      .3   the day, number three
f:rel       .25  the day which is three
fill        .25  Egyptian meh, to fill: what fills up three is the third
follow      .15  the day that follows two
# ---- persons -------------------------------------------------------------------------------------------------------
> f:pro:1sg
servant     .35  Japanese boku, your servant
slave       .3   Malay saya, once slave
f:pro:1pl   .25  a king says we
f:dem:this  .2   this one here
body        .2   my body, my own self
> f:pro:2sg
f:pro:2pl   .5   French vous, to one person
lord        .3   Malay tuan, lord
f:dem:that  .25  Japanese anata, once over there
f:pro:3sg   .25  Italian lei, she, to a person of rank
master      .2   my master, to a stranger
brother     .1   Indonesian saudara, brother
> f:pro:3sg
f:dem:that  .7   French il, from ille, that
f:dem:this  .35  this one came
person      .25  the person came: he came
man         .25  the man came: he came
body        .15  his body, his own self
f:pro:3pl   .15  English they, of one person
> f:pro:1pl
people      .4   Brazilian a gente, the people
person      .35  French on, from homo, a man
f:pro:1sg   .3   I, with the ending of many
f:quant:all .1   all of us
> f:pro:2pl
f:pro:2sg   .4   you, with the ending of many
people      .35  Dutch jullie, you people
f:quant:all .35  English you all
> f:pro:3pl
f:dem:that  .5   English they, once those
f:pro:3sg   .35  he, with the ending of many
people      .35  Dutch hullie, them people
f:quant:all .15  all came: they came
# ---- questions -----------------------------------------------------------------------------------------------------
> f:ask:who
person      .45  what person, worn down to its second half
f:ask:what  .2   what came? said of people
man         .15  what man
> f:ask:what
thing       .6   Italian cosa, thing
word        .15  what word
f:q         .1   the mark of questions alone
> f:ask:where
place       .5   what place, worn down to its second half
f:ask:what  .15  at what
> f:ask:when
time        .5   what time, worn down to its second half
day         .3   what day
hour        .1   what hour
> f:ask:why
cause       .45  what cause, worn down to its second half
f:ask:what  .4   Latin quid, what and why
word        .1   for what word
> f:ask:how-many
f:quant:many .45 is it many?
measure     .3   what measure
number      .3   what number
# ---- how much and how many -----------------------------------------------------------------------------------------
> f:quant:all
whole       .5   Spanish todo, from totus, whole
full        .25  the full house: all of the house
together    .25  the men together: all the men
finish      .15  they came, finished
people      .15  the people: everybody
> f:quant:many
big         .4   English much, once great
heap        .35  English heaps of bread
crowd       .35  a crowd of sheep
share       .25  English a lot of, once a share
full        .15  full of sheep
thousand    .15  English thousands of sheep
number      .15  English a number of sheep
ten-thousand .1  a word for more than anyone counts
hundred     .1   a hundred cares
herd        .1   a herd of words
strong      .1   strong rain, much rain
thick       .05  thick forest, many trees
> f:quant:few
small       .45  English a little
piece       .35  English a bit, once a bite
two         .2   English a couple of days
hand        .2   English a handful
remainder   .1   what is left is little
> f:quant:every
f:quant:all .4   all, one by one
one         .3   one by one
f:ask:who   .25  Latin quisque, holds quis, who
day         .05  day by day
> f:quant:no
f:neg       .5   English none, not one
thing       .25  French rien, from a word for thing
lack        .25  men are lacking: no men
empty       .25  empty of men
person      .15  French personne, nobody
> f:quant:other
different   .45  a different man, another man
second      .4   Old English other, the second
remainder   .25  the rest of the men
friend      .15  Russian drugoi, from a word for friend
f:dem:that  .15  that one, not this one
foreign     .1   not of ours
> f:quant:half
middle      .5   French demi, holds a word for middle
side        .4   Old English half, a side
split       .35  what is split
share       .25  one share of two
piece       .2   one piece of two
divide      .2   what is divided
`;

const ENDINGS = `
# ---- of nouns ------------------------------------------------------------------------------------------------------
> n case=nom
f:dem:this  .3   the man, this came
f:art:def   .3   the article clings to the one who acts
f:dem:that  .25  the man, that came
f:pro:3sg   .25  the man, he came
> n case=acc
take        .45  Chinese ba, to hold: he took jar broke
f:adp:to    .45  Spanish a, to
f:adp:for   .25  Persian -ra, once for the sake of
f:art:def   .15  what is known is what is acted on
> n case=erg
f:adp:by    .5   it was eaten by him: he ate it
f:adp:with  .45  the tool becomes the doer
f:gen       .35  his eating it: he ate it
f:adp:from  .3   the deed comes from the doer
f:dem:this  .2   the man, this ate it
hand        .15  eaten by the hand of the man
> n case=abs
f:art:def   .2   the article clings to what is acted on
f:dem:that  .15  the jar, that broke
> n case=gen
f:gen       .7   the linking word clings to the owner
f:adp:from  .5   the house from the king
property    .3   the king property house
f:pro:3sg   .25  Old English the king his house
f:adp:at    .2   the house at the king
> n case=dat
f:adp:to    .7   to the king, in one word
f:adp:for   .5   for the king, in one word
give        .3   he said gave the king
> n case=loc
f:adp:at    .7   in the house, in one word
inside      .4   the house inside
belly       .35  the house belly
gut         .3   Hungarian -ban, from bel, gut
place       .25  the king place: at the king's
house       .2   the king house: at the king's
> n case=abl
f:adp:from  .8   from the house, in one word
leave       .2   he came house left
hand        .15  the king hand: from the king
back        .15  the house back: away from the house
> n case=all
f:adp:to    .7   to the house, in one word
side        .3   the house side: towards the house
go          .2   he ran house went
face        .2   the house face: towards the house
> n case=ins
f:adp:with  .7   with an axe, in one word
f:adp:along .4   company first, tools after
hand        .35  the axe hand: by means of the axe
take        .3   he axe took felled tree
> n case=com
f:adp:along .7   with the king, in one word
friend      .3   the king companion: with the king
together    .3   the king together: with the king
people      .25  Estonian -ga, from a word for people
> n case=voc
f:pro:2sg   .4   king you
behold      .4   behold king
f:pro:1sg   .3   French monsieur, my lord
hail        .25  hail king
> n def=def
f:art:def   .7   the article clings to its noun
f:dem:that  .6   Romanian -ul, from ille, that
f:dem:this  .4   man this
f:pro:3sg   .3   Indonesian -nya, his and the
> n def=indef
one         .7   Persian -i, once one
f:art:indef .7   the article clings to its noun
> n num=pl
f:pro:3pl   .5   Ewe wo, they: man they, men
f:quant:many .45 man many
f:quant:all .4   man all
people      .4   smith people, smiths
crowd       .35  Seychelles Creole bann, from a word for band
herd        .15  sheep herd
heap        .15  stone heap
child       .15  the bird and its children
# ---- of verbs ------------------------------------------------------------------------------------------------------
> v tense=fut
f:fut       .7   the small word clings to its verb
f:have      .4   French chanterai, to sing I have
want        .4   to come he wants
go          .35  to eat he goes
come        .3   to eat he comes
must        .2   to eat he must
f:opt       .2   may he come: he will come
become      .2   coming he becomes
> v tense=past
f:done      .6   the small word clings to its verb
finish      .35  he ate finished
do          .35  English -ed, perhaps once did
f:cop       .3   eating he was
f:have      .3   eaten he has
come        .25  he comes from eating
yesterday   .2   he eats yesterday
then        .15  he eats then
> v tense=pres
f:cop       .35  eating he is
now         .3   he eats now
stand       .2   eating he stands
sit         .15  eating he sits
> v aspect=done
f:done      .8   the small word clings to its verb
finish      .6   Chinese le, from liao, to finish
f:have      .4   eaten he has
leave       .35  eaten he leaves it
put         .3   eaten he puts it
throw       .3   eaten he throws it
already     .3   he eats already
go          .25  Hindi jana, to go
up          .25  English eat up
> v aspect=ongoing
sit         .5   he sits eating
stand       .5   he stands eating
stay        .5   he stays eating
f:cop       .5   he is eating
lie-down    .45  he lies eating
f:adp:at    .4   English a-hunting, once on hunting
dwell       .3   he lives eating
hold        .3   Swedish hålla på, to hold on
walk        .3   Spanish andar, to walk
go          .15  he goes on eating
> v aspect=habitual
know        .35  Tok Pisin save, to know
dwell       .35  he lives eating barley
sit         .35  he sits eating barley, year after year
use         .3   English he used to eat
always      .3   he always eats barley
stay        .3   he stays eating barley
walk        .25  he walks eating barley
go          .25  he goes eating barley
love        .2   Greek philei, he loves to
again       .2   he eats barley again
> v mood=imp
f:pro:2sg   .3   eat you
come        .25  come eat
go          .25  go eat
let         .2   let eat
give        .15  give eat
f:opt       .15  may you eat
> v mood=opt
f:opt       .7   the small word clings to its verb
let         .4   let him live
want        .35  he live, I want
give        .25  give he live
come        .2   come he live
say         .15  he live, I say
> v evid=heard
f:heard     .8   the small word clings to its verb
say         .6   he died, they say
f:done      .4   Turkish -mish, he has, it seems
hear        .35  he died, I hear
> v evid=seen
see         .5   he died, I saw
behold      .25  he died, behold
eye         .2   he died, by my eyes
know        .2   he died, I know
truly       .2   he died, truly
> v evid=guessed
appear      .45  he died, it appears
think       .4   he died, I think
perhaps     .4   he died, perhaps
must        .3   English he must be old
f:fut       .3   English that will be the king now
f:adp:like  .3   like he died
> v voice=pass
f:cop       .5   he is eaten
become      .5   German werden, to become
suffer      .4   Chinese bei, to suffer
receive     .35  English he gets eaten
f:pro:3pl   .35  Kimbundu: they ate him, he was eaten
body        .35  Russian -sya, himself: he ate his body, he was eaten
fall        .25  he falls eaten
eat         .25  Hindi mar khana, to eat a beating
go          .25  Hindi jana, to go
see         .2   Chinese jian, to see
come        .2   Italian viene, comes
give        .15  Chinese gei, to give
> v voice=caus
make        .6   French faire, to make
do          .5   he does eat: he feeds
give        .45  Thai hai, to give
let         .4   he lets eat: he feeds
send        .3   he sends eat
put         .25  he puts eat
to-order    .2   Chinese ling, to order
take        .1   he takes eat
> v neg=neg
f:neg       .8   the small word clings to its verb
lack        .3   eating is lacking
leave       .3   eating he leaves
f:quant:no  .2   he eats nothing: he does not eat
refuse      .2   eating he refuses
> v nf=inf
f:adp:to    .6   English to eat
f:adp:for   .4   for eating
thing       .25  the eat thing
f:adp:at    .2   at eating
f:link:that .2   that he eat
place       .1   the eat place
> v nf=ptcp
f:rel       .5   the man who eats, in one word
f:dem:that  .4   the man, that eats
f:gen       .4   the man of eating
person      .2   the eat person
thing       .2   the eat thing
> v nf=conv
f:link:and  .4   he ate and
f:adp:at    .4   at eating
f:adp:from  .35  from eating
f:link:then .3   he ate then
f:adp:along .3   with eating
f:link:when .3   when he ate
f:link:while .3  while he ate
f:done      .3   having eaten
`;

const AFFIXES = `
> agent()
person      .6   Japanese -sha, person
man         .6   the hunt man
master      .4   the master of the oven
owner       .4   Ewe -to, owner
do          .2   the bread doer
f:rel       .2   who bakes
make        .2   the bread maker
hand        .15  a hand for the harvest
> patient()
thing       .6   Japanese tabemono, eat thing: food
f:done      .3   what is baked
f:rel       .2   which he baked
f:dem:that  .15  that baked
> instrument()
thing       .5   the dig thing
tool        .5   the dig tool
f:adp:with  .35  what one digs with
hand        .3   the hand of digging
stick       .25  the dig stick
> place()
place       .7   Japanese daidokoro, holds a word for place
house       .5   Turkish hastane, sick house
land        .4   the barley land
f:adp:at    .3   where one is at it
stand       .3   Persian -stan, a standing place
seat        .25  the seat of the judges
field       .2   the barley field
> abstract()
thing       .5   Japanese koto, thing
word        .25  the word of peace
road        .25  the way of kings
custom      .25  the custom of kings
law         .3   English kingdom, holds a word for judgement
work        .2   the work of kings
image       .2   English friendship, kin of to shape
power       .2   the power of kings
measure     .15  the measure of its length
body        .15  the body of the matter
> diminutive()
child       .7   Ewe -vi, child
small       .6   small house, in one word
son         .4   the son of an axe: a hatchet
daughter    .3   the daughter of a house: a hut
seed        .2   the seed of a stone: a pebble
egg         .1   the egg of a hill
> augmentative()
big         .6   big house, in one word
great       .4   great house, in one word
mother      .35  Thai mae nam, mother of waters: a river
father      .3   the father of axes
bull        .25  English bullfrog
horse       .2   English horse chestnut
master      .15  the master of axes
> collective()
people      .5   smith people
crowd       .5   smith crowd
f:quant:all .4   all the leaves
heap        .4   stone heap
herd        .3   a herd of slaves
together    .25  brothers together
clan        .2   the clan of smiths
house       .15  the house of smiths
> female()
woman       .7   smith woman
mother      .5   lion mother
wife        .4   smith's wife
daughter    .4   smith's daughter
lady        .3   priest lady
cow         .15  English cow elephant
> inhabitant()
person      .6   Japanese -jin, person
man         .6   English Dutchman
people      .5   river people
f:adp:from  .4   from the river
f:gen       .4   of the river
son         .35  Akkadian mar, son of the city
child       .35  child of the river
> having()
f:have      .5   having horns
f:adp:along .4   with horns
full        .4   English -ful, full
owner       .35  Hebrew baal, owner of
lord        .25  Akkadian bel, lord of
father      .25  Arabic abu, father of
f:gen       .2   of horns
person      .15  the horn person
> lacking()
f:adp:without .5 without horns
lack        .5   horns lacking
empty       .45  empty of horns
f:neg       .4   not horned
loosen      .35  English -less, kin of loose
lose        .3   horns lost
leave       .2   horns left behind
> like()
f:adp:like  .6   like a lion
body        .5   English -ly, from lic, body
same        .4   the same as a lion
image       .4   the image of a lion
face        .3   lion-faced
road        .3   English likewise, in the way of
colour      .2   Persian -gun, colour
> negative()
f:neg       .8   not good, in one word
f:adp:without .4 without good
lack        .35  good lacking
f:quant:no  .3   no good
bad         .25  badly made: not made well
> ordinal()
f:ord       .7   the small word clings to its number
f:gen       .4   of three
f:rel       .3   which is three
fill        .25  Egyptian meh, to fill
number      .2   number three
f:dem:that  .15  that three
follow      .1   following two
> make()
make        .7   Latin -ficare, to make
do          .6   Japanese suru, to do
give        .2   to give shape
put         .2   to put in order
strike      .15  Persian zadan, to strike
> apply()
put         .6   to put salt
give        .4   to give salt
strike      .2   to strike oil on it
throw       .15  to throw salt
cover       .15  to cover with gold
> become()
become      .6   to become red
go          .4   English go mad
come        .35  English come true
grow        .35  English grow old
fall        .3   English fall sick
turn        .3   English turn sour
> causative()
make        .6   French faire, to make
do          .5   to do go
give        .45  Thai hai, to give
let         .4   to let go
send        .3   to send go
put         .25  to put to sleep
to-order    .2   Chinese ling, to order
> reciprocal()
f:quant:other .5 English each other
together    .4   to strike together
friend      .35  Russian drug druga, friend friend
f:adp:along .35  to strike along with
two         .3   the two strike
body        .2   to strike their own bodies
return      .15  to strike there and back
face        .15  to strike face to face
`;

const PERSONS = ['1sg', '2sg', '3sg', '1pl', '2pl', '3pl'] as const;

const PERSON_ENDINGS: GramPath[] = PERSONS.flatMap((p) => [
  {
    from: `f:pro:${p}`,
    to: { t: 'ending', pos: 'v', when: { subj: p } },
    weight: 0.8,
    note: 'the pronoun of the one who acts clings to its verb',
  },
  {
    from: `f:pro:${p}`,
    to: { t: 'ending', pos: 'v', when: { obj: p } },
    weight: 0.6,
    note: 'the pronoun of the one acted on clings to its verb',
  },
  {
    from: `f:pro:${p}`,
    to: { t: 'ending', pos: 'n', when: { poss: p } },
    weight: 0.8,
    note: 'the pronoun of the owner clings to the thing owned',
  },
]);

export const GRAM_PATHS: readonly GramPath[] = [...paths(WORDS), ...paths(ENDINGS), ...PERSON_ENDINGS, ...paths(AFFIXES)];

const PATTERNS: Omit<Derivation, 'sources'>[] = [
  { id: 'agent', gloss: 'one who does it', label: 'AG', from: ['v', 'n'], to: 'n', common: 0.85, example: 'hunt, hunter' },
  { id: 'patient', gloss: 'what is done, what it is done to', label: 'PAT', from: ['v'], to: 'n', common: 0.6, example: 'give, gift' },
  { id: 'instrument', gloss: 'thing to do it with', label: 'INSN', from: ['v'], to: 'n', common: 0.6, example: 'cover, coverlet' },
  { id: 'place', gloss: 'place of it, place to do it', label: 'LOCN', from: ['v', 'n'], to: 'n', common: 0.6, example: 'bake, bakery' },
  { id: 'abstract', gloss: 'the doing, the being', label: 'NMLZ', from: ['v', 'adj', 'n'], to: 'n', common: 0.9, example: 'wise, wisdom' },
  { id: 'diminutive', gloss: 'small one', label: 'DIM', from: ['n'], to: 'n', common: 0.7, example: 'duck, duckling' },
  { id: 'augmentative', gloss: 'big one', label: 'AUG', from: ['n'], to: 'n', common: 0.3, example: 'Italian naso, nasone' },
  { id: 'collective', gloss: 'many of them as one', label: 'COLL', from: ['n'], to: 'n', common: 0.4, example: 'tenant, tenantry' },
  { id: 'female', gloss: 'the woman of the kind', label: 'F', from: ['n'], to: 'n', common: 0.5, example: 'lion, lioness' },
  { id: 'inhabitant', gloss: 'one who lives there', label: 'INH', from: ['n', 'name'], to: 'n', common: 0.6, example: 'London, Londoner' },
  { id: 'having', gloss: 'having it', label: 'PROP', from: ['n'], to: 'adj', common: 0.7, example: 'salt, salty' },
  { id: 'lacking', gloss: 'without it', label: 'PRIV', from: ['n'], to: 'adj', common: 0.5, example: 'child, childless' },
  { id: 'like', gloss: 'like it', label: 'SIM', from: ['n'], to: 'adj', common: 0.5, example: 'child, childish' },
  { id: 'negative', gloss: 'not so', label: 'NEG', from: ['adj'], to: 'adj', common: 0.4, example: 'clean, unclean' },
  { id: 'ordinal', gloss: 'in that place in the row', label: 'ORD', from: ['num', 'n'], to: 'adj', common: 0.8, example: 'six, sixth' },
  { id: 'make', gloss: 'to make it, to make it so', label: 'FACT', from: ['n', 'adj'], to: 'v', common: 0.6, example: 'wide, widen' },
  { id: 'apply', gloss: 'to put it on, to use it on', label: 'ORN', from: ['n'], to: 'v', common: 0.35, example: 'saddle, to saddle' },
  { id: 'become', gloss: 'to become it, to become so', label: 'INCH', from: ['adj', 'n'], to: 'v', common: 0.5, example: 'red, redden' },
  { id: 'causative', gloss: 'to make someone do it', label: 'CAUS', from: ['v'], to: 'v', common: 0.7, example: 'fall, fell' },
  { id: 'reciprocal', gloss: 'to do it to each other', label: 'RECP', from: ['v'], to: 'v', common: 0.5, example: 'Swahili pendana, love each other' },
];

/** The patterns of word formation a language may have. Their sources are the affix roads of GRAM_PATHS. */
export const DERIVATIONS: readonly Derivation[] = PATTERNS.map((p) => ({
  ...p,
  sources: GRAM_PATHS.flatMap(({ from, to, weight }): [string, number][] =>
    to.t === 'affix' && to.pattern === p.id ? [[from, weight]] : [],
  ),
}));
