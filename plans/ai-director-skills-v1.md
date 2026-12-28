# AI Director Professional Skills V1: သုတေသနနဲ့ design (2026-12-28)

Status: **2026-12-28 မှာ approve ရပြီး implement လုပ်ပြီး** (C1, C2 ပါ၊ **C3 ရွှေ့ဆိုင်း**)။ Live A/B စမ်းပြီး (ရလဒ် ရောနေတယ်)၊ **production pilot အတွက် approve ရပြီး V1 development ပိတ်ပြီး**။ Baseline `f908cd6`။ နောက်ဆုံး အခြေအနေက `history/3d-continuity-poc.md` ရဲ့ "Director skills" မှာ။

## 1. အဓိက တွေ့ရှိချက်

1. **Director မှာ အားနည်းတာက ရုပ်ရှင်သဘောတရားထက် "ဒီစနစ်ထဲမှာ ဘယ်လို ဖော်ပြရမလဲ" ဆိုတာ ဖြစ်တယ်။** Saved plan နှစ်ခု (shot 57) မှာ မြင်တာကနေ တုံ့ပြန်တာ၊ နားထောင်သူရဲ့ မျက်နှာ၊ ပစ္စည်းနဲ့ ခံစားချက်ပြတာတွေ ပါပြီးသား။ မပါတာက camera ကို code က ဘယ်လိုတွက်လဲ၊ နှစ်ယောက်ကို ဘယ်လို နီးအောင်ထားမလဲ၊ ဘယ်စာက ပုံထဲ ရောက်လဲ ဆိုတာတွေ။
2. ဒါကြောင့် skill တစ်ခုစီကို နှစ်ပိုင်း ခွဲထားတယ်။ **`Craft`** = လွတ်လပ်စွာ သုံးနိုင်တဲ့ ပညာ။ **`Here`** = ဒီစနစ်ရဲ့ အတည်ပြုပြီး အချက်။
3. Skill တွေကို **လက်ရှိ request တစ်ခုတည်းထဲ** စာသားအဖြစ် ထည့်ရုံပဲ။ Agent အသစ်၊ inference အသစ်၊ schema၊ worker၊ database ပြောင်းစရာ မလိုဘူး။

## 2. လက်ရှိ Director knowledge inventory

### Inference ထဲ ဘယ်လို ရောက်လဲ

`route.ts` (`case "scenes"`) က စာတစ်ကြောင်းတည်း ဆောက်တယ် → worker → `claude -p` (`--tools ""`, `--disable-slash-commands`, `--setting-sources project`, ဗလာ temp folder) သို့မဟုတ် `codex exec` (ဗလာ folder, `--ignore-user-config`, shell ပိတ်) → `sceneSchema` JSON → `mergeScenes`။

**ဆိုလိုတာ:** repo ထဲ `SKILL.md` ထားရုံနဲ့ Director က ဘယ်တော့မှ မမြင်ဘူး။ Prompt စာသားထဲ ပါမှ ရောက်တယ်။

| Prompt အပိုင်း (ဆီမီးဇာတ်လမ်း, 2026-12-28 run) | Characters |
| --- | --- |
| ညွှန်ကြားချက် | 5,826 (12%)၊ အခု `REQUIRED_RULE` ပါပြီး 6,829 လောက် |
| Context (အဓိကက part 386 ခုရဲ့ စာရင်း) | 41,266 (84%) |
| Narrative | 1,925 (4%) |

### ရှိပြီးသား knowledge

| နေရာ | ပါတာ | အကဲဖြတ်ချက် |
| --- | --- | --- |
| `PACING_RULE` | ဇာတ်လမ်းအရေးပါမှု၊ scene ခွဲပုံ၊ shot တိုင်းရဲ့ တန်ဖိုး | **အားကောင်း။** ပြန်မရေးဘဲ ထားမယ် |
| `REQUIRED_RULE` | ဘယ်သူ မြင်ရမလဲ | အားကောင်း (live AI နဲ့ မစစ်ရသေး) |
| `HANDS_RULE` | ပစ္စည်းကိုင်/ချ | နည်းပညာအရ လို၊ ရှည်ပြီး ထပ်နေတာ ရှိ |
| `UNSHOWN_RULE`, `LANGUAGE_RULE`, `LOCATION_RULE` | Field အဓိပ္ပာယ်၊ မပြနိုင်တာ | လို |
| `route.ts` inline စာ | Placement, movement, pose, focus, lighting | Field အဓိပ္ပာယ်နဲ့ ဖန်တီးမှု ညွှန်ကြားချက် ရောနေ |
| `lib/prompts/shared.ts`, `storyboard*.ts` | Screen direction, lighting, shot economy, establishing | 3D Director က **မသုံးဘူး**။ Shot limit နဲ့ camera rotation ပါလို့ ကူးမယူဘူး |
| `lib/3d-blocking-planner.ts`, `palace-director.js` | Legacy PoC director | မသုံးဘူး |

