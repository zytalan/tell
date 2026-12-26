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
  /** What one asks for first, and what there is something to tell about. */
  concepts: readonly ConceptId[];
  /** The rest of the list: one points, they say it, one writes it down. */
  more: readonly ConceptId[];
}

const topic = (id: string, title: string, concepts: string, more: string): Topic => ({ id, title, concepts: list(concepts), more: list(more) });

/** Things one can ask an old villager about over an evening. */
export const TOPICS: readonly Topic[] = [
  topic('river', 'the river', 'river water flow flood ford bank spring mouth deep swift fish boat drown bridge',
    'stream lake pool marsh river-mouth mud canal ditch dam well raft oar to-row swim cross sink pour drop wet wash clean fisherman to-fish hook net reed frog shell'),
  topic('sea', 'the sea', 'sea wave shore island ship sail harbour salt fish storm sailor net deep',
    'gulf strait cape sand cliff raft oar to-row to-sail anchor sink whale shell pearl fisherman to-fish hook wet drop blow freeze fog north south east west far'),
  topic('mountain', 'the hills and mountains', 'mountain hill stone valley snow peak cave cold high pass goat eagle path',
    'cliff plain plateau rock volcano top bottom side edge pit go-up go-down narrow wide low difficult stream pine cedar jackal vulture mine flint wind steppe desert wilderness'),
  topic('sky', 'the sky by day', 'sky sun cloud wind rain storm lightning thunder bright shadow heat snow',
    'darkness fog dew rainbow ice frost hailstone north south east west shine blow to-rain freeze hot wet dry morning noon above blue drop'),
  topic('night', 'the sky at night', 'night moon star dark full-moon new-moon month sleep dream evening dawn ghost',
    'darkness morning noon comet wandering-star eclipse halo shine to-dream bed lie-down wake rest quiet lamp fear to-fear owl jackal alone'),
  topic('year', 'the year', 'year winter summer springtime autumn season harvest feast day month old new',
    'time new-year rainy-season age moment today yesterday tomorrow now then always never often sometimes again still already not-yet long-ago first last begin end hot cold'),
  topic('fire', 'the hearth', 'fire smoke ash burn hearth charcoal light lamp warm cook pot house',
    'flame ember torch kindle burn-down melt quench oven kiln blow hot dry black roast bake boil to-smell throat danger'),
  topic('kitchen', 'cooking and eating', 'bread meat salt milk oil eat drink cook grind bowl knife honey beer sweet',
    'food dough porridge broth fat butter cake meal provisions hunger hungry thirst thirsty sated drunk swallow feed boil bake roast knead strain brew raw fresh rotten sour bitter hot jug cup cauldron quern sieve onion garlic fill pour mix'),
  topic('body', 'the body', 'head eye ear nose mouth tooth tongue hand foot leg heart belly back blood bone',
    'body flesh hair face forehead tear lip beard jaw neck throat shoulder arm elbow finger fingernail breast chest navel rib buttocks thigh knee heel liver lung gut spittle sweat breath sit stand lie-down right left'),
  topic('pain', 'sickness and healing', 'sick heal fever wound blood die herb physician pain blind weak give-birth',
    'sickness plague to-hurt sore scar leprosy cough vomit health medicine poison deaf lame tired strong healthy breathe spit sweat bite suck break suffer death'),
  topic('kin', 'the family', 'mother father son daughter brother sister husband wife child grandfather grandmother uncle widow',
    'elder-brother younger-brother orphan grandchild mothers-brother aunt cousin nephew father-in-law mother-in-law son-in-law daughter-in-law descendant family clan generation household old-man old-woman man woman person inherit'),
  topic('birth', 'birth and childhood', 'child baby beget name mother milk grow play twin young give-birth',
    'life live living be-born pregnant suckle womb navel boy girl breast suck kiss embrace small carry learn run fall sleep midwife'),
  topic('marriage', 'weddings', 'marry bride husband dowry feast dance ring gift song house',
    'marriage divorce bride-price young-man maiden beautiful to-love beloved promise oath swear sing drum flute bracelet necklace garment veil perfume invite greet household meal drunk family'),
  topic('death', 'the dead', 'die grave bury ghost soul weep bone ancestor remember underworld offering',
    'life death dead corpse funeral tomb coffin mourn wake old-age last eternal lament darkness sad alone dust farewell woe leave stay'),
  topic('house', 'the house', 'house door wall roof hearth build bed room bolt brick wood sweep',
    'home household threshold window floor foundation pillar beam stairs oven seat table box broom storehouse hut tent tower gate plaster open close enter go-out clean dirty inside outside above below corner dwell stay repair'),
  topic('village', 'people of the village', 'elder neighbour smith potter shepherd farmer widow stranger guest poor rich foolish',
    'person man woman people boy girl friend crowd old-man old-woman master beggar hero carpenter weaver baker brewer builder hunter fisherman midwife worker wise mad lazy generous greedy proud clever quarrel greet help town'),
  topic('field', 'the fields', 'field sow harvest plough seed grain sickle rain dry furrow thresh straw',
    'garden vineyard to-plough hoe yoke to-plant reap threshing-floor winnow chaff sheaf ear-of-grain ripe fertile barren irrigate dig earth ground wet boundary boundary-stone owner acre straight work to-work'),
  topic('garden', 'trees and plants', 'tree leaf root flower fruit seed grass vine reed forest branch thorn',
    'garden vineyard trunk bark bush oak pine cedar birch willow palm date olive fig apple pomegranate nut grape flax onion garlic lotus spice resin bloom wither ripe to-plant sweet bitter'),
  topic('flock', 'the flock', 'sheep goat milk wool shepherd dog wolf pasture lamb shear herd fold',
    'cattle fodder to-herd to-milk whip tame fur hide tail hoof to-lead follow gather feed jackal boar spotted butter cheese lose find grass call'),
  topic('yard', 'the beasts of the yard', 'cow ox bull calf pig donkey horse ram ewe kid hen goose',
    'beast cattle mule camel tame tail wing claw hoof nest egg feed fodder cat mouse dung yoke ride load bite slaughter fattened strong loud'),
  topic('store', 'the storeroom', 'barley wheat millet rice flour bean oil wine jar basket sack cheese',
    'grape olive fig date apple onion garlic sesame honey bag jug cauldron box bundle bucket handle storehouse granary fill full empty piece heap keep put remainder fresh rotten'),
  topic('metal', 'metals and weights', 'copper bronze tin iron gold silver lead pound ounce cubit heavy timber',
    'metal ore mine flint gem ivory glass blade nail bellows kiln forge cast coin ingot weight scales to-measure pace acre lightweight hard soft sharp shine melt smith'),
  topic('beasts', 'wild animals', 'wolf bear lion deer fox snake eagle bird to-hunt trap skin horn',
    'beast jackal wild-bull boar hare elephant crocodile monkey scorpion claw hoof hide fur tail nest hunt hunter prey shoot footprint run to-hide to-fear wild bite to-tear seize catch'),
  topic('birds', 'birds and small creatures', 'bird eagle crow dove owl egg feather bee fly ant frog snake',
    'vulture swallow-bird wing claw nest mouse scorpion shell worm louse spider butterfly locust to-fly sing small fall'),
  topic('craft', 'work with the hands', 'hand make axe hammer knife weave thread clay rope sew cloth carve',
    'tool craft work to-work workshop saw chisel blade nail bellows kiln mould knot stick forge cast paint carpenter builder do cut split join bend to-fold spread press rub tie loosen repair spin needle spindle loom to-dye leather wash bundle'),
  topic('market', 'buying and selling', 'market buy sell price silver weigh measure debt merchant deceive gold share',
    'trade goods exchange cheap expensive pay wage hire owe lend borrow interest pledge profit loss remainder ration partner to-measure weight scales coin give take bring send receive give-back deliver need lack choose thing own'),
  topic('counting', 'counting', 'one two three four five six seven eight nine ten twenty hundred to-count',
    'eleven twelve thirty forty fifty sixty thousand first second third last pair third-part fourth-part tenth-part once divide gather piece number'),
  topic('road', 'the road', 'road go come walk far near carry stranger cart horse bridge wander',
    'crossroads journey to-travel traveller guide caravan wheel bridle ride load camel mule depart arrive return enter go-out go-up go-down run hasten cross pass-by follow to-lead turn approach rest left right straight here there long short'),
  topic('war', 'war', 'war enemy sword bow arrow shield wall burn kill flee captive victory peace',
    'battle fight army soldier commander troop guard to-guard ally conquer defeat siege plunder booty raid hostage fort camp weapon spear sling helmet armour chariot standard spy march attack surrender archer shoot to-wound hero strike destroy'),
  topic('kings', 'kings and masters', 'king lord tribute law judge servant slave palace crown to-rule obey throne',
    'queen prince chief governor official council kingdom province tribe reign power order to-order tax forced-labour treaty rebel rebellion glory overseer messenger custom to-judge punish fine prison free just cruel lawsuit accuse witness crime guilty innocent'),
  topic('gods', 'the gods', 'god temple pray holy sacrifice priest vow curse bless fate soul feast',
    'goddess shrine altar priestess prophet image worship prayer to-sacrifice incense procession rite pure sin to-curse omen demon giant dragon magic spell anoint splendour eternal bow-down kneel thank give'),
  topic('words', 'speaking and telling', 'word say speak name story song true to-lie ask answer tongue language',
    'tell voice request call to-name shout be-silent promise greet thank praise blame mock insult quarrel to-quarrel advice warn forbid let lie news message proverb riddle yes nay hear understand truth mistake loud quiet'),
  topic('writing', 'old writing', 'write stone sign read letter scribe tablet inscription erase old forget remember',
    'writing scroll pen ink copy archive school pupil list seal to-seal teacher teach learn line engrave know think false same different flat-stone sherd message send clay show'),
  topic('heart', 'the heart', 'love fear anger joy grief shame weep laugh hope envy heart brave',
    'to-love beloved hate angry to-fear rejoice glad sad to-hope desire want pity trust comfort worry despise suffer kiss wise mad cowardly cruel gentle just generous proud loyal mind think believe know see look hear'),
  topic('colours', 'colours and looks', 'white black red green blue yellow big small long round beautiful old',
    'colour brown grey purple spotted great short tall low wide narrow thick thin lightweight full empty hot wet hard soft sharp flat straight crooked strong ugly clean dirty same different good bad whole'),
];

