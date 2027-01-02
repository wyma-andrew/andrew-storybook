export type Issue = { title: string; expected?: string; actual: string; fix?: string };
type Rule = [RegExp, (...parts: string[]) => [title: string, expected: string, actual: string, fix: string], code?: string];

const CAMERA = "Change the camera.";
const VIEW = "Change the camera if this matters in the shot.";
const PLACE = "Choose another anchor or placement under Staging.";
const EYE = "Look at the 3D frame. Change the staging only if it looks wrong.";
const HANDS = "Change the holding or the action.";
const HOLDING = "Change the holding under Staging.";
const AGAIN = "Generate the scenes again, or accept the shot as it is.";
const LOCATION = "Compare with the master image. Analyze the location again if it matters.";

const freeHands = (hands: string) => `${hands === "both hands" ? "Both hands are" : "One hand is"} free for the action`;
const aboutProp = (prop: string, actual: string): ReturnType<Rule[1]> => [prop, "Someone in the scene holds it, because the shot is about it", actual, "Change the holding or the focus."];

// The wording is written in the staging, camera, continuity and location code, which the Flow prompt also uses.
const RULES: Rule[] = [
  [/^(.+): required in this shot but not visible\./, (name) => [name, "Visible in this shot", "Not visible in the 3D frame", "Change the camera before using this prompt."], "hidden-character"],
  [/^(.+): required in this shot, but not placed in this scene\./, (name) => [name, "In this scene and visible in this shot", "Not placed in this scene", "Generate the scenes again, or accept the shot without them."], "required-absent"],
  [/^Camera — planned (.+), but the frame (.+)\.$/, (wish, seen) => ["Camera", `Planned: ${wish}`, `The frame ${seen}`, "Change the camera or the staging, or accept the shot as it is."], "camera-wish"],
  [/^(Unknown character ".+"): planned in this scene, but not a character of this project/, (name) => [name, "In this scene", "Not shown, because the project has no such character", AGAIN], "unknown-character"],
  [/^(.+): this shot is about them, but they are not in this scene\.$/, (name) => [name, "The subject of this shot", "Not in this scene, so the frame shows someone else", AGAIN], "focus-absent"],
  [/^(.+): planned in the foreground of this shot, but not in this scene\.$/, (name) => [name, "In the foreground of this shot", "Not in this scene, so the frame does without them", AGAIN], "shoulder-absent"],
  [/^(.+): this shot is about it, but the frame is built around (.+)\.$/, (part, name) => [part, "The subject of this shot", `The camera frames ${name}`, "Change the camera, or accept the shot as it is."], "focus-displaced"],
  [/^Shot type "(.*)" is not available, so/, (type) => ["Camera", `Shot type: ${type}`, "Framed as a wide shot, because this type is not available", "Choose a shot type under Camera."], "shot-type-unknown"],
  [/^(.+): planned at (.+) \((.+)\), but also to stay, so the earlier position is kept\./, (name, part, side) => [name, `At ${part} (${side}), as planned`, "Kept where the previous scene left them, because the plan also says they stay", "Choose the position under Staging, or accept the shot as it is."], "stay-conflict"],
  [/^(.+): the (.+) must be visible in this shot, but the 3D blocking frame does not show it\./, (name, prop) => [`${name} · ${prop}`, `${prop} is visible in this shot`, "Not visible in the 3D frame", "Change the camera or the staging."], "hidden-prop"],
  [/^(.+): too small or too hidden to recognize in this shot\./, (name) => [name, "Large and clear enough to recognize", "Too small or too hidden in the 3D frame", CAMERA], "small-subject"],
  [/^(.+): planned more than once in this scene\./, (name) => [name, "Listed once in this scene", "Listed more than once", "Change this character under Staging to keep the first copy, or generate the scenes again."], "repeated-character"],
  [/^(.+): the planned location part does not exist\./, (name) => [name, "Placed at a part of this location", "The planned part does not exist here", "Choose an anchor under Staging."], "missing-part"],
  [/^(.+): no clear supported position at (.+)\. Choose another/, (name, part) => [name, `Placed at ${part}`, "No clear, supported position there", PLACE], "no-position"],
  [/^(.+): planned at (.+), but the 3D blocking frame places them away from it\./, (name, part) => [name, `Placed at ${part}`, "Placed away from it in the 3D frame", PLACE], "off-anchor"],
  [/^(.+): planned at (.+), but the 3D blocking frame puts them on another level\./, (name, part) => [name, `On the same level as ${part}`, "On another level in the 3D frame", PLACE], "off-level"],
  [/^(.+): no level support is left where it was put down\./, (prop) => [prop, "Resting where it was put down", "No level surface is left there", HOLDING], "rest-unsupported"],
  [/^(.+): (.+) is placed on the spot where it was put down\./, (prop, name) => [prop, "Resting where it was put down", `${name} is on that spot`, "Move the character or change the holding."], "rest-blocked"],
  [/^(.+): no clear level surface near (.+) to put it down\./, (prop, name) => [prop, `Put down near ${name}`, "No clear, level surface nearby", "Choose another anchor or placement, or change the holding."], "rest-no-surface"],
  [/^(.+): the planned (.+) is not in the 3D blocking frame\./, (name, prop) => [`${name} · ${prop}`, `${name} has the ${prop}`, "It is not in the 3D frame", "Change the holding or the prop."], "prop-omitted"],
  [/^(.+): this shot is about it, but nobody in the scene holds it\./, (prop) => aboutProp(prop, "Nobody holds it"), "prop-unheld"],
  [/^Focus prop "(.+)" is not held in this scene; framing (.+) instead\.$/, (prop, name) => aboutProp(prop, `Nobody holds it, so the camera frames ${name}`)],
  [/^(.+): the action needs (.+) free while holding the (.+)\. Change/, (name, hands, prop) => [`${name} · ${prop}`, freeHands(hands), `Holding the ${prop}`, HANDS], "hands-busy"],
  [/^(.+): this action is not checked against the held (.+), and the scene was planned with (.+) free\./, (name, prop, hands) => [`${name} · ${prop}`, freeHands(hands), `Holding the ${prop}, and the new action was not checked`, "Change the holding, or check by eye that the action works with the prop in hand."], "hands-unchecked"],

  [/^(.+): offered prop is out of reach\.$/, (name) => [name, "Close enough to offer the prop", "The other character is out of reach", "Move one of them closer under Staging."], "offer-reach"],
  [/^(.+): moved within reach to offer the prop\.$/, (name) => [name, "Stays at the planned spot", "Moved closer to offer the prop", EYE]],
  [/^(.+): shifted slightly from the previous scene to fit this pose\.$/, (name) => [name, "Same position as in the previous scene", "Moved slightly to fit this pose", EYE]],
  [/^(.+): previous position does not fit this pose; repositioned\.$/, (name) => [name, "Same position as in the previous scene", "Moved, because this pose does not fit there", EYE]],
  [/^(.+): moved clear of vegetation\.$/, (name) => [name, "Stands at the planned spot", "Moved out of the plants", EYE]],
  [/^(.+): stands in vegetation; no clear position nearby\.$/, (name) => [name, "Stands clear of plants", "Stands in the plants", PLACE]],
  [/^(.+): moved to the nearest clear spot on (.+)\.$/, (name, part) => [name, `At the planned spot on ${part}`, "Moved to the nearest clear spot on it", EYE]],
  [/^(.+): shifted slightly to fit beside the landmark\.$/, (name) => [name, "At the planned spot beside the landmark", "Moved slightly to fit", EYE]],
  [/^(.+): adjusted to a supported interaction position\.$/, (name) => [name, "At the planned spot", "Moved to supported ground near the other character", EYE]],
  [/^(.+): adjusted to a nearby walkable surface above the selected ground\.$/, (name) => [name, "On the planned ground", "On a walkable surface just above it", EYE]],
  [/^(.+): interaction distance remains large; no suitable nearby surface\.$/, (name) => [name, "Near the other character", "Still far away, with no suitable surface nearby", PLACE]],
  [/^(.+): interaction distance exceeds 6 m\.$/, (name) => [name, "Near the other character", "More than 6 m away", PLACE]],
  [/^(.+): moved onto a valid walking surface\.$/, (name) => [name, "At the planned spot", "Moved to a surface that can be walked on", EYE]],
  [/^(.+): no supported collision-free position found; review staging\.$/, (name) => [name, "On clear, supported ground", "No such position was found", PLACE]],
  [/^(.+): seated feet cannot reach a supported surface; review seat and foot placement\.$/, (name) => [name, "Feet rest on a surface while seated", "The feet do not reach one", "Choose another seat or pose under Staging."]],
  [/^(.+): prop has no handheld description; prop omitted\.$/, (name) => [name, "Holds the planned prop", "The prop has no handheld settings, so it is not drawn", "Add the prop's handheld settings in Assets."]],
  [/^(.+): the planned prop is not a prop of this project; prop omitted\.$/, (name) => [name, "Holds the planned prop", "Not drawn, because it is not a prop of this project", HOLDING]],
  [/^(.+): the planned facing target is not in this scene, so another direction is used\.$/, (name) => [name, "Faces the planned target", "The target is not in this scene, so another direction was used", EYE]],
  [/^(.+): cannot hold a prop while lying down; prop omitted\.$/, (name) => [name, "Holds the planned prop", "Not drawn, because the character is lying down", "Change the holding or the pose."]],
  [/^(.+): prop is already held by another actor; prop omitted\.$/, (name) => [name, "Holds the planned prop", "Another character already holds it", HOLDING]],
  [/^(.+): pose "(.+)" not supported yet; using stand\.$/, (name, pose) => [name, `Pose: ${pose}`, "Drawn standing, because this pose is not supported", "Choose another pose under Staging."], "pose-unknown"],
  [/^(.+): missing anchor; searching walking surfaces\.$/, (name) => [name, "Placed at a part of this location", "The planned part is missing, so another surface was used", "Choose an anchor under Staging."]],
  [/^(.+): sit-seat without a usable level seat; using sit-floor\.$/, (name) => [name, "Sits on a seat", "Drawn sitting on the floor, because there is no usable seat", "Choose a seat or another pose under Staging."], "no-seat"],
  [/^(.+): seat cannot support folded legs; using sit-seat\.$/, (name) => [name, "Sits with folded legs", "Drawn with the legs down, because the seat is too small", "Choose a larger seat or another pose under Staging."], "seat-small"],
  [/^(.+): faces the surface underfoot; using the anchor direction\.$/, (name) => [name, "Faces the planned target", "The target is the surface underfoot, so another direction was used", EYE]],
  [/^(.+): seat orientation limits the intended facing direction\.$/, (name) => [name, "Faces the planned target", "Faces the way the seat faces", EYE]],
  [/^(.+): turned to keep the folded legs on the seat\.$/, (name) => [name, "Faces the planned target", "Turned so the folded legs stay on the seat", EYE]],
  [/^(.+): seat is too small for full hip contact\.$/, (name) => [name, "Sits fully on the seat", "The seat is too small", EYE]],
  [/^(.+): folded legs are not fully supported by a level surface\.$/, (name) => [name, "Folded legs rest on a level surface", "Part of the legs has no support", EYE]],
  [/^(.+): ground contact unresolved\.$/, (name) => [name, "Feet or body touch the ground", "The contact could not be confirmed", EYE]],
  [/^(.+): intersects (.+)\.$/, (name, part) => [name, `Clear of ${part}`, `Goes into ${part}`, PLACE], "intersects"],
  [/^(.+) overlap\.$/, (names) => [names, "Clear space between them", "They overlap", "Move one of them under Staging."], "overlap"],

  [/^(.+): body obstructed\.$/, (name) => [name, "Body is in clear view", "More than a third of it is hidden", VIEW]],
  [/^(.+): hands obstructed\.$/, (name) => [name, "Hands are in clear view", "The hands are hidden", VIEW]],
  [/^(.+): (held|resting) prop obstructed\.$/, (name, state) => [name, `The ${state} prop is in clear view`, "The prop is hidden", VIEW]],
  [/^(.+): resting prop is outside this frame\.$/, (name) => [name, "The resting prop is in the frame", "It is outside the frame", VIEW]],
  [/^(.+): head cropped or insufficient headroom\.$/, (name) => [name, "The whole head is in the frame", "It is cropped or too close to the edge", VIEW]],
  [/^(.+): head obstructed\.$/, (name) => [name, "Head is in clear view", "The head is hidden", VIEW]],
  [/^(.+): subject is very small in the wide shot\.$/, (name) => [name, "Easy to see in the wide shot", "Very small", VIEW]],
  [/^(.+): hidden behind another character\.$/, (name) => [name, "In clear view", "Partly hidden behind another character", VIEW]],
  [/^(.+): face is turned away from the camera\.$/, (name) => [name, "Face is toward the camera", "Turned away", VIEW]],
  [/^(.+): mostly hidden (by the scenery|behind .+), and no clearer camera was found\.$/, (name, cause) => [name, "In clear view", `Mostly hidden ${cause}. No clearer automatic camera was found`, VIEW]],
  [/^(.+): scenery in front of them fills much of the frame, and no clearer camera was found\.$/, (name) => [name, "Little stands in front of them", "Scenery in front fills much of the frame. No clearer automatic camera was found", VIEW]],
  [/^(.+): view obstructed\.$/, (name) => [name, "In clear view", "Something is in front of it", VIEW]],
  [/^(.+) is outside the frame\.$/, (name) => [name === "Over-shoulder foreground character" ? "Foreground character" : name, "In the frame", "Outside the frame", VIEW]],
  [/^Over-shoulder foreground character is obstructed\.$/, () => ["Foreground character", "In clear view", "Hidden by something", VIEW]],
  [/^Over-shoulder shot requires a second character; using medium framing\.$/, () => ["Camera", "Over-shoulder shot", "Medium shot, because there is no second character", "Choose another shot type, or generate the scenes again."]],
  [/^Expected shot region is cropped\.$/, () => ["Camera", "The whole subject fits the frame", "Part of it is cropped", VIEW]],
  [/^Expected subject is too (small|large) for this shot size\.$/, (size) => ["Camera", "The subject fills the frame as this shot size needs", `The subject is too ${size}`, VIEW]],
  [/^Camera intersects scene geometry\.$/, () => ["Camera", "Clear of objects and people", "Inside an object or a person", CAMERA], "camera-inside"],
  [/^Camera crosses the dialogue axis\.$/, () => ["Camera", "Stays on one side of the two speakers", "On the other side, so they may seem to swap places", VIEW]],
  [/^Camera adjusted to the actual location bounds; framing revalidated\.$/, () => ["Camera", "At the planned distance", "Moved to stay inside the location", VIEW]],

  [/^(.+): left resting here by (.+), who is not in this scene, so it is not shown\.$/, (prop, name) => [prop, `Still resting where ${name} left it`, `Not drawn, because ${name} is not in this scene`, "If the prop should be seen, check the final image by eye."]],
  [/^(.+): was left resting in another location and is not carried here first\.$/, (prop) => [prop, "Carried here before it rests here", "It was last left in another location", HOLDING]],
  [/^(.+): passes from (.+) to (.+) without an offer between them\.$/, (prop, from, to) => [prop, `${from} offers it to ${to} first`, `${to} has it without an offer`, HOLDING]],
  [/^(.+): last held by (.+) and no longer held, so it is not shown\./, (prop, name) => [prop, `Still held by ${name}, or put down`, "Nobody holds it, so it is not drawn", "If it was put down, set its hold to rest."]],
  [/^Not shown in the blocking frame: (.+)\.$/, (part) => ["Action", part, "The 3D frame cannot show this part", "Nothing to change here. The prompt says so. Check it in the final image."]],
  [/^Action not checked: /, () => ["Action", "Known which parts of the action the 3D frame cannot show", "The plan does not say", "Compare the action with the 3D frame by eye, or generate the scenes again."]],
  [/^Scene lighting: the plan says "([^]+)" but does not mark a change, so the earlier lighting is kept\.$/, (text) => ["Scene lighting", text, "The earlier lighting is kept, because the plan does not mark a change", "Edit the lighting if it should change here."]],
  [/^Dialogue is not in the language of the narrative;/, () => ["Dialogue", "In the language of the story", "In another language", "Restore the original wording."]],
  [/^(Shot action|Scene lighting|Life of the place) is not in English;/, (field) => [field, "Written in English", "Written in another language", "Rewrite it before using the Flow prompt."]],

  [/^Scale — (.+) appears (\S+%) of its width in the master image\.$/, (part, ratio) => [part, "Same width as in the master image", `${ratio} of that width`, LOCATION]],
  [/^Placement — (.+) is (\S+%) of the frame away from its position in the master image\.$/, (part, shift) => [part, "Same position as in the master image", `${shift} of the frame away from it`, LOCATION]],
  [/^Architecture — "(.+)" stopped up to (.+ m) below the pitched roof;/, (wall, gap) => [wall, "Reaches the roof", `Stopped up to ${gap} below it, so the gap was closed`, "If it is really open there, analyze the location again with an opening."]],
  [/^Architecture — gap of up to (.+ m) between "(.+)" and the roof;/, (gap, wall) => [wall, "Reaches the roof", `A gap of up to ${gap}`, LOCATION]],
  [/^Architecture — (.+) reported represented but no valid part was compiled\.$/, (kind) => [`Location · ${kind}`, "Built in 3D", "Reported as built, but no valid part was made", LOCATION]],
  [/^Architecture — (\S+) (omitted|partial): (.+?)\.?$/, (kind, state, note) => [`Location · ${kind}`, "Built in 3D as in the master image", `${state === "omitted" ? "Not built" : "Only partly built"}: ${note}`, LOCATION]],
  [/^Architecture — omitted: (.+?)\.?$/, (detail) => ["Location", detail, "Not built in 3D", LOCATION]],
  [/^Architectural review missing(?:: (.+)\.|;.*)$/, (kind) => [kind ? `Location · ${kind}` : "Location", "Checked against the master image", "The analysis did not check it", LOCATION]],
  [/^Opening "(.+)" intersects solid wall "(.+)";/, (opening, wall) => [opening, "An open gap in the wall", `Blocked by ${wall}`, LOCATION]],
  [/^Unsupported shape for (.+); using a box\.$/, (part) => [part, "Its own shape", "Drawn as a box", LOCATION]],
  [/^Skipped invalid part (.+)$/, (part) => [part, "Built in 3D", "Skipped, because its data is invalid", LOCATION]],
  [/^Part limit exceeded; additional parts were omitted\.$/, () => ["Location", "Every part is built in 3D", "Too many parts, so some were left out", LOCATION]],
  [/^No ground found; added a guessed ground slab\.$/, () => ["Location · ground", "Taken from the master image", "Not found, so it was guessed", LOCATION]],
  [/^No room was found for this planned scenery: (.+)\.$/, (names) => ["Location · scenery", names, "Not drawn, because its area is taken or has no ground", LOCATION]],
  [/^Interior without walls; added a guessed back wall\.$/, () => ["Location · wall", "Taken from the master image", "Not found, so a back wall was guessed", LOCATION]],
];