### ထပ်နေတာ

- Language စည်းမျဉ်း 3 နေရာ (prompt, worker system prompt, schema)။ Provider နှစ်မျိုးအတွက် ရည်ရွယ်ထားလို့ မထိဘူး။
- ပစ္စည်းကိုင်ထားတာ: inline စာနဲ့ `HANDS_RULE` နှစ်နေရာ။
- `focusId` အဓိပ္ပာယ်: inline စာနဲ့ `REQUIRED_RULE`။ ဖြည့်စွက်တာမို့ ထားမယ်။
- "Return all scenes and all shots" နဲ့ `PACING_RULE` ရဲ့ နောက်ဆုံးကြောင်း။

### မလိုအပ်တဲ့ ကန့်သတ်ချက်

| # | လက်ရှိ စာ | ပြဿနာ | အဆိုပြုချက် |
| --- | --- | --- | --- |
| R1 | Lighting ကို time/weather မပြောင်းရင် ထပ်သုံး၊ **narrative ပြောင်းမှ** ပြောင်း | အလင်းနဲ့ ဇာတ်လမ်းပြောခွင့် ပိတ်ထား။ Scene 26 ခုမှာ location တစ်ခုစီ စာသား 1 မျိုး ကနေ 2 မျိုးပဲ | `light` skill နဲ့ အစားထိုး။ Director ဆုံးဖြတ် |
| R2 | ရောက်လာရင် walk နဲ့ တံခါးမှာ၊ ထွက်ရင် walk နဲ့ ထွက်ပေါက်မှာ | ဇာတ်လမ်းပြောပုံကို ညွှန်ထား (history မှာ မှတ်ပြီးသား) | "ဝင်/ထွက်တာကို **ပြချင်ရင်** ဒီလို ရေး" လို့ ပြောင်း |
| R3 | ပစ္စည်းချတာကို ပြီးသွားပြီလို့ပဲ ရေး | Still frame ရဲ့ ကန့်သတ်ချက်အစစ် | မပြောင်း |

## 3. လိုအပ်ချက် (saved plan နဲ့ code က အထောက်အထား)

| # | ကွက်လပ် | အထောက်အထား | Skill |
| --- | --- | --- | --- |
| G1 | ထိတွေ့/ကူညီတဲ့ နှစ်ယောက် ဝေးနေ | ဆီမီး S7, S8 မှာ `left` နဲ့ `right` ထားလို့ **3.7 m** ကွာ။ Location 6 ခုမှာ စမ်းတော့ placement တူရင် 1.5 m အတွင်း **87–96%**၊ ဘက်ဆန့်ကျင်ရင် **0%** | `blocking` |
| G2 | နေရာကို ပြတဲ့ wide မှာ camera က လူကို ဗဟိုပြု | Wide 14 ခုလုံးမှာ actor ပါ၊ 5 ခုက နေရာ/အရာဝတ္ထုအကြောင်း။ Actor မပါတဲ့ scene ဆို location ရဲ့ မူလ camera ရပြီး နောက် scene တွေရဲ့ staging မပြောင်း (စမ်းပြီး) | `camera` |
| G3 | မရနိုင်တဲ့ angle ကို ဘယ်လို အစီရင်ခံမလဲ မသိ | Schema မှာ type 4 မျိုးပဲ | `camera` |
| G4 | ဘယ်စာက ပုံထဲ ရောက်လဲ မသိ | Flow prompt က `shot.action` ပဲ သုံး။ Scene action နဲ့ dialogue မပါ | `emotion` |
| G5 | ပစ္စည်းကို စားပွဲပေါ်မှာလို့ ရေး၊ ပုံမှာ ကြမ်းပေါ်မှာ | ဆီမီး S17.1, S18.7 | `blocking` |
| G6 | အလင်းက ဇာတ်လမ်းနဲ့ မပြောင်း | R1 | `light` |
| G7 | ပရိသတ် ဘာသိလဲ၊ ဘယ်သူ့အမြင်လဲ ဆိုတာ မပါ | Prompt ထဲ လုံးဝမရှိ | `story` |
| G8 | လူအသစ် ဝင်လာရင် နေရာဆက်စပ်မှု ပျောက် | ဆီမီး S11 မှာ ရွာသား ပေါ်လာပေမဲ့ နှစ်ယောက်အတူ ပြတဲ့ wide မပါ | `space` |

