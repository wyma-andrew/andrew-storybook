# Period guide

Covers: `lib/production-3d/period-guide.js`, `period-places.js` and the places that use it (`space-designer.mjs`, `prompts.js`, `place-views.js`, `PERIOD_RULE` in the production route), and the life of a place (`Scene.life`, `LIFE_RULE`, `lifeText`).

## 2027-01-02 — Period knowledge as background, never as an order

A trial in Flow compared three shots with and without period facts in the prompt (one picture each, so chance is not excluded). With them the market sold mangoes, jujube, gourds and grain instead of potatoes, and the city wall became rough stone instead of brick. The wall still looked like a European castle, because its battlements are drawn in the 3D. One picture with the facts also mixed up two people and two roof materials.

**The user's decision:** the references, above all the characters, must not be influenced. The guide only helps the AI to fill in what nothing else decides.

- **Order:** references, then the story and the 3D, then the guide. Every text that carries it says so.
- **Nothing about people** is in any prompt from this guide. Asset extraction already has its own rules for clothes and appearance (`lib/prompts/buddha-character.ts`), before a reference image exists.
- **The 3D designer** gets `periodBackground`, because the form of walls and houses is decided there. A wall with a plain name ("Rough stone wall") is drawn without battlements.
- **Flow shot and location photo prompts** get at most three facts, chosen by code from what is in view: fortification, buildings, food, vessels. Facts about buildings are left out when a sheet, a master image or the first photo is attached. Plants were added the same day, see below.
- **`Production.period`** comes from the asset extraction: `buddha-time` or `other`, which has no guide. Older projects count as `buddha-time`. One guide per period, in `PERIODS`.

Rejected: the whole guide in every prompt (long prompts, and facts that do not concern the shot), and wording that lets the facts decide ("These facts decide materials"), which the trial used.

**Accepted consequences**

- Softer wording may help less than in the trial. It has not been tried in Flow, and no place has been designed by the AI with the guide yet.
- Saved 3D places keep their battlements until they are built again.
- A story that mixes two times has one period. The texts say that the story wins for a part set in another time.

## 2027-01-02 — The life of a place, and a guide for later stories

The user: a city must feel alive, a palace too, and a forsaken place must feel forsaken. Shots showed only the two or three listed characters, because every prompt ended with "Do not add extra people". Three prompts written by hand were tried in Flow (city, the Buddha in the street, empty forest), and the user chose to build it in.

- **`Scene.life`** is free text by the AI that plans the scenes, and a person can edit it. It names other people, animals and mood for the whole scene, so its shots agree. What it says is the director's choice; the rule only explains the field.
- **Prose, not 3D figures and not structured fields,** as in Stories (`history/ambient-population.md`). The same background person does not stand in the same spot in every shot.
- **The prompt** keeps background people apart from the characters: other faces and clothes, behind them, never looking into the lens. Each character still appears once.
- **"Nobody else is there."** at the start marks an empty place. The sentences about background people are then left out, because naming people would put some in the picture.
- **Without `life`** a prompt is as before. Saved scenes have none until someone writes it or the scenes are planned again.
- **The guide was widened on purpose** beyond the faults seen, so later stories need no new round: village, palace, monastery, interior, nature, river, travel, cremation place, night, war and weather. `design` notes go to the 3D designer, `life` notes to the scene planner, and `facts` to image prompts, still three at most.
- **`crowd`** is the only text about clothes, and only for people without a reference. In the trial a background woman wore a sewn blouse.
- **Plants** are a fact when three or more trees are in view. In the trial the forest had European oaks.

Not tried in Flow: the wording the app now writes. Not run: a scene plan with `life` by the AI.

## 2027-01-02 — Knowledge about the real places a story names

The user's idea: stories of the Buddha's time use few countries, so keep compact knowledge about each and let the AI read only the one the script names. With the general guide alone, Rajagaha and Savatthi would look alike.

