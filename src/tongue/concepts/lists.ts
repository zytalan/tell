/**
 * Lists over the dictionary: words for comparing languages, words that travel with a thing, and what one can ask an old
 * villager about.
 */
import type { ConceptId } from '../../history/types.ts';

const list = (text: string): ConceptId[] => text.trim().split(/\s+/);

/** Names used by the planet and history stages for things the dictionary files under another word. */
export const ALIASES: Readonly<Record<string, ConceptId>> = {
  broad: 'wide',
  range: 'mountain',
  farming: 'field',
  herding: 'herd',
  herds: 'herd',
  pottery: 'pot',
  weaving: 'cloth',
  irrigation: 'canal',
  coinage: 'coin',
  healing: 'heal',
  ruler: 'king',
  consort: 'queen',
  general: 'commander',
};

/** Two hundred ordinary meanings that every people has a word for, after Swadesh: the yardstick for how far languages have parted. */
export const CORE: readonly ConceptId[] = list(`
  f:pro:1sg f:pro:2sg f:pro:3sg f:pro:1pl f:pro:2pl f:pro:3pl f:dem:this f:dem:that f:ask:who f:ask:what f:neg f:quant:all f:quant:many
  one two three four five big long wide thick heavy small short narrow thin
  woman man person child wife husband mother father brother sister
  fish bird dog louse snake worm wolf bear
  tree forest stick fruit seed leaf root bark flower grass rope
  skin meat blood bone fat egg horn tail feather hair head ear eye nose mouth tooth tongue foot leg knee hand wing belly neck back breast heart liver
  drink eat bite suck spit vomit blow breathe laugh weep see hear know think to-smell fear sleep live die kill fight to-hunt strike cut split pierce dig swim to-fly walk come go lie-down sit stand turn fall
  give hold rub wash pull push throw tie sew to-count say sing play flow swell
  sun moon star water rain river lake sea salt stone sand dust earth cloud fog sky wind snow ice smoke fire ash burn road mountain hill
  red green yellow white black night day year warm cold full new old good bad rotten dirty straight round sharp wet dry true near far right left name
  f:adp:at f:adp:with f:link:and f:link:if f:link:because house door path village dream
`);

/** Words that come along when a people learns a technique or buys a good, most telling first. */
export const TRAVELLING: Readonly<Record<string, readonly ConceptId[]>> = {
  farming: list('grain field sow seed plough sickle harvest'),
  herding: list('sheep milk herd wool goat cheese shepherd'),
  pottery: list('pot kiln jar bowl potter clay'),
  weaving: list('cloth loom thread weaver spin'),
  copper: list('copper smith axe metal'),
  bronze: list('bronze tin sword smith cast'),
  wheel: list('wheel cart yoke ox'),
  sail: list('sail ship oar anchor harbour'),
  horse: list('horse rider bridle ride'),
  chariot: list('chariot archer wheel horse'),
  irrigation: list('canal field irrigate well'),
  brick: list('brick wall kiln builder'),
  wine: list('wine vineyard grape cup vine'),
  dye: list('dye purple to-dye cloak'),
  glass: list('glass bead blue'),
  iron: list('iron smith sword forge'),
  coinage: list('coin silver debt price market'),
  writing: list('write tablet scribe letter seal read school'),
  camel: list('camel caravan desert'),
  aqueduct: list('canal water bridge spring'),
};

export interface Topic {
  id: string;
  /** What the player asks about: "the river". */
  title: string;
  concepts: readonly ConceptId[];
}

const topic = (id: string, title: string, concepts: string): Topic => ({ id, title, concepts: list(concepts) });

/** Things one can ask an old villager about over an evening. */
export const TOPICS: readonly Topic[] = [
  topic('river', 'the river', 'river water flow flood ford bank spring mouth deep swift fish boat drown bridge'),
  topic('sea', 'the sea', 'sea wave shore island ship sail harbour salt fish storm sailor net deep'),
  topic('mountain', 'the hills and mountains', 'mountain hill stone valley snow peak cave cold high pass goat eagle path'),
  topic('sky', 'the sky by day', 'sky sun cloud wind rain storm lightning thunder bright shadow heat snow'),
  topic('night', 'the sky at night', 'night moon star dark full-moon new-moon month sleep dream evening dawn ghost'),
  topic('year', 'the year', 'year winter summer springtime autumn season harvest feast day month old new'),
  topic('fire', 'the hearth', 'fire smoke ash burn hearth charcoal light lamp warm cook pot house'),
  topic('kitchen', 'cooking and eating', 'bread meat salt milk oil eat drink cook grind bowl knife honey beer sweet'),
  topic('body', 'the body', 'head eye ear nose mouth tooth tongue hand foot leg heart belly back blood bone'),
  topic('pain', 'sickness and healing', 'sick heal fever wound blood die herb physician pain blind weak give-birth'),
  topic('kin', 'the family', 'mother father son daughter brother sister husband wife child grandfather grandmother uncle widow'),
  topic('birth', 'birth and childhood', 'child baby beget name mother milk grow play twin young give-birth'),
  topic('marriage', 'weddings', 'marry bride husband dowry feast dance ring gift song house'),
  topic('death', 'the dead', 'die grave bury ghost soul weep bone ancestor remember underworld offering'),
  topic('house', 'the house', 'house door wall roof hearth build bed room bolt brick wood sweep'),
  topic('village', 'people of the village', 'elder neighbour smith potter shepherd farmer widow stranger guest poor rich foolish'),
  topic('field', 'the fields', 'field sow harvest plough seed grain sickle rain dry furrow thresh straw'),
  topic('garden', 'trees and plants', 'tree leaf root flower fruit seed grass vine reed forest branch thorn'),
  topic('flock', 'the flock', 'sheep goat milk wool shepherd dog wolf pasture lamb shear herd fold'),
  topic('beasts', 'wild animals', 'wolf bear lion deer fox snake eagle bird to-hunt trap skin horn'),
  topic('birds', 'birds and small creatures', 'bird eagle crow dove owl egg feather bee fly ant frog snake'),
  topic('craft', 'work with the hands', 'hand make axe hammer knife weave thread clay rope sew cloth carve'),
  topic('market', 'buying and selling', 'market buy sell price silver weigh measure debt merchant deceive gold share'),
  topic('counting', 'counting', 'one two three four five six seven eight nine ten twenty hundred to-count'),
  topic('road', 'the road', 'road go come walk far near carry stranger cart horse bridge wander'),
  topic('war', 'war', 'war enemy sword bow arrow shield wall burn kill flee captive victory peace'),
  topic('kings', 'kings and masters', 'king lord tribute law judge servant slave palace crown to-rule obey throne'),
  topic('gods', 'the gods', 'god temple pray holy sacrifice priest vow curse bless fate soul feast'),
  topic('words', 'speaking and telling', 'word say speak name story song true to-lie ask answer tongue language'),
  topic('writing', 'old writing', 'write stone sign read letter scribe tablet inscription erase old forget remember'),
  topic('heart', 'the heart', 'love fear anger joy grief shame weep laugh hope envy heart brave'),
  topic('colours', 'colours and looks', 'white black red green blue yellow big small long round beautiful old'),
];