## 4. Skill files

```
lib/production-3d/director-skills/
  index.ts      နိဒါန်း + skill 6 ခုကို စီပြီး DIRECTOR_SKILLS ထုတ်
  story.ts      Narrative direction + editing/pacing (PACING_RULE ကို ဖြည့်)
  camera.ts     Cinematography + composition
  blocking.ts   Actor blocking + interaction
  emotion.ts    Visual storytelling + emotional direction
  space.ts      Spatial continuity
  light.ts      Lighting + mood
```

- **`.md` မဟုတ်ဘဲ `.ts`:** Docker image မှာ `lib/` မပါလို့ runtime မှာ `.md` ဖတ်ရင် ပျက်မယ်။ Repo ရဲ့ prompt တွေကလည်း `lib/prompts/*.ts` ပုံစံပဲ။ Loader/dependency မလိုဘူး။
- **အားလုံး အမြဲထည့်:** Request တစ်ခုတည်းက ဇာတ်လမ်းတစ်ခုလုံးကို စီစဉ်တာမို့ skill ရွေးထည့်တဲ့ အဆင့် မလိုဘူး။
- Source ကိုးကားချက်တွေကို prompt ထဲ မထည့်ဘဲ history မှာ ထားမယ်။

### `index.ts` နိဒါန်း

```text skill:index
DIRECTOR SKILLS. You direct this film. "Craft" is professional knowledge to judge with, not rules to satisfy: use what serves this story and depart from any of it when the story is stronger for it. "Here" describes how this system turns your plan into frames.
```

### `story.ts`

```text skill:story
STORY AND RHYTHM. Craft: Watch the story as someone seeing it for the first time. At each moment, what do they know, what do they want to see next, and what should they feel? Decide whose experience they share, and where they may know more than a character does, because that gap creates suspense. A shot can raise a question, a wish or a worry that the next one answers, delays or overturns. Let images carry what they can, and leave to words what only words can do. Stay with a moment while it still gives something and leave when it has given it; stillness is a choice too. When they pull apart, feeling and story usually matter more than smooth continuity.
Here: You plan still frames in order. Their order and content are your editing tools; the plan has no field for duration, transitions, sound or camera movement.
```

| Finding | Source | Prompt ထဲ ရှိလား |
| --- | --- | --- |
| Shot တိုင်းကို ပရိသတ်အမြင်နဲ့ စစ် | S2 | မရှိ |
| ပရိသတ်က ဇာတ်ကောင်ထက် ပိုသိတာ (dramatic irony) | S3 | မရှိ |
| Shot တစ်ခုက နောက် shot ကို ကြည့်ချင်စိတ် ဖြစ်စေ | S1, S4 | မရှိ |
| ပြတာကို အရင်၊ ပြောတာကို နောက် | S3 | မရှိ |
| အချက်အလက် ကုန်မှ ဖြတ်၊ ကိုင်ထားတာလည်း ရွေးချယ်မှု | S6, S7 | တစ်စိတ်တစ်ပိုင်း ("deliberate pause") |
| ခံစားချက်နဲ့ ဇာတ်လမ်းက continuity ထက် ဦးစား | S5, S7 | မရှိ |

### `camera.ts`

