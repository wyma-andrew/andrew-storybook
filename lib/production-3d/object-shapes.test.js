import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { builtGeometry, builtRole } from "./built-geometry.js";
import { isBareObject } from "./display-part.js";
import { naturalRole } from "./natural-geometry.js";

const part = (name, dimensions, extra = {}) =>
  ({ id: name, name, kind: "prop", shape: "box", dimensions, position: [0, dimensions[1] / 2, 0], yawDeg: 0, usable: "blocked", ...extra });
const cases = [
  ["ship", "Merchant ship", [9, 8, 3]], ["boat", "Small boat by the bank", [4, 0.8, 1.2]], ["boat", "Ferry", [1.6, 0.7, 5], { kind: "platform", usable: "stand" }], ["raft", "Bamboo raft", [3, 0.3, 2], { kind: "platform", usable: "stand" }],
  ["chariot", "War chariot", [3, 1.6, 1.7]], ["palanquin", "Royal litter", [3, 1.8, 1.1]], ["fire", "Campfire", [1, 0.8, 1]], ["brazier", "Brazier", [0.8, 1, 0.8]], ["torch", "Wall torch", [0.2, 1.8, 0.2]],
  ["stove", "Outdoor clay hearth stove", [0.8, 0.48, 0.65]], ["well", "Village well", [1.4, 2, 1.4], { shape: "cylinder" }], ["trough", "Water trough", [2, 0.5, 0.6]],
  ["woodpile", "Bundle of firewood", [1.6, 0.8, 1]], ["woodpile", "Funeral pyre", [2, 1, 1.2]], ["haystack", "Pile of straw", [2, 1.5, 2], { shape: "mass" }], ["sack", "Grain sack, left", [0.6, 0.8, 0.5]],
  ["bucket", "Wooden bucket", [0.4, 0.4, 0.4], { shape: "cylinder" }], ["cauldron", "Cauldron", [0.8, 0.6, 0.8]], ["dish", "Brass plate", [0.5, 0.08, 0.5]], ["mortar", "Mortar and pestle", [0.4, 0.9, 0.4]], ["quern", "Millstone", [0.8, 0.5, 0.8]],
  ["oil-lamp", "Clay oil lamp", [0.3, 0.18, 0.2]], ["lantern", "Lantern", [0.3, 0.6, 0.3]], ["chest", "Old chest", [1, 0.7, 0.6]], ["shelves", "Scroll shelf", [1.4, 1.8, 0.4]], ["ladder", "Ladder against roof", [0.5, 3, 0.1], { pitchDeg: 20 }],
  ["fence", "Paddock fence", [0.14, 1.2, 6]], ["signpost", "Signpost", [1, 2, 0.15]], ["banner", "Banner", [0.8, 3, 0.1]], ["curtain", "Curtain", [2, 2.2, 0.15]], ["tent", "Traveller's tent", [3, 2.2, 2.6]],
  ["drum", "War drum", [1.2, 1, 0.9]], ["bell", "Bronze bell", [0.7, 0.9, 0.7]], ["gong", "Gong", [1.3, 1.5, 0.4]], ["plough", "Ox plough", [2.6, 1, 1.1]], ["torana", "Stupa gateway", [3.5, 4.5, 0.6]],
  ["stupa", "Old stupa", [6, 7, 6], { kind: "wall" }], ["elephant", "Elephant statue", [1.5, 2.6, 3.6]], ["horse", "White horse", [2.3, 1.7, 0.6]], ["ox", "Resting buffalo", [2.4, 1, 0.9]], ["deer", "Stag", [1.5, 1.9, 0.5]],
  ["doe", "Deer near trees", [1.4, 1.4, 0.4], { shape: "mass" }], ["goat", "Goat", [1.2, 1, 0.45]], ["dog", "Dog", [1, 0.7, 0.3]], ["lion", "Stone lion", [2, 1.1, 0.6]], ["tiger", "Tiger", [2.1, 1, 0.5]], ["camel", "Camel", [2.7, 2.3, 0.8]],
  ["sword", "Royal sword", [0.15, 0.08, 1.0]],
  ["spear", "Spear against wall", [0.1, 2.0, 0.1]],
  ["spear", "Trident", [0.3, 2.0, 0.06]],
  ["staff", "Monk's staff", [0.15, 1.7, 0.1]],
  ["bow", "Hunting bow", [0.3, 1.5, 0.05]],
  ["arrow", "Arrow", [0.8, 0.05, 0.05]],
  ["axe", "Wood axe", [0.3, 0.9, 0.06]],
  ["hammer", "Mallet", [0.25, 0.7, 0.14]],
  ["club", "War club", [0.2, 0.9, 0.2]],
  ["hoe", "Farm hoe", [0.3, 1.3, 0.2]],
  ["spade", "Spade", [0.25, 1.4, 0.1]],
  ["rake", "Hay fork", [0.5, 1.6, 0.06]],
  ["sickle", "Sickle", [0.4, 0.7, 0.06]],
  ["broom", "Straw broom", [0.3, 1.5, 0.3]],
  ["oar", "Boat oar", [2.2, 0.06, 0.25]],
  ["flute", "Bamboo flute", [0.7, 0.04, 0.04]],
  ["fan", "Palm-leaf fan", [0.4, 0.9, 0.04]],
  ["whisk", "Fly whisk", [0.2, 0.9, 0.2]],
  ["lute", "Veena", [0.4, 1.2, 0.2]],
  ["candle", "Candle", [0.15, 0.6, 0.15]],
  ["incense", "Incense sticks", [0.2, 0.4, 0.2]],
  ["harp", "Harp", [0.9, 1.2, 0.25]],
  ["conch", "Conch shell", [0.3, 0.18, 0.18]],
  ["cymbals", "Cymbals", [0.6, 0.1, 0.28]],
  ["shield", "Warrior shield", [0.9, 0.9, 0.15]],
  ["quiver", "Quiver", [0.25, 0.85, 0.25]],
  ["helmet", "Helmet", [0.3, 0.35, 0.3]],
  ["weapon-rack", "Weapon rack", [1.6, 1.9, 0.5]],
  ["loom", "Weaving loom", [1.3, 1.4, 1.1]],
  ["spinning-wheel", "Spinning wheel", [1.1, 1.0, 0.4]],
  ["potter-wheel", "Potter's wheel", [0.9, 0.6, 0.9]],
  ["anvil", "Anvil", [0.7, 0.65, 0.4]],
  ["yoke", "Ox yoke", [1.8, 0.4, 0.12]],
  ["carrying-pole", "Shoulder pole", [2.0, 1.0, 0.5]],
  ["cage", "Bird cage", [0.6, 0.9, 0.6]],
  ["cage", "Animal cage", [2.0, 1.3, 1.2]],
  ["net", "Fishing net", [2.2, 1.5, 0.1]],
  ["coil", "Coil of rope", [0.7, 0.3, 0.7]],
  ["scales", "Merchant scales", [1.0, 0.9, 0.35]],
  ["mirror", "Bronze mirror", [0.6, 0.95, 0.3]],
  ["anchor", "Anchor", [0.8, 1.1, 0.15]],
  ["throne", "Royal throne", [1.1, 1.7, 1.0]],
  ["altar", "Stone altar", [1.6, 0.9, 0.8]],
  ["altar", "Statue pedestal", [1.4, 0.6, 1.2]],
  ["shrine", "Small shrine", [1.0, 1.5, 0.8]],
  ["pavilion", "Garden pavilion", [3.4, 3.4, 3.4]],
  ["gate", "Village gate", [2.4, 2.0, 0.15], {"kind": "door"}],
  ["bridge", "Wooden footbridge", [6.0, 1.0, 1.6], {"kind": "platform", "usable": "stand"}],
  ["pillar-capital", "Lion pillar", [0.9, 6.5, 0.9], {"kind": "pillar"}],
  ["pillar-capital", "Dharma pillar", [0.9, 6.5, 0.9], {"kind": "pillar"}],
  ["dharma-wheel", "Dharma wheel", [1.2, 1.2, 0.25]],
  ["fountain", "Garden fountain", [2.0, 1.4, 2.0]],
  ["gravestone", "Gravestone", [0.8, 1.1, 0.3]],
  ["scaffold", "Bamboo scaffold", [2.1, 2.6, 0.9]],
  ["lotus", "Lotus flower", [0.5, 0.3, 0.5]],
  ["flowers", "Flower vase", [0.5, 1.0, 0.5]],
  ["garland", "Flower garland", [0.6, 0.1, 0.6]],
  ["bananas", "Banana bunch", [0.5, 0.7, 0.5]],
  ["fruit", "Fruit tray", [0.6, 0.35, 0.6]],
  ["coins", "Pile of gold coins", [0.8, 0.3, 0.8]],
  ["mound", "Heap of rice", [1.2, 0.5, 1.2]],
  ["gourd", "Bottle gourd", [0.3, 0.5, 0.3]],
  ["sheaf", "Rice sheaf", [0.5, 0.9, 0.5]],
  ["beehive", "Beehive", [0.5, 0.5, 0.5]],
  ["nest", "Bird nest", [0.5, 0.2, 0.5]],
  ["cup", "Drinking cup", [0.12, 0.16, 0.12]],
  ["bottle", "Water skin", [0.25, 0.5, 0.25]],
  ["ladle", "Ladle", [0.5, 0.15, 0.12]],
  ["folded", "Folded robes", [0.5, 0.2, 0.4]],
  ["roll", "Mat roll", [1.0, 0.3, 0.3]],
  ["pillow", "Pillow", [0.7, 0.25, 0.4]],
  ["scroll", "Scroll", [0.7, 0.1, 0.5]],
  ["books", "Palm-leaf manuscript stack", [0.6, 0.3, 0.2]],
  ["cloth", "Hanging robe", [1.0, 1.8, 0.08]],
  ["washing", "Clothesline", [3.0, 1.9, 0.2]],
  ["bunting", "Prayer flags", [6.0, 0.6, 0.1]],
  ["cradle", "Baby cradle", [0.9, 0.75, 0.5]],
  ["swing", "Swing", [2.0, 2.3, 1.0]],
  ["bier", "Funeral bier", [2.4, 0.4, 0.7]],
  ["shroud", "Shrouded body", [1.8, 0.35, 0.5]],
  ["skull", "Human skull", [0.22, 0.2, 0.17]],
  ["bones", "Scattered bones", [1.0, 0.2, 0.9]],
  ["bricks", "Brick stack", [1.0, 0.5, 0.5]],
  ["jewel", "Jewel", [0.2, 0.2, 0.2]],
  ["ball", "Toy ball", [0.3, 0.3, 0.3]],
  ["coiled-snake", "Cobra", [0.9, 1.1, 0.9]],
  ["snake", "Black snake", [2.0, 0.15, 0.4]],
  ["turtle", "Turtle", [0.8, 0.4, 0.6]],
  ["crocodile", "Crocodile", [3.0, 0.5, 0.8]],
  ["fish", "Large fish", [1.0, 0.4, 0.2]],
  ["monkey", "Monkey", [0.8, 0.8, 0.45]],
  ["rabbit", "Hare", [0.6, 0.5, 0.25]],
  ["boar", "Wild boar", [1.4, 0.9, 0.45]],
  ["bear", "Bear", [1.8, 1.2, 0.7]],
  ["rhino", "Rhinoceros", [3.2, 1.7, 1.0]],
  ["cat", "Cat", [0.6, 0.35, 0.16]],
  ["mouse", "Mouse", [0.12, 0.06, 0.04]],
  ["bird", "White crane", [0.9, 1.0, 0.3]],
  ["deer", "Stag", [1.5, 1.9, 0.5]],
  ["doe", "Herd of deer", [6.0, 1.3, 4.0]],
  ["ox", "Cattle herd", [5.0, 1.4, 3.0]],
  ["doe", "Two deer", [1.5, 1.3, 0.45]],
  ["horse", "Saddled horse", [2.2, 1.5, 0.6], {"usable": "sit"}],
  ["elephant", "Royal elephant", [3.4, 2.7, 1.6], {"usable": "sit"}],
  ["flat-cart", "Bullock cart", [2.6, 0.9, 1.4], {"usable": "sit"}],
  ["chariot", "Prince's chariot", [2.8, 0.9, 1.4], {"usable": "stand"}],
  ["palanquin", "Royal palanquin", [2.8, 0.7, 1.0], {"usable": "sit"}],
  ["building", "Distant hut", [4.0, 3.5, 3.0]],
  ["bird", "Peacock", [1.6, 0.9, 0.4]], ["statue", "Buddha image", [1.4, 1.8, 1]],
];