- **`PLACES` in `period-places.js`** has 18 cities and towns, 10 single sites and 18 countries. Cities and sites carry the detail, because they differ most.
- **Code finds the names** in Pali, Sanskrit, modern and Burmese spelling. Names that are also Burmese words (power, university, English) count only with "country" or "city" after them. An unlisted place uses the general guide.
- **The designer** gets the place it builds, or, when its name and description name no city or site, those of the story. **The scene planner** gets those of the story. At most four. Flow prompts get none, because the 3D already holds the layout.
- **Background only,** like the guide: the story wins, it says nothing about people, and it counts only where the scene is at or near that place.
- **`told`** holds what only commentaries and Jataka tales say, which enlarge cities. The AI sees it marked as later tales.
- **Tales of an earlier life** use the land of the place with buildings of the Buddha's time, since nothing older is known.
- **`cool` places** (Himavanta, the north-west) leave out the fact about tropical plants.

Rejected: giving it to the asset extraction, which also describes the characters, and all places at once.

Not run: a design by the AI with this knowledge.

### Places: how sure

- Excavation or several sources: Rajagaha's hills and wall [3], Savatthi's crescent rampart and river [18], the later date of its rampart [19], Kosambi's rampart and gates, with its age disputed [20], Kapilavatthu's palisade, moat and grid, if Tilaurakot is the place [21], Ujjeni's rampart, moat and timber [2], Campa's wall, moat and lake [22], Takkasila's lanes [23], Lumbini's early timber railing [24], the later palisade of Pataliputta [25].
- Early texts through the dictionary [26]: parks and groves, Vesali's groves and ponds, the river before Saketa, Kusinara's sal grove and shrine, the rest house and ferry of Pataligama, the river, ford and grove of Uruvela.
- Commentary or Jataka only, in `told`: numbers of gates, Vesali's three walls, Veluvana's wall, Mithila's four gates.
- Estimated, from general knowledge of the land and not looked up: plains, soil, climate and distant mountains, the two banks at Baranasi, Gijjhakuta's path and boulders, the layout of Jetavana, Veluvana and Isipatana, Saketa's deer wood, and nearly all short country entries.
- Disputed: the sites of Mithila, Saketa and Kapilavatthu.

## Knowledge: northern India in the Buddha's time (about 500 BCE)

**Sure** = supported by the sources below. **Estimated** = a reasonable guess from later evidence or general knowledge, not confirmed by them. Sources 1, 3, 5, 7, 9, 11 to 17 and the Penn article in 2 were opened; the others were read only as search summaries.

### Buildings
- Sure: much building was in timber and has not survived. Mud and mud-brick walls plastered with clay. Walled cities with large gates. [1][2] Wattle and daub: search summary only.
- Sure: burnt brick houses become common only later. [2]
- Sure: old Rajagaha had a dry wall of massive undressed stones, about 3.5 m high and 4 to 5 m thick, with square bastions. Usually dated to about 600-400 BCE. [2][3]
- Estimated: what stood on top of that wall. No source describes it. Battlements are neither confirmed nor excluded.
- Estimated: thatched roofs, arched timber windows, balconies, multi-storey houses, timber gate tops. Reliefs at Bharhut and Sanchi are the main evidence, and they are about 400 years later. [1][4]
- Estimated: small openings with wooden shutters or lattice, no window glass. Clay roof tiles are uncertain.

### Clothes (only for background people)
- Sure: a wrapped lower cloth (antariya) and an upper cloth (uttariya), for the Maurya period, about 200 years later. [5]
- Estimated: the waist sash and how common turbans were.
- Sure: a monk has three robes, sewn from pieces in a rice-field pattern, in a dull brown-saffron dye. [6]

### Objects and food
- Sure: a monk's bowl is clay or iron. Never gold, silver, bronze, glass or copper. [7]
- Search summary only: rice, barley, wheat, lentils, peas, sesame, jujube. [8]
- Estimated: mangoes, bananas, gourds and leafy greens; plain clay pots, woven baskets, wooden trays.

### Places and life
- Sure: narrow streets with low wattle-and-daub thatched huts, and shops open to the street. Great houses had a gateway, an inner court, stores beside the entrance and plastered, painted walls. [11]
- Sure: village houses in one group with narrow lanes, a grove beside them, rice fields inside a common fence with water channels, then grazing land and forest; a hired herdsman for all cattle. [12]
- Sure: about eighteen guilds, among them carpenters, smiths, weavers, potters, ivory workers, garland makers and barbers. Caravans of small two-wheeled carts with two bullocks. Fords and ferries, no bridges. [13]
- Sure: monks' dwellings of brick, stone, wood or earth, plastered white, black or ochre, roofed with grass, leaves or tiles; windows with bars, lattice or shutters; mats, benches, stools and couches. [14] These allowances were collected over a longer time.
- Sure: the oldest monastery at Rajgir, about 530-400 BCE, had long halls without cells and no stupa. [15]
- Sure: irregular punch-marked coins. Silver or copper is disputed between [13] and [16].
- Sure: boats of sewn planks, log floats and rafts on the reliefs at Sanchi; search summary only.
- Estimated: palace rooms, servants and stables, hearths, lamps, soldiers' weapons, the cremation place, the crowd at a teaching, and the daily scenes in `life`.