```text skill:camera
CAMERA AND COMPOSITION. Craft: Choose a frame for what the viewer should notice and feel. Closeness can draw them into a person's mind, most of all when the face shows something; distance can give place, scale, isolation or the space between people. No size has a fixed meaning: the story around the shot decides it. Think of the neighboring shots too, because a change of size or subject is itself noticed.
Here: The four types are the only framings. wide shows whole figures and is built around the people in requiredIds; when that list is empty, it is still built around everyone in the scene, but nobody is checked for. In a scene where nobody is present, wide shows the location's own reference view. This is how the frame is computed, not a reason to split a scene or leave out anyone who belongs in it: a wide shot with people can still be about the place, and a part named in focusId counts in its framing. medium shows a person from head to hips and close-up shows head and upper body; both also take in everyone else in requiredIds. A close-up whose focusId is a prop held or at rest is framed on that prop. A medium or close-up whose focusId is a part is framed on that object only when requiredIds is empty; otherwise it is built around the people. A part of kind ground, platform or opening gives the reference view instead. over-shoulder looks past shoulderId at focusId, and both have to be in the scene. Code sets the side, angle, height and lens. For a medium or close-up of a person it starts near the front of them, so facingId also affects what lies behind them. A particular side, angle, height or lens effect cannot be requested in this plan, and the camera does not read such wording in an action.
```

| Finding | Source | မှတ်ချက် |
| --- | --- | --- |
| Close-up က intimacy၊ အဝေးက အကွာအဝေး | S11 | သမားရိုးကျ အမြင် |
| မျက်နှာမှာ ခံစားချက် ပါတဲ့ close-up က ဇာတ်ကောင်ရဲ့ စိတ်ကို ပိုတွေးစေ | S12 | Animation တစ်ကား၊ လူ 136 ယောက်။ **Close-up တိုင်း အလုပ်ဖြစ်တယ်လို့ မဆိုနိုင်** |
| အရွယ်အစားနဲ့ composition ကို ပြောင်းလဲ | S4 | Director တစ်ယောက်ရဲ့ အလေ့အထ |
| Rule of thirds စတာ အစပဲ၊ စည်းမျဉ်း မဟုတ် | S11 | Code က composition တွက်လို့ skill ထဲ မထည့် |

### `blocking.ts`

```text skill:blocking
BLOCKING AND INTERACTION. Craft: Staging tells story. How near people are, who faces whom and who turns away, who sits while another stands, and who crosses the space can show trust, respect, need or unease before anyone speaks. None of these has one fixed meaning; the relationship decides. When something changes between people, consider letting their positions change with it, and let the viewer see that change. A clear face turned to the viewer, a speaker or an active hand tends to draw the eye, so decide who gets it.
Here: Part, placement, pose, facingId and held stay the same for a whole scene. left, right, in-front and behind are sides of the part, not of the picture, so people on different sides of one part usually stand well apart. When a moment needs people near each other, such as to touch, support or comfort, a useful technique is to give them the same object as part, the same placement beside it, and each other as facingId. This usually brings them close but is not a guarantee: the object, the free floor and the other people decide the distance. The same broad ground does not bring them close by itself. With offer, code tries to bring the giver within reach of the character in facingId. Code also chooses where a prop at rest lies: a clear level spot near its owner on a part of kind ground, platform or seat, not on other objects.
```

| Finding | Source | မှတ်ချက် |
| --- | --- | --- |
| Staging = ကိုယ်ခန္ဓာတွေရဲ့ ဆက်စပ်အနေအထား၊ အဓိပ္ပာယ်ရှိမှ ပြောင်း | S10 | |
| နေရာဖလှယ်/ရွှေ့တာက ဇာတ်လမ်းကို ဖော်ပြ | S8 | |
| မျက်နှာ၊ လက်၊ ပြောနေသူက အာရုံဆွဲ၊ ကျောပေးတာက အာရုံလွှဲ | S9 | |
| အကွာအဝေးက ဆက်ဆံရေးကို ပြ | S13 | |
| ထိုင်/ရပ် အမြင့်ကွာခြားမှု | S10 (အနည်းငယ်) | **အထောက်အထား အားနည်း**။ "can show" လို့ပဲ ရေးထား |

### `emotion.ts`

```text skill:emotion
VISUAL STORYTELLING AND EMOTION. Craft: Feeling reads best when the viewer sees what causes it and what it does to someone. A look, what it meets and the face that answers can say more than a line, and the reaction may matter more than the act, so choose whose face carries the moment. Describe behavior the viewer can see, in the eyes, mouth, breath, shoulders or hands, rather than only naming the emotion. Restraint can be strong when the shots around it give it meaning. An object used, given or left behind can carry what nobody says.
Here: Of the words you write, the shot's action, its unshown entries and the scene's lighting go into the final image prompt. The scene's action and dialogue do not, so expression, gaze and manner reach the image through the shot's action. The blocking frame draws no facial expression.
```

