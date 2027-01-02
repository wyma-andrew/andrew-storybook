import { describe, expect, it } from "vitest";
import { OTHER_PERIOD, periodText, placeBackground } from "./period-guide.js";
import { PLACES, placesIn } from "./period-places.js";
import { designerContext } from "./space-designer.mjs";

const found = text => placesIn(text).map(place => place.name);
const period = "buddha-time";

describe("places a story names", () => {
  it("knows one place under its Pali, Sanskrit, modern and Burmese name", () => {
    for (const name of ["Rajagaha City", "Rājagaha", "RAJGIR", "Rājagṛha or Rajagriha", "ရာဇဂြိုဟ်ပြည်သို့"]) expect(found(name), name).toEqual(["Rajagaha"]);
    expect(found("သာဝတ္ထိပြည် ဇေတဝန်ကျောင်းတော်")).toEqual(["Jetavana", "Savatthi"]);
    expect(found("သာဝတ္ထိမြို့၊ ကောသလတိုင်း")).toEqual(["Savatthi", "Kosala"]);
  });

  it("does not take other words for a place", () => {
    for (const text of ["", "A merchant walks home.", "ပါဝါများသော မီး", "တက္ကသိုလ်ကျောင်းသား", "အင်္ဂလိပ်စာ", "စေတီတော်", "Mallard ducks"]) expect(found(text), text).toEqual([]);
  });

  it("finds every place by each of its names", () => {
    for (const place of PLACES) for (const name of place.names) expect(placesIn(name), name).toContain(place);
    expect(new Set(PLACES.map(place => place.name)).size).toBe(PLACES.length);
  });

  it("keeps entries short", () => {
    for (const { name, facts, told = [] } of PLACES) expect([...facts, ...told].join(" ").length, name).toBeLessThan(650);
  });
});

describe("knowledge for the AI", () => {
  const names = input => placeBackground({ period, ...input })?.places.map(place => place.name);
  it("is about the place to build, else about the places of the story", () => {
    expect(names({ here: "Rajagaha City", story: "From Savatthi to Rajagaha" })).toEqual(["Rajagaha"]);
    expect(names({ here: "Forest road", story: "From Savatthi to Rajagaha" })).toEqual(["Rajagaha", "Savatthi"]);
    expect(names({ here: "Village in Magadha", story: "Near Uruvela" })).toEqual(["Magadha", "Uruvela"]);
    expect(names({ here: "Forest road", story: "A robber waits." })).toBeUndefined();
    expect(names({ story: PLACES.map(place => place.name).join(", ") })).toHaveLength(4);
  });

  it("leaves out tropical plants where the land is cool", () => {
    const tree = index => ({ id: `t${index}`, kind: "tree", shape: "canopy-tree", name: "Pine", position: [index, 4, 0], dimensions: [4, 8, 4], yawDeg: 0 });
    const text = name => periodText({ period, space: { name, parts: [1, 2, 3].map(tree) }, seen: [1, 2, 3].map(index => ({ id: `t${index}`, pixels: 5000 })) });
    expect(text("Forest path")).toContain("tropical Indian forest");
    expect(text("Himavanta hermitage")).toBe("");
  });

  it("reaches the designer, but not in a story of another time", () => {
    const location = { id: "a", name: "Kosambi street", description: "" };
    const project = extra => ({ script: "A walk.", characters: [], props: [], scenes: [], locations: [location], ...extra });
    expect(designerContext(project(), location)).toContain("Capital of the Vamsas");
    expect(designerContext(project(), location)).not.toContain("Capital of Magadha");
    expect(designerContext(project({ period: OTHER_PERIOD }), location)).not.toContain("knownPlaces");
  });
});