describe("catalogue of object shapes", () => {
  it.each(cases)("draws a %s for %s, filling its recorded box", (role, name, dimensions, extra) => {
    const item = part(name, dimensions, extra);
    expect(naturalRole(item, [item])).toBeNull();
    expect(builtRole(item, [item])).toBe(role);
    const whole = new THREE.Box3(), geometries = builtGeometry(item, [item]);
    for (const geometry of geometries) {
      expect([...geometry.attributes.position.array].every(Number.isFinite)).toBe(true);
      expect(geometry.attributes.position.count / 3).toBeLessThan(13000);
      geometry.computeBoundingBox();
      whole.union(geometry.boundingBox);
    }
    const size = whole.getSize(new THREE.Vector3()).toArray();
    size.forEach((value, axis) => expect(value).toBeCloseTo(dimensions[axis], 3));
    expect(whole.max.y).toBeCloseTo(dimensions[1] / 2, 4);
  });

  it("turns an animal to its recorded front", () => {
    // The head is the high end of a horse.
    const head = extra => {
      const { array } = builtGeometry(part("Horse", [2.3, 1.7, 0.6], extra), [])[0].attributes.position;
      let [top, x] = [-Infinity, 0];
      for (let index = 0; index < array.length; index += 3) if (array[index + 1] > top) [top, x] = [array[index + 1], array[index]];
      return Math.sign(x);
    };
    expect([head({ frontDeg: 90 }), head({ frontDeg: 270 }), head({ frontDeg: 270, yawDeg: 180 })]).toEqual([1, -1, 1]);
  });

  it("keeps boxes for other meanings, odd sizes and things that people use", () => {
    for (const item of [
      part("Deer park sign", [1, 1, 1]), part("Leaf litter", [2, 0.2, 2]), part("Column drum", [1, 0.8, 1]), part("Fish market sign", [1, 1, 1]),
      part("Snake charmer", [0.5, 1.7, 0.5]), part("Ship bow", [0.5, 1.5, 0.1]), part("Drum", [1, 0.45, 1], { usable: "sit" }), part("Elephant", [0.3, 4, 0.3]), part("Well wall", [3, 2, 0.3], { kind: "wall" }), part("Unknown thing", [1, 1, 1]),
    ]) expect(builtRole(item, [item]), item.name).toBeNull();
  });

  it("draws buildings for places named after an object or animal", () => {
    for (const name of ["Horse stable", "Boat house", "Firewood shed"]) expect(builtRole(part(name, [4, 3, 3]), [])).toBe("building");
  });

  it("keeps the back of a ridden animal at the recorded height", () => {
    const [geometry] = builtGeometry(part("Horse", [2.2, 1.5, 0.6], { usable: "sit" }), []);
    const [hit] = new THREE.Raycaster(new THREE.Vector3(-0.1, 3, 0), new THREE.Vector3(0, -1, 0)).intersectObject(new THREE.Mesh(geometry));
    expect(hit.point.y).toBeCloseTo(0.75, 2);
  });

  it("knows which objects stay bare, so that the prompt can describe them", () => {
    expect(isBareObject(part("Astrolabe", [0.4, 0.5, 0.4]), [])).toBe(true);
    for (const name of ["Lamp stand", "Boulder", "Crate"]) expect(isBareObject(part(name, name === "Lamp stand" ? [0.3, 1.2, 0.3] : [1, 1, 1]), []), name).toBe(false);
  });
});
