import { placesIn } from './period-places.js';
import { drawnParts } from './backdrop.js';
import { builtRole, isBuilding } from './built-geometry.js';
import { naturalSurface } from './natural-geometry.js';
import { nounPhrase } from './part-names.js';
import { visibleObject } from './visibility.js';

/**
 * Background knowledge about a time and region, for what the story and the references leave open.
 * Sources, and what is only estimated, are in history/period-guide.md.
 * `design` is for building a 3D place and `life` for the people and mood around the story. `facts` are for image
 * prompts, in order of importance. Only `crowd` is about clothes, and only for people without a reference.
 * @type {Record<string, { when: string, title: string, design: string[], life: string[], crowd: string, facts: Record<string, string>, places?: boolean }>}
 */
export const PERIODS = {
  'buddha-time': {
    places: true,
    when: 'The narrative takes place in the world of Gautama Buddha or a similar ancient Indian setting',
    title: 'northern India, about 500 BCE',
    design: [
      'Ordinary buildings: timber posts, wattle and daub, mud or mud brick plastered with clay, thatched or flat roofs. Burnt brick is rare. Small windows have wooden shutters, bars or lattice, never glass.',
      'Town: narrow unpaved streets with low thatched houses close together, and bazaar shops fully open to the street. Rich houses have a gateway, an inner court, store rooms beside the entrance, upper floors and balconies of timber, and plastered, sometimes painted walls. Gathering places: a gate, a well, a stepped water tank, a rest house, a meeting hall, a crossroads, a large tree with a platform.',
      'City defences: in hill country a low, very thick wall of massive undressed stones laid without mortar, about 3.5 m high and 5 m thick, with square bastions; on the plain an earth or mud-brick wall with a moat. Gates have timber upper works. They do not look like a medieval European castle. To have a wall drawn with a plain top instead of battlements, name it "Rough stone wall" or "Earth wall", and name a tower "Roofed watchtower".',
      'Village: houses in one close group with narrow lanes, an old grove beside it, then rice fields with low earth banks and water channels inside one common fence, then grazing land and forest. Cattle sheds, granaries, hay stacks, a well, a threshing floor.',
      'Palace: a large group of timber halls with many pillars on raised plastered platforms, around courts, behind a gateway. An audience hall with a raised seat, women\'s quarters, stores, stables for elephants and horses, a garden with a lotus tank. Painted plaster and carved wood, textiles and metal fittings show wealth, not domes or marble.',
      'Monastery: a park or grove with separate small huts and long halls with rounded or straight ends, thatched or plastered, a raised walking path, a well, a water tank, a fence and a gate. Hermits live in leaf huts, caves or under trees. Large brick courtyards with cells, tall stupas and Buddha statues came much later.',
      'Interior: floors of beaten earth and cow dung or plaster, few things. Low wooden or bamboo beds, benches and stools, mats, cushions, chests, baskets, water jars on stands, clay oil lamps. Curtains and mats divide rooms. A cooking hearth of clay with pots.',
      'Nature: dry tropical forest of tall straight sal trees with banyan, pipal, mahua, flame-of-the-forest, jujube scrub and bamboo, red or grey rocks, leaf litter and tall grass; lush and green in the rains from June to September, bare and dusty before them. Mango groves, palmyra palms and lotus ponds on the plain. Not there: pines, oaks and other trees of a cool climate, eucalyptus, cactus, bougainvillea, lantana, frangipani, gulmohar.',
      'River: wide, with sandy banks, reeds, fords and ferry places. Plank boats, dugouts and reed rafts. No stone embankments or bridges.',
      'Travel: unpaved tracks, small two-wheeled carts with two bullocks each, often in long caravans, pack animals, litters, chariots and elephants for the great.',
      'Charnel ground or cremation place: open waste land outside the settlement, with ash, charred wood, bones, scrub and low earth mounds. No gravestones.',
      'Goods and food: rice, barley, wheat, lentils, peas, sesame, jujube, mangoes, bananas, gourds and leafy greens, in clay pots, woven baskets and wooden trays; cotton and silk cloth, garlands, perfumes, ivory, metal tools and jewellery. Chillies, tomatoes, potatoes, sweet potatoes, maize, pineapples, papayas and guavas were unknown.',
      'Not yet there: printed or painted shop signs, paper books, tall temple towers.',
    ],
    life: [
      'City street: buyers and sellers, porters with loads on their heads, women with water jars, potters, weavers, carpenters, garland makers, barbers, ivory and metal workers in open shops, bullock carts, riders, an elephant now and then, wandering ascetics, beggars, children, dogs, crows, cows.',
      'City gate and road: guards with spears and bows, caravans of bullock carts, travellers resting under a tree, toll takers, dust.',
      'Village: farmers with ploughs and oxen, a herdsman bringing the cattle home, women husking rice or drawing water, old people under the grove, cooking smoke at morning and evening, chickens, goats.',
      'Palace: guards at doors, ministers waiting, servants with fly whisks, parasols and trays, musicians, women of the court, elephant and horse keepers, messengers. Order and distance around the ruler.',
      'Monastery or park: few people and calm. Monks sweeping, walking up and down, washing bowls, sitting under trees; lay visitors with joined hands, bringing food or flowers; deer, peafowl, squirrels.',
      'Gathering to hear teaching: people sit on the ground in rows at a respectful distance, turned to the speaker, the crowd thinner at its edge, latecomers standing under trees.',
      'Forest: usually nobody. Deer, monkeys, peafowl, hornbills, birds at dawn, now and then an elephant or a tiger; woodcutters and hunters near its edge. In a feared part even animals keep away.',
      'River: ferrymen, people bathing and washing, cattle drinking, fishermen, egrets.',
      'Night: streets almost empty, small lamps in doorways, torches of watchmen, fires, fireflies, moonlight.',
      'Cremation place: nobody or a few mourners and a keeper, smoke, jackals, crows, vultures.',
      'War: foot soldiers with long bows, spears, swords and tall shields, chariots, horsemen, elephants; little metal armour.',
      'Weather: dust and heat haze before the rains, mud and dripping roofs in them, mist on winter mornings.',
    ],
    crowd: 'They wear wrapped and draped cloth without sewing, a lower cloth tied at the waist and an upper cloth over the shoulder or chest, in undyed cotton or plain earth and plant colours. No sewn blouses, shirts or trousers.',
    facts: {
      fortification: 'City walls and towers are of massive rough undressed stones, mud brick or earth, with timber upper works, unlike a medieval European castle.',
      building: 'Houses have clay-plastered mud or mud-brick walls with timber posts, and small openings with wooden shutters or lattice, without glass.',
      coin: 'Coins are small flat pieces of silver or copper of uneven shape with punched marks, not round and without portraits.',
      boat: 'Boats are plain wooden craft, rowed or poled, without metal or paint.',
      food: 'Food goods are rice, barley, lentils, jujube fruit, mangoes, gourds and leafy greens. Potatoes, tomatoes, chillies and maize were unknown.',
      nature: 'The trees and plants are those of a dry tropical Indian forest, such as tall straight sal, banyan, pipal, mahua and bamboo, not oaks, pines or other plants of a cool climate.',
      furniture: 'Furniture is low and simple, of wood, bamboo or cane, with woven mats and plain cushions.',
      light: 'Lamps are small open clay bowls with oil and a wick. Torches and open fires give the other light.',
      vehicle: 'Carts are of plain wood with two wheels and rope lashings.',
      vessel: 'Everyday vessels are plain unglazed clay, and baskets are woven by hand.',
    },
  },
};