### Nature
- Sure: sal, mahua, flame-of-the-forest (Butea), jujube and Terminalia; tiger, elephant, deer, monkeys, peafowl, hornbills; rain from June to September and fires in the dry season. This describes the plain next to the region today. [17]
- Search summary only: dry deciduous sal forest and bamboo in south Bihar. Sal, banyan, pipal and mango trees in the early texts. Eucalyptus, lantana, bougainvillea, frangipani and gulmohar came from other continents.

### Did not exist there yet
- Sure: chillies, tomatoes, potatoes, sweet potatoes, pineapple, papaya, guava and maize are American plants. [9] One claim of older maize in India is disputed.
- Sure: Buddha statues. The first surviving images in human form are from about the 1st century CE. [10]
- Estimated: European castle details, glass windows, printed cloth or signs, later temple towers.

### History and the familiar Buddhist painting style differ: the user decides
1. Robe: history says visible patch seams and a dull colour; the current character has a plain bright saffron robe.
2. Hair: the snail-shell curls come from later art. Whether early texts describe a shaven head was not confirmed.

Neither is used. The Buddha follows his reference image.

### Sources
1. https://en.wikipedia.org/wiki/Ancient_Indian_architecture
2. https://www.penn.museum/sites/expedition?p=1630 and https://www.wisdomlib.org/history/essay/settlement-in-early-historic-ganga-plain/d/doc370502.html
3. https://en.wikipedia.org/wiki/Cyclopean_Wall_of_Rajgir
4. https://en.wikipedia.org/wiki/Bharhut
5. https://en.wikipedia.org/wiki/History_of_clothing_in_the_Indian_subcontinent
6. https://dhammatalks.org/vinaya/bmc/Section0041.html and https://www.buddhistdoor.net/?p=23799
7. https://dhammatalks.org/vinaya/bmc/Section0015.html
8. https://doi.org/10.54991/jop.2019.39 and https://pmc.ncbi.nlm.nih.gov/articles/PMC7773629
9. https://en.wikipedia.org/wiki/Columbian_exchange
10. https://en.wikipedia.org/wiki/Aniconism_in_Buddhism and https://smarthistory.org/buddha-mathura
11. https://ibiblio.org/britishraj/RhysDavids/chapter05.html (1903; partly from reliefs of the 3rd-2nd century BCE)
12. https://ibiblio.org/britishraj/RhysDavids/chapter03.html
13. https://ibiblio.org/britishraj/RhysDavids/chapter06.html
14. https://dhammatalks.org/vinaya/bmc/Section0045.html
15. https://en.wikipedia.org/wiki/Jivakarama_vihara
16. https://en.wikipedia.org/wiki/Punch-marked_coins
17. https://en.wikipedia.org/wiki/Lower_Gangetic_Plains_moist_deciduous_forests
18. https://asiexbrpatna.bih.nic.in/saravasti.htm (search summary)
19. https://kaken.nii.ac.jp/grant/KAKENHI-PROJECT-14401028/ (search summary)
20. https://www.wisdomlib.org/history/essay/kaushambi-historical-study/d/doc1239611.html (search summary)
21. https://dur.ac.uk/departments/academic/archaeology/research/archaeology-research-projects/tilaurakot/ (search summary)
22. https://en.wikipedia.org/wiki/Champapuri (search summary)
23. https://taxilamuseum.punjab.gov.pk/index.php/node/77 (search summary)
24. https://www.sciencenews.org/article/early-shrine-unearthed-nepal-buddhist-site (search summary)
25. https://en.wikipedia.org/wiki/Pataliputra (search summary)
26. https://aimwell.org/DPPN/ (Dictionary of Pali Proper Names; 28 entries read by an agent)