| Finding | Source | မှတ်ချက် |
| --- | --- | --- |
| Reaction က အဓိပ္ပာယ် ဆောင် | S7, S14 | |
| ဘေးက shot တွေက မျက်နှာကို အဓိပ္ပာယ်ပေး (Kuleshov) | S14, X1 | သုတေသနရလဒ် ရောနေ။ "can be strong" လို့ပဲ ရေးထား |
| Prop က စကားမပါဘဲ beat ကို ပြော | S15, S10 | |
| Gaze က နောက် shot ကို မေးခွန်း ဖြစ်စေ | S16 | သုတေသန အခြေခံ |

### `space.ts`

```text skill:space
SPACE AND CONTINUITY. Craft: Let viewers learn where people are in relation to each other before it matters, and renew it when someone joins, leaves or moves. This need not be the first shot; holding the layout back is also a choice. In a conversation, clear positions and looks that meet help more than a complete map of the place. A character's look can lead to the next shot's subject. Broken continuity can unsettle, so use it on purpose.
Here: Between consecutive scenes in one location, code keeps the position of anyone whose movement is stay. People turn toward their facingId, so two people who name each other look at each other, though a seat with a fixed front limits how far they turn. You are given the names and kinds of parts, not their positions or sizes. Exact distances, what hides what, and left or right of the picture come from code, so an action that states them may contradict the frame.
```

| Finding | Source | မှတ်ချက် |
| --- | --- | --- |
| နေရာအနေအထားကို ပြ၊ လိုရင် ပြန်ပြ | S1, S14 | |
| Eyeline ဆုံတာနဲ့ screen position ရှင်းတာက အရေးကြီး၊ မြေပုံအပြည့် မလို | S16 | **ကွဲလွဲချက်:** S14 က 180° ကို အခြေခံစည်းမျဉ်းလို့ ဆို၊ S16 က ပရိသတ် မကြာခဏ သတိမထားမိလို့ ဆို။ လက်ရှိ code က note ပဲ ပြပြီး မပိတ်တာနဲ့ ကိုက် |
| Continuity ချိုးတာက ရည်ရွယ်ချက်ရှိရင် ရ | S5, S14, S16 | |

### `light.ts` (inline lighting စာကို အစားထိုး)

```text skill:light
LIGHT AND MOOD. Craft: Light tells the hour, shapes the mood and leads the eye, and it can change as the story does. It convinces when it comes from something in the world of the scene, such as the sky, a doorway, a fire or a lamp. Darkness works best when what matters can still be read. Describe what someone standing there would see: where the light comes from, what it reaches and what stays in shadow.
Here: Every scene needs a lighting description. It holds for the whole scene and goes into the final image prompt. Start from the location's lighting, and repeat the wording while the light stays the same. When you decide that it changes, write the new light and set lightingChanges to true; otherwise the earlier light at that place is kept. Light that changes within a scene or matters in one shot can be told in that shot's action.
```

| Finding | Source | မှတ်ချက် |
| --- | --- | --- |
| အလင်းမှာ အကြောင်းရင်း ရှိရ | S11, S17 | |
| အမှောင်ထဲမှာလည်း ဖတ်လို့ရရ | S17, S18 | |
| အလင်းက ဇာတ်လမ်း/ခံစားချက်နဲ့ ပြောင်း | S19, S20 | **လက်ရှိ R1 နဲ့ ဆန့်ကျင်** |
| ဖက်ရှင်မဟုတ်၊ ဇာတ်လမ်းအတွက် ရွေး | S20 | |

## 5. Integration (အနည်းဆုံး)

