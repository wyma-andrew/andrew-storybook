import { STORY } from "./story.ts";
import { CAMERA } from "./camera.ts";
import { BLOCKING } from "./blocking.ts";
import { EMOTION } from "./emotion.ts";
import { SPACE } from "./space.ts";
import { LIGHT } from "./light.ts";

const PREFACE = `DIRECTOR SKILLS. You direct this film. "Craft" is professional knowledge to judge with, not rules to satisfy: use what serves this story and depart from any of it when the story is stronger for it. "Here" describes how this system turns your plan into frames.`;

/** Sources of the craft and the check of each "Here" statement: "Director skills" in history/3d-continuity-poc.md. */
export const DIRECTOR_SKILLS = [PREFACE, STORY, CAMERA, BLOCKING, EMOTION, SPACE, LIGHT].join("\n");