export const OTHER_PERIOD = 'other';

/** A project from before the period was recorded counts as the Buddha's time, as its characters were extracted for it. */
export const periodOf = production => production.period ?? 'buddha-time';

export const PERIOD_RULE = `Return period as the time and region of the main story: ${Object.entries(PERIODS).map(([id, { when }]) => `"${id}" when ${when[0].toLowerCase()}${when.slice(1)}`).join('; ')}; "${OTHER_PERIOD}" for anything else, such as a story set in the present day.`;

const background = (period, notes) => PERIODS[period] && { about: PERIODS[period].title, use: 'General knowledge to help where the narrative and the descriptions say nothing. They win wherever they differ, also for a part of the story set in another time. It is not a list of things to include.', notes: PERIODS[period][notes] };

/** @param {string} period */
export const designBackground = period => background(period, 'design');
/** @param {string} period */
export const lifeBackground = period => background(period, 'life');

const MOST_PLACES = 4;
const entry = ({ name, facts, told }) => ({ name, facts, ...(told ? { toldInLaterTales: told } : {}) });

/**
 * What is known about the real places a story names, or undefined. Only the places named are given.
 * @param {{ period: string, here?: string, story?: string }} input `here` names the place to build, when there is one.
 */
export function placeBackground({ period, here = '', story = '' }) {
  const own = PERIODS[period]?.places ? placesIn(here) : [], others = PERIODS[period]?.places ? placesIn(story).filter(place => !own.includes(place)) : [];
  // A country says nothing that its own city or site does not say better.
  const list = (own.some(place => place.kind !== 'country') ? own : [...own, ...others]).slice(0, MOST_PLACES);
  if (!list.length) return undefined;
  return { use: 'What is known about real places the story names. The story and the descriptions win wherever they differ. Use it only where the scene is really at or near that place, and for its land, surroundings and layout. Tales of an earlier life happen in the same land. It is not a list of things to include, and it says nothing about people.',
    places: list.map(entry) };
}