1. Folder အသစ် ဆောက်၊ `route.ts` မှာ `PACING_RULE + "\n" + DIRECTOR_SKILLS + "\n" + ...` ထည့်။
2. Inline စာထဲက 3 ကြောင်း ဖယ်: lighting စာကြောင်း၊ "Characters may be absent in establishing shots"၊ "Return all scenes and all shots"။
3. R2 ကို "To show an arrival… / To show a departure…" လို့ ပြောင်း။
4. `*_RULE` တွေ၊ schema၊ `mergeScenes`၊ worker၊ `repair.ts` မထိ။ Worker က prompt ကို အတိုင်း ပို့တာမို့ skill အတွက် restart မလို (အရင် `requiredIds` schema အတွက်တော့ လိုဆဲ)။

**Prompt တိုးမှု:** skill စာ 6,744 characters၊ inline စာ -272၊ အသားတင် **+6,472**။ Token မတိုင်းထား။

**မှတ်တမ်းတင်ထားတဲ့ ဆုံးဖြတ်ချက်နဲ့ ထိတဲ့အချက် (approval လို)**

- **C1.** `AGENTS.md` မှာ instructions က "may not prescribe how to tell the story" လို့ ရေးထား။ Craft က ရွေးချယ်စရာအဖြစ်ပဲ ရေးထားပေမဲ့ ဒီစာကြောင်း ထည့်ဖို့ အဆိုပြုတယ်: *"Director skills may offer craft knowledge as options, never as requirements."*
- **C2.** R1: lighting ပြောင်းခွင့်ကို "narrative ပြောင်းမှ" ကနေ "Director ဆုံးဖြတ်" လို့ ပြောင်း။ Code ရဲ့ `lightingChanges` အလုပ်လုပ်ပုံ မပြောင်း။
- **C3. ရွှေ့ဆိုင်း။** `handConflicts` က `unshown` မှာ entry တစ်ခုခု ရှိတာနဲ့ gesture ပါတယ်လို့ ယူတယ်။ `"Camera: …"` ရေးရင် လက်ကိစ္စ မပါတဲ့ shot မှာ မှားတဲ့ "Needs review" ထွက်တာ test နဲ့ အတည်ပြုပြီး။ Skill က angle ကို ဒီ plan မှာ တောင်းလို့ မရကြောင်းပဲ ပြောတယ်။
- Camera-angle field ထည့်တာကို 2026-12-23 မှာ ပယ်ထားပြီးသား။ ဒီ design က **မထည့်ဘူး**။

## 6. တွေ့ရှိတဲ့ code defect (skill နဲ့ မဖုံးသင့်)

`lightingForScene` (`lib/production-3d/shot.js:6`) က lighting စာထဲ `soft` ဆိုတဲ့ စာလုံးတွေ့ရင် 3D frame ကို အုံ့ဆိုင်းတဲ့ အလင်း ပြောင်းတယ်။ "soft-edged shadows" ဆိုတဲ့ နေသာတဲ့ အလင်းလည်း ပါသွားတယ်။ Saved scene **26 ခုမှာ 26 ခုလုံး** ဖြစ်နေပြီး location ရဲ့ တိုင်းထားတဲ့ နေရောင်အား (location အလိုက် 1.1 ကနေ 2.8) က 0.8 ဖြစ်သွားတယ်။

ပြင်ရင် saved project တွေရဲ့ frame အလင်း ပြောင်းမှာမို့ **သီးခြား checkpoint** ဖြစ်သင့်တယ်။ Skill V1 ကို မပိတ်ထားဘူး။

## 7. Validation plan

**အဆင့် 1: AI မသုံး**

- Skill 6 ခုလုံး request ထဲ တစ်ကြိမ်စီ ပါ၊ `*_RULE` အားလုံး ကျန်၊ ဖယ်ထားတဲ့စာ မကျန်။
- `Craft` မှာ ဂဏန်း၊ "must/always/never"၊ shot type အစီအစဉ်၊ ဇာတ်လမ်း/ဇာတ်ကောင်/နေရာနာမည် မပါ။
- **`Here` အချက်တိုင်းကို code နဲ့ ချိတ်တဲ့ test**: placement တူရင် နီး၊ actor မပါတဲ့ wide က reference camera၊ type 4 မျိုး၊ `requiredIds: []` မှာ object ကို ဗဟိုပြု၊ prompt ထဲ `shot.action` ပဲ ပါ။ Code ပြောင်းရင် skill မှားနေတာကို test က ဖမ်းမယ်။
- Full suite, `tsc`, ESLint။ Plan/camera code မထိလို့ saved shot တွေ မပြောင်းရ။