/** What one message expects, what the 3D frame has instead, and how to fix it. Unknown wording is kept as it is. */
export function explain(message: string): Issue {
  for (const [pattern, describe] of RULES) {
    const match = pattern.exec(message);
    if (!match) continue;
    const [title, expected, actual, fix] = describe(...match.slice(1));
    return { title, expected, actual, fix };
  }
  return { title: "Note", actual: message };
}

const FRAME_FAILED: Issue = { title: "3D frame", expected: "Drawn and checked", actual: "Could not be drawn, so nothing in this shot was checked", fix: "Reload the page. If it fails again, check that the browser can show 3D." };

/** The code of a message that can block a shot, and the names in it. */
export function issueCode(message: string): { code: string; names: string[] } | null {
  for (const [pattern, , code] of RULES) {
    const match = code && pattern.exec(message);
    if (match) return { code, names: match.slice(1) };
  }
  return null;
}

type Blocking = { failed: boolean; missing: string[]; reasons: string[] };

/** One message per reason the shot is not ready. Staging can join two reasons in one message. */
export function blockingMessages({ missing, reasons }: Omit<Blocking, "failed">): string[] {
  return [...missing.map((name) => `${name}: required in this shot but not visible.`), ...reasons.flatMap((text) => text.split(/(?<=(?:an anchor|or placement)\.) /))];
}

/** Everything that keeps the shot from being ready. */
export function mustFix({ failed, missing, reasons }: Blocking): Issue[] {
  if (failed) return [FRAME_FAILED, ...reasons.map(explain)];
  return blockingMessages({ missing, reasons }).map(explain);
}

const key = (issue: Issue) => `${issue.title}\n${issue.expected ?? issue.actual}`;

/** Notes a person may accept, without those already listed under Must fix. */
export function checks(messages: string[], blocking: Issue[] = []): Issue[] {
  const seen = new Set(blocking.map(key));
  return messages.map(explain).filter((issue) => !seen.has(key(issue)) && Boolean(seen.add(key(issue))));
}
