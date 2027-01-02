/**
 * What is known about places that stories of the Buddha's time name. `facts` come from excavations, the land itself and
 * early texts; `told` from later commentaries and Jataka tales, which like to enlarge. Sources are in history/period-guide.md.
 * Burmese names that are also everyday words are listed only with "country" or "city" after them.
 * `cool` places have the trees of a cool climate, which the general guide excludes.
 * @typedef {{ name: string, kind: 'site' | 'city' | 'country', names: string[], facts: string[], told?: string[], cool?: boolean }} KnownPlace
 * @type {KnownPlace[]}
 */
export const PLACES = [
  { name: 'Rajagaha', kind: 'city', names: ['Rajagaha', 'Rajagriha', 'Rajgir', 'Giribbaja', 'ရာဇဂြိုဟ်', 'ရာဇဂြိုလ်', 'ရာဇဂြိုဟ'],
    facts: ['Capital of Magadha. The old city lies in a valley ringed by five steep rocky hills about 200 to 300 m high, with a few passes as gateways.', 'A low, very thick wall of massive undressed stones runs along the crests of the hills, not as a tall ring around the houses.', 'The hills are in view behind the houses on every side. Hot springs rise at their foot. Parks and mango groves lie outside the gates.'],
    told: ['Thirty-two large gates and sixty-four small ones. A newer town stood at the foot of the hills.'] },
  { name: 'Savatthi', kind: 'city', names: ['Savatthi', 'Sravasti', 'Shravasti', 'သာဝတ္ထိ', 'သာဝတ္တိ'],
    facts: ['Capital of Kosala on a flat green plain, without hills. The river Aciravati runs along its north side.', 'The town is crescent-shaped, about 5 km around, closed by an earth rampart with many openings. An earth bank of that age is likely, the ruins seen today are later.', 'The Jetavana park lies a short walk outside on the south, the Pubbarama park outside the east gate.'],
    told: ['A fishing village of many families outside a gate.'] },
  { name: 'Vesali', kind: 'city', names: ['Vesali', 'Vaishali', 'ဝေသာလီ'],
    facts: ['Capital of the Licchavis, ruled by an assembly and not by one king, so an assembly hall is its chief building.', 'Flat, wet plain north of the Ganges, rich in gardens, mango groves and lotus ponds. No hills and no stone.', 'The Great Wood begins outside the town.'],
    told: ['Three walls, one within the other, each with gates and watchtowers.'] },
  { name: 'Baranasi', kind: 'city', names: ['Baranasi', 'Varanasi', 'Benares', 'Banaras', 'ဗာရာဏသီ'],
    facts: ['Capital of Kasi on the high west bank of the broad Ganges, where the small river Varana joins it. The opposite bank is low, sandy and empty.', 'The bank is earth, with boats and landing places. The stone steps and temples seen today are many centuries later.', 'Known for fine cloth. The deer park of Isipatana lies about 10 km north.'],
    told: ['The usual royal city of Jataka tales.'] },
  { name: 'Kosambi', kind: 'city', names: ['Kosambi', 'Kaushambi', 'ကောသမ္ဗီ'],
    facts: ['Capital of the Vamsas on the north bank of the Yamuna, on a plain.', 'A very high earth rampart, about 10 m, with bastions, a deep moat and gates on the land sides. Its age is disputed.', 'The Ghositarama monastery stood near the river by the eastern gate. Groves of simsapa trees lie near the city.'] },
  { name: 'Saketa', kind: 'city', names: ['Saketa', 'Ayodhya', 'Ayojjha', 'သာကေတ', 'အယုဇ္ဈ'],
    facts: ['Large town of Kosala on a river plain, on the road between Savatthi and the south. A broad river on the way to Savatthi is crossed by boat.', 'Parks and a deer wood lie near it.'] },
  { name: 'Campa', kind: 'city', names: ['Campa', 'Champa', 'Champapuri', 'စမ္ပာ'],
    facts: ['Capital of Anga, where the river Campa meets the Ganges. A trading town with boats at the bank.', 'An earth wall with a deep moat.', 'Gaggara\'s lotus lake lies near the town, with a grove of champak trees on its banks, where wandering teachers stay.'] },
  { name: 'Mithila', kind: 'city', names: ['Mithila', 'မိထိလာ'],
    facts: ['Capital of Videha on the flat plain below the Himalaya, with ponds and mango groves. Its site is not known.'],
    told: ['A wide city with four gates and a market town before each of them.'] },
  { name: 'Kapilavatthu', kind: 'city', names: ['Kapilavatthu', 'Kapilavastu', 'ကပိလဝတ်', 'ကပိလဝတ္ထု'],
    facts: ['Home town of the Sakyans on the flat plain below the Himalaya, whose snow peaks can show far in the north on a clear day. Rice fields all around.', 'A modest, well-ordered town with straight streets, closed at first by a timber palisade, later by a clay rampart, with a moat and gates. A river runs beside it.', 'An assembly hall, the Nigrodha park with banyans outside, and sal forest to the north.'],
    told: ['The Rohini river nearby is the border with the Koliyans. Walls of eighteen cubits.'] },
  { name: 'Kusinara', kind: 'city', names: ['Kusinara', 'Kushinagar', 'Kusinagara', 'ကုသိနာရုံ', 'ကုသိနာရာ'],
    facts: ['A small, out-of-the-way town of the Mallas, with houses of wattle and daub in the midst of forest, not a grand city. It has a meeting hall.', 'The sal grove of Upavattana lies outside, beyond the Hirannavati river.', 'The Makutabandhana shrine, the cremation site, lies east of the town.'] },
  { name: 'Pava', kind: 'city', names: ['Pava', 'ပါဝါပြည်', 'ပါဝါမြို့'],
    facts: ['A town of the Mallas near Kusinara, with a new meeting hall and the mango grove of Cunda the smith. Plain with fields and forest.'] },
  { name: 'Takkasila', kind: 'city', cool: true, names: ['Takkasila', 'Taxila', 'Takshashila', 'တက္ကသီလာ', 'တက္ကသိုလ်ပြည်', 'တက္ကသိုလ်မြို့'],
    facts: ['Capital of Gandhara in the far north-west, in a dry, stony valley between bare hills, with cooler weather than the Ganges plain.', 'Narrow, crooked streets between houses of rough stone, with small courtyards.'],
    told: ['Pupils live in the houses of famous teachers. The road there leads through forest with robbers.'] },
  { name: 'Ujjeni', kind: 'city', names: ['Ujjeni', 'Ujjain', 'Ujjayini', 'ဥဇ္ဇေနီ'],
    facts: ['Capital of Avanti on the open, dark-soiled plateau south-west of the Ganges plain, on the river Sipra.', 'A huge clay rampart, about 12 m high, strengthened with timber against the river, and a wide water-filled moat on the other sides.'] },
  { name: 'Madhura', kind: 'city', names: ['Madhura', 'Mathura', 'မဓုရာ', 'မထုရာ'],
    facts: ['Capital of Surasena on the Yamuna, in dry, dusty country with thorn scrub. Houses of mud.', 'The Gunda grove near it is a resting place for monks.'] },
  { name: 'Pataligama', kind: 'city', names: ['Pataligama', 'Pataliputta', 'Pataliputra', 'ပါဋလိဂါမ', 'ပါဋလိပုတ်'],
    facts: ['In the Buddha\'s life only a village on the south bank of the Ganges with a large rest house and a ferry. Ministers of Magadha were building a fort there.', 'The great capital with a timber palisade came after his time.'] },
  { name: 'Indapatta', kind: 'city', names: ['Indapatta', 'Indraprastha', 'ဣန္ဒပတ္တ'],
    facts: ['City of the Kurus on the Yamuna, in flat, dry country at the site of Delhi.'], told: ['A wide royal city of Jataka tales.'] },
  { name: 'Dantapura', kind: 'city', names: ['Dantapura', 'ဒန္တပူရ', 'ဒန္တပုရ'],
    facts: ['Capital of Kalinga near the east coast, in green, hot and humid country with palms, rivers and the sea not far.'] },

  { name: 'Jetavana', kind: 'site', names: ['Jetavana', 'Jeta Grove', "Jeta's Grove", 'ဇေတဝန်'],
    facts: ['Monastery park on flat land a short walk south of Savatthi: an old grove with open ground between huts, halls, walking paths, wells and a bathing pond, inside a fence or wall with a gateway.', 'The brick ruins seen today are centuries later.'],
    told: ['A room above the gateway, and the Ananda bodhi tree near it.'] },
  { name: 'Pubbarama', kind: 'site', names: ['Pubbarama', 'ပုဗ္ဗာရုံ'],
    facts: ['Monastery park outside the east gate of Savatthi, with one large building of two storeys given by Visakha, in timber and plaster.'] },
  { name: 'Veluvana', kind: 'site', names: ['Veluvana', 'Venuvana', 'Bamboo Grove', 'ဝေဠုဝန်'],
    facts: ['Royal bamboo park near Rajagaha, calm and shady, with open places between tall bamboo clumps, a pond, simple huts and squirrels that are fed there. The hills of Rajagaha rise behind it.'],
    told: ['A high wall with a gateway and towers around it.'] },
  { name: 'Gijjhakuta', kind: 'site', names: ['Gijjhakuta', 'Gridhrakuta', 'Vulture Peak', "Vulture's Peak", 'ဂိဇ္ဈကုဋ်', 'ဂိဇ္ဈကုဠ်'],
    facts: ['Rocky hill beside Rajagaha with a steep stony path, large overhanging boulders, shallow caves and a small level place near the top. Dry scrub on the slopes, and a wide view over the forested valley and the other hills.', 'The mango grove of Jivaka lies between the hill and the city.'] },
  { name: 'Isipatana', kind: 'site', names: ['Isipatana', 'Sarnath', 'Migadaya', 'Deer Park', 'ဣသိပတန', 'မိဂဒါဝုန်', 'မိဂဒါဝန်'],
    facts: ['Deer park on flat land about 10 km north of Baranasi: open woodland with grass, old trees and tame deer, and a few leaf huts of hermits. The stupas and pillar came later.'] },
  { name: 'Uruvela', kind: 'site', names: ['Uruvela', 'Bodh Gaya', 'Bodhgaya', 'Buddhagaya', 'Neranjara', 'ဥရုဝေလ', 'ဗုဒ္ဓဂယာ', 'နေရဉ္ဇရာ'],
    facts: ['Quiet country on the river Neranjara, which is wide, shallow and clear, with broad banks of pale sand, a good ford, a pleasant grove and a farming village near.', 'The Bodhi tree, an old pipal, stands free in the grove, with a goatherds\' banyan not far. No temple, no stone seat with carving. Low rocky hills lie across the river.'] },
  { name: 'Lumbini', kind: 'site', names: ['Lumbini', 'လုမ္ဗိနီ'],
    facts: ['Garden grove of flowering sal trees on the flat plain between Kapilavatthu and Devadaha, with a bathing pond. An early wooden railing around a tree was found there. Pillar and temple are later.'] },
  { name: 'Nalanda', kind: 'site', names: ['Nalanda', 'နာလန္ဒာ'],
    facts: ['In the Buddha\'s life a prosperous town on the plain north of Rajagaha, with Pavarika\'s mango grove. The great brick university came about a thousand years later.'] },
  { name: 'Mahavana, the Great Wood', kind: 'site', names: ['Mahavana', 'Great Wood', 'Kutagarasala', 'မဟာဝုန်', 'ကူဋာဂါရ'],
    facts: ['Near Vesali: a large old forest that begins at the town and has a hall with a peaked roof for the monks. A wood of the same name lies near Kapilavatthu, wild up to the mountains.'] },
  { name: 'Devadaha', kind: 'city', names: ['Devadaha', 'ဒေဝဒဟ'],
    facts: ['Small country town on the plain below the Himalaya, east of Lumbini, among rice fields and sal forest.'] },
  { name: 'Himavanta', kind: 'site', cool: true, names: ['Himavanta', 'Himava', 'Himalaya', 'Himalayas', 'ဟိမဝန္တာ'],
    facts: ['The Himalaya: forested foothills, deep valleys with cold clear streams, and snow peaks behind. Pines and other trees of a cool climate do belong here. Hermits live in leaf huts near water.'],
    told: ['Seven great lakes, with lotuses and wild elephants.'] },

  { name: 'Magadha', kind: 'country', names: ['Magadha', 'မဂဓ'], facts: ['Kingdom south of the Ganges: rice plain with single rocky hills and dry forest. Capital Rajagaha.'] },
  { name: 'Kosala', kind: 'country', names: ['Kosala', 'ကောသလ'], facts: ['Kingdom north of the Ganges: flat, fertile river plain with villages, groves and sal forest. Capital Savatthi.'] },
  { name: 'Kasi', kind: 'country', names: ['Kasi', 'ကာသိတိုင်း', 'ကာသိကတိုင်း'], facts: ['Rich country on the middle Ganges. Capital Baranasi.'] },
  { name: 'Anga', kind: 'country', names: ['Anga', 'အင်္ဂတိုင်း'], facts: ['Country on the lower Ganges, east of Magadha. Capital Campa.'] },
  { name: 'Vajji', kind: 'country', names: ['Vajji', 'Vajjian', 'Licchavi', 'Licchavis', 'ဝဇ္ဇီ', 'လိစ္ဆဝီ'], facts: ['League of clans on the wet plain north of the Ganges, ruled by assemblies. Chief town Vesali.'] },
  { name: 'Videha', kind: 'country', names: ['Videha', 'ဝိဒေဟ'], facts: ['Country on the plain below the Himalaya. Capital Mithila.'] },
  { name: 'Malla', kind: 'country', names: ['Malla', 'Mallas', 'မလ္လတိုင်း', 'မလ္လာမင်း', 'မလ္လမင်း'], facts: ['Small clan country with much sal forest and small towns, Kusinara and Pava, each with a meeting hall.'] },
  { name: 'Ceti', kind: 'country', names: ['Ceti', 'Cedi', 'Chedi', 'စေတတိုင်း', 'စေတိယတိုင်း'], facts: ['Country south of the Yamuna, with dry, hilly forest.'] },
  { name: 'Vamsa', kind: 'country', names: ['Vatsa', 'Vamsas', 'ဝံသတိုင်း'], facts: ['Country where Yamuna and Ganges meet. Capital Kosambi.'] },
  { name: 'Kuru', kind: 'country', names: ['Kuru', 'Kurus', 'ကုရုတိုင်း'], facts: ['Flat, rather dry farm and pasture land on the upper Yamuna. City Indapatta.'] },
  { name: 'Pancala', kind: 'country', names: ['Pancala', 'Panchala', 'ပဉ္စာလ', 'ပဉ္စလရာဇ်'], facts: ['Fertile plain on the upper Ganges. Capital Kampilla.'] },
  { name: 'Surasena', kind: 'country', names: ['Surasena', 'သူရသေန'], facts: ['Dry country on the Yamuna. Capital Madhura.'] },
  { name: 'Maccha', kind: 'country', names: ['Maccha', 'Matsya', 'မစ္ဆတိုင်း'], facts: ['Dry, rocky country west of the Yamuna, with thorn scrub.'] },
  { name: 'Assaka', kind: 'country', names: ['Assaka', 'Asmaka', 'အဿက'], facts: ['Country far in the south on the river Godhavari, on a dry plateau. Capital Potana.'] },
  { name: 'Avanti', kind: 'country', names: ['Avanti', 'အဝန္တိ'], facts: ['Open plateau with dark soil south-west of the Ganges plain. Capital Ujjeni.'] },
  { name: 'Gandhara', kind: 'country', cool: true, names: ['Gandhara', 'ဂန္ဓာရ'], facts: ['Valleys between dry, stony mountains in the far north-west, cold in winter. Capital Takkasila.'] },
  { name: 'Kamboja', kind: 'country', cool: true, names: ['Kamboja', 'ကမ္ဗောဇ'], facts: ['Mountain country beyond Gandhara, known for horses.'] },
  { name: 'Kalinga', kind: 'country', names: ['Kalinga', 'ကာလိင်္ဂ', 'ကလိင်္ဂ'], facts: ['Hot, green country on the east coast. Capital Dantapura.'] },
];

const KINDS = ['site', 'city', 'country'];
const plain = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/’/g, "'").replace(/ဉ(?!္)/g, 'ဥ');
const latin = name => /[a-z]/i.test(name);

/** The listed places that a text names, in Pali, English or Burmese: single sites first, then cities, then countries. @param {string} [text] */
export function placesIn(text = '') {
  const inside = plain(text);
  return PLACES.filter(({ names }) => names.map(plain).some(name => latin(name) ? new RegExp(`(?<!\\p{L})${name}(?!\\p{L})`, 'u').test(inside) : inside.includes(name)))
    .sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}