**အဆင့် 2: AI (သီးခြား approval လို)**

- ဇာတ်လမ်း 2 ပုဒ် × (လက်ရှိ prompt, skill ပါတဲ့ prompt) = **request 4 ခု**။ Isolated copy၊ model/effort တူ၊ retry မရှိ။ လက်ရှိ prompt ကိုပါ run ရတာက `requiredIds` ပြီးနောက် baseline မရှိသေးလို့။
- Frame sheet ကို A/B နာမည်ဝှက်ပြီး ပြမယ်။ ဘယ်ဟာက ပိုကောင်းလဲ ကိုယ်တိုင် ဆုံးဖြတ်ပါ။

| စစ်မယ့်အရာ | အောင်မြင်တယ်လို့ ယူမယ့်အခြေအနေ |
| --- | --- |
| ဖြစ်ရပ်၊ dialogue | တစ်ခုမှ မပျောက် |
| Must fix, plan conflict | baseline ထက် မများ |
| ထိတွေ့တဲ့ နှစ်ယောက် (G1) | နီးပြီး နှစ်ယောက်လုံး မြင်ရ |
| နေရာ shot (G2), prop နေရာ (G5) | Action နဲ့ frame ကိုက်။ နေရာ shot ရဖို့ scene ကို အပိုခွဲတာ၊ လိုအပ်တဲ့လူကို ဖယ်တာ မရှိ |
| လွတ်လပ်မှု | ဇာတ်လမ်းနှစ်ပုဒ်ရဲ့ shot အစီအစဉ် ပုံသေ မဖြစ် |
| ခံစားချက်၊ pacing၊ အလင်း | Blind visual review |
| ကြာချိန် | 240 s limit အတွင်း (အရင် ဆီမီး run 124 s) |

တစ်ကြိမ်စီပဲမို့ ကံတရားကို မခွဲနိုင်ဘူး။ ရလဒ် ရောရင် skill တစ်ခုချင်း ဖယ်ပြီး စစ်ဖို့ အဆိုပြုမယ်။ Rollback က `route.ts` မှာ constant ဖယ်ရုံပဲ။

## 8. Source register

ဖတ်ပုံ: **F** = စာမျက်နှာ အပြည့်၊ **P** = တစ်စိတ်တစ်ပိုင်းကို အကျဉ်းချုပ်ကနေ၊ **L** = မူရင်း PDF ထဲက သက်ဆိုင်ရာ အခန်းတွေကို တိုက်ရိုက်။