const NAMES = {
  coin: /\b(?:coins?|money)\b/i,
  boat: /\b(?:boats?|rafts?|canoes?|ferr(?:y|ies)|dugouts?)\b/i,
  food: /\b(?:produce|foods?|fruits?|vegetables?|grains?|rice|market|stalls?|goods)\b/i,
  furniture: /\b(?:beds?|couch(?:es)?|benches|bench|stools?|chairs?|cots?)\b/i,
  light: /\b(?:lamps?|lanterns?|torch(?:es)?)\b/i,
  vehicle: /\b(?:\w*carts?|wagons?)\b/i,
  vessel: /\b(?:pots?|pottery|jars?|bowls?|urns?|vessels?|pitchers?|baskets?)\b/i,
};
const FORTIFIED = /\b(?:city|town|gate|watch|fort)\b/i;
const WOODED = 3;

/** What an attached image already settles: a sheet shows surfaces and building elements, a photo the plants as well. */
export const SETTLED = { sheet: ['fortification', 'building'], photo: ['fortification', 'building', 'nature'] };

/**
 * One line of background for an image prompt, or '' when nothing in view needs it. At most three facts.
 * @param {{ period?: string, space: import('./model').Space, seen: any[], held?: string[], settled?: string[] }} input `held` names the props in people's hands.
 */
export function periodText({ period = OTHER_PERIOD, space, seen, held = [], settled = [] }) {
  const guide = PERIODS[period];
  if (!guide) return '';
  const visible = new Set(seen.filter(visibleObject).map(object => object.id));
  const parts = drawnParts(space).filter(part => visible.has(part.id));
  const built = parts.filter(part => isBuilding(part, space.parts) || ['wall', 'roof', 'door'].includes(part.kind) && !naturalSurface(part));
  const fortified = part => builtRole(part, space.parts) === 'battlement' || part.kind === 'wall' && FORTIFIED.test(part.name);
  const objects = [...parts.filter(part => part.kind === 'prop' || part.kind === 'seat').map(part => nounPhrase(part.name)), ...held];
  const shown = {
    fortification: built.some(fortified), building: built.some(part => !fortified(part)),
    nature: !placesIn(space.name).some(place => place.cool) && parts.filter(part => part.kind === 'tree').reduce((count, part) => count + (part.copies?.length ?? 1), 0) >= WOODED,
    ...Object.fromEntries(Object.entries(NAMES).map(([topic, words]) => [topic, objects.some(name => words.test(name))])),
  };
  const facts = Object.entries(guide.facts).flatMap(([topic, fact]) => shown[topic] && !settled.includes(topic) ? [fact] : []).slice(0, 3);
  return facts.length ? `Period background, ${guide.title}: ${facts.join(' ')} This is only general knowledge to help with details that nothing else here decides. The 3D blocking frame, the references and the action win wherever they differ. It says nothing about people: their faces, hair, clothing and ornaments come only from their references and descriptions. Add nothing because of it.` : '';
}

/** What the place is in the story, for an image prompt. The image model never reads the story. @param {string | undefined} situation */
export const situationText = situation => situation?.trim() ? `About this place: ${situation.trim()} This explains what the place is and how it feels. It adds no object, building or person, and the 3D blocking frame still decides the layout.` : '';

/** Opening words that say a place is empty. Describing background people after them would put some there. */
const FORSAKEN = /^(?:nobody|no one|no other people)\b/i;
export const isForsaken = life => FORSAKEN.test(life?.trim() ?? '');

/**
 * How the place lives around the story's people, for an image prompt.
 * @param {string | undefined} life @param {string[]} names @param {string} [period]
 */
export function lifeText(life, names, period = OTHER_PERIOD) {
  if (!life?.trim()) return '';
  const people = names.join(', ');
  const text = `Life of the place: ${life.trim()} Show only as much of this as the view has room for; in a close view it is a soft background.`;
  return isForsaken(life) ? text : `${text} Any people named here are background people, ${people ? `extra to ${people} and ` : ''}not drawn in the 3D blocking frame. Each has a different face, age, build and color of clothing, and none copies a reference. ${PERIODS[period]?.crowd ?? 'They wear the clothing of the time and place of the story.'} They look at their own task, at each other or at the event, never into the lens.${people ? ` None covers ${people} or stands nearer to the camera.` : ''}`;
}