/**
 * What becomes of the words for the things of the towns among people who know them only from stories, or from what lies in
 * the ground: the kings who built those walls were giants, and what they wrote on are flat stones. These are steps that
 * nobody takes as long as there are kings, so they do not stand with the ordinary drift of meanings. Read `king: giant 4`
 * as four times as likely as a step marked 1.
 */
export const RELICS: Readonly<Record<ConceptId, readonly (readonly [to: ConceptId, weight: number])[]>> = relics(`
  king: giant 4, ghost 1, god 1, hero 1
  queen: goddess 2, old-woman 1
  prince: hero 2, young-man 1
  official: thief 1, wolf 1
  throne: rock 2, seat 1
  crown: halo 2, horn 1
  palace: ruin 2, mound 2, cave 2
  kingdom: underworld 2, wilderness 1, world 1
  province: valley 1, plain 1
  reign: sleep 1, rest 1
  dynasty: moment 1, age 2
  tribute: loss 2, sacrifice 1
  tax: plague 2, famine 1, loss 1
  forced-labour: pain 2, work 1
  treaty: knot 2
  vassal: orphan 1, servant 1
  rebel: robber 2, fugitive 1
  rebellion: quarrel 2, disaster 1
  town: ruin 3, mound 3
  tower: pillar 2, peak 1, cliff 1
  gate: pass 2, crossroads 1
  street: valley 2, pass 1
  stairs: cliff 2
  storehouse: cave 2, mound 1
  slave: orphan 1, stranger 1, captive 1
  overseer: demon 1, giant 1
  seal: bead 2, scar 1, footprint 1
  table: flat-stone 2, altar 1
  temple: cave 2, ruin 2, shrine 1
  priestess: old-woman 1, sorcerer 1
  army: locust 3, crowd 1
  soldier: ghost 2, robber 1
  commander: demon 1, giant 1
  troop: herd 2
  siege: famine 2, winter 1
  standard: stick 1, omen 1
  battering-ram: boar 1
  march: wander 1
  market: assembly 2, crossroads 1
  merchant: stranger 2, ghost 1, thief 1
  interpreter: messenger 1
  scales: fate 2
  wage: gift 1
  pound: stone 2
  coin: bead 2, shell 2
  incense: smoke 2
  profit: booty 1, fruit 2
  law: custom 2, story 1
  judge: ghost 1, old-man 1
  lawsuit: quarrel 2
  prison: pit 2, cave 1
  fine: loss 1
  tablet: flat-stone 5, brick 1
  writing: footprint 2, line 1, scar 1
  write: carve 1, to-wound 1, paint 1
  read: prophesy 2, to-dream 1, look 1
  letter: leaf 2, omen 1
  scroll: bark 2, snake 1
  pen: thorn 2, reed 1
  ink: blood 1, charcoal 2, mud 1
  scribe: sorcerer 3, diviner 2, spider 1
  archive: cave 1, mound 1
  school: pain 1
  pupil: boy 1
  list: line 1, story 1
  inscription: line 1, scar 1, flat-stone 2
  stela: rock 1, giant 1, pillar 1
  glass: ice 3, dew 1, obsidian 1
  aqueduct: rainbow 3, ruin 2, bridge 1
  canal: valley 2, pit 1
  dam: mound 1, cliff 1
  chariot: thunder 2, cart 1
  brick: flat-stone 2
`);

function relics(text: string): Record<ConceptId, [ConceptId, number][]> {
  const out: Record<ConceptId, [ConceptId, number][]> = {};
  for (const line of text.trim().split('\n')) {
    const [from, to] = line.trim().split(': ');
    out[from!] = to!.split(', ').map((x) => [x.split(' ')[0]!, Number(x.split(' ')[1])]);
  }
  return out;
}