| ID | Source | အမျိုးအစား | ဖတ်ပုံ |
| --- | --- | --- | --- |
| S1 | Mackendrick, [Winged Witness](https://thestickingplace.com/alexander-mackendrick/invisible-imaginary-ubiquitous-winged-witness/) | Director, CalArts သင်ကြားရေး | F |
| S2 | Mackendrick, [Shoes of the Audience](https://thestickingplace.com/alexander-mackendrick/shoes-of-the-audience/) | အထက်ပါအတိုင်း | F |
| S3 | Mackendrick, [Slogans for the Screenwriter's Wall](https://thestickingplace.com/alexander-mackendrick/slogans-for-the-screenwriters-wall/) | အထက်ပါအတိုင်း | F |
| S4 | [Jonathan Demme interview](https://www.dga.org/craft/dgaq/issues/1501-winter-2015/dga-interview-jonathan-demme), DGA Quarterly 2015 | Directors Guild of America | F |
| S5 | Walter Murch, [practical approach to the six rules](https://www.webofstories.com/play/56728?o=MS), Web of Stories | Editor ကိုယ်တိုင် ပြော | F |
| S6 | [Murch နဲ့ Anne Coates](https://www.filmsound.org/murch/coates.htm), 2000 | Editor နှစ်ဦး | F |
| S7 | [Thelma Schoonmaker interview](https://www.filmcomment.com/interview-thelma-schoonmaker/), Film Comment 2014 | Editor | F |
| S8 | David Bordwell, [The Cross](https://www.davidbordwell.net/blog/2010/06/01/the-cross/), 2010 | Film scholar | P |
| S9 | David Bordwell, [Hands (and faces) across the table](https://www.davidbordwell.net/blog/2008/02/13/hands-and-faces-across-the-table/), 2008 | Film scholar | P |
| S10 | [Introduction to Film & TV: Mise en scène](https://open.library.okstate.edu/introfilmtv/part/mise-en-scene/), Oklahoma State open library | တက္ကသိုလ် textbook | P |
| S11 | Sharman, [Moving Pictures: Cinematography](https://uark.pressbooks.pub/movingpictures/chapter/cinematography/), University of Arkansas | တက္ကသိုလ် textbook | P |
| S12 | Rooney & Bálint 2018, [Watching More Closely](https://www.frontiersin.org/articles/10.3389/fpsyg.2017.02349/full) | Peer-reviewed | P |
| S13 | [Yale Film Analysis: Mise-en-scène](https://filmanalysis.yale.edu/?p=1671) | တက္ကသိုလ် | F |
| S14 | Sharman, [Moving Pictures: Editing](https://uark.pressbooks.pub/movingpictures/chapter/editing/) | တက္ကသိုလ် textbook | F |
| S15 | [Mackendrick overview](https://thestickingplace.com/alexander-mackendrick/) | CalArts သင်ကြားရေး | F |
| S16 | Tim J. Smith, [Attentional Theory of Cinematic Continuity](https://ualresearchonline.arts.ac.uk/id/eprint/21187/) | Research, author manuscript | L |
| S17 | [The Terminal List](https://theasc.com/article/the-terminal-list-3/), American Cinematographer 2022 | ASC | F |
| S18 | [Task](https://theasc.com/article/task-cinematography-disenhof/), American Cinematographer 2026 | ASC | F |
| S19 | [The Conformist](https://theasc.com/article/shadows-of-the-psyche-the-conformist/) (Storaro) | ASC | P |
| S20 | [Divinity](https://theasc.com/article/going-extreme-divinity/) (Hiele), 2023 | ASC | F |
| X1 | Barratt et al. 2016, [Kuleshov](https://pubmed.ncbi.nlm.nih.gov/27056181/) | Peer-reviewed | **စာမျက်နှာ မဖွင့်နိုင်**။ Search အကျဉ်းပဲ မြင်လို့ တစ်ခုတည်း အထောက်အထားအဖြစ် မသုံး |

မဖတ်နိုင်လို့ မသုံးထားတာ: Roger Deakins (IBC, Paris Review)၊ Bordwell *Figures Traced in Light* မိတ်ဆက်၊ Calbi et al. 2017။ StudioBinder, NoFilmSchool, Fiveable တို့ကို အထောက်အထားအဖြစ် မသုံးဘူး။

**တမင် မထည့်တဲ့ အချက်များ:** Murch ရဲ့ ရာခိုင်နှုန်းတွေ၊ rule of thirds၊ three-point lighting၊ မဖြစ်မနေ establishing shot၊ မဖြစ်မနေ 180° rule၊ low angle = အာဏာ ဆိုတဲ့ ပုံသေအဓိပ္ပာယ်၊ lens အကြံပြုချက်။ ပုံသေနည်း ဖြစ်လို့ သို့မဟုတ် စနစ်က မလုပ်နိုင်လို့။

## 9. ကန့်သတ်ချက်

- Skill တွေက Director ကို အမြဲ ပိုကောင်းစေတယ်လို့ **မဆိုနိုင်ဘူး**။ A/B မှာ ဆီမီး ပိုကောင်း၊ ရေအိုး ထင်ရှားတဲ့ တိုးတက်မှု မရှိ။ ဇာတ်လမ်းတစ်ပုဒ်စီကို configuration တစ်ခု တစ်ကြိမ်ပဲ။
- G1 ရဲ့ အကွာအဝေးကို ရပ်နေတဲ့ နှစ်ယောက်နဲ့ location 6 ခုမှာပဲ တိုင်းထားတယ်။ Placement တူရင်လည်း 4–13% က 1.5 m ထက် ဝေးနေတယ်။
- S1–S20 က အနောက်တိုင်း ရုပ်ရှင်အလေ့အထ များတယ်။ မြန်မာ/ဗုဒ္ဓဝင် ဇာတ်လမ်းပြောပုံအတွက် သီးသန့် source မရှာထားဘူး။
- Part စာရင်းက prompt ရဲ့ အကြီးဆုံးအပိုင်း။ လျှော့ဖို့ သီးခြား ကိစ္စ။
