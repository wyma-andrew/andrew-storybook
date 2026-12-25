# Google Flow validation package, with the water pot reference

The same five shots from the saved 21-shot AI Director plan as `../2026-12-25-flow-package-e400005/`, exported from the editor at `2a8f72a` in an isolated copy. No AI request, Google Flow generation, code change or geometry change was made.

| Shot | Content | Status | Images | Water pot reference | Warnings besides scale |
|---|---|---|---|---|---|
| [S1.3](./S1.3-water-pot-close-up/) | water pot close up | 3D ready | 4 | attached | Scale only |
| [S2.1](./S2.1-forest-wide/) | forest wide | 3D ready | 5 | attached | Camera crosses the dialogue axis. |
| [S2.3](./S2.3-over-the-shoulder/) | over the shoulder | 3D ready | 5 | attached | Camera crosses the dialogue axis. |
| [S4.1](./S4.1-monastery-arrival/) | monastery arrival | 3D ready | 4 | not attached, pot hidden | The Blessed One (Buddha): subject is very small in the wide shot.; Poor Young Man: held prop obstructed. |
| [S9.1](./S9.1-departure/) | departure | 3D ready | 5 | attached | Scale only |

Every shot also has two scale warnings about its location.

## How to use a shot folder

1. Attach the numbered images in number order. The 1280 x 720 Semantic Color frame is always image 1.
2. Paste `flow-prompt.txt` unchanged. It refers to the images by number and file name.
3. Read `review-status.md` first.

Start with S1.3, where the pot is the subject.

## Water pot reference

- It is a 3D render, not a photograph or an AI image. It uses the outer profile of the blocking vessel, 128 sides instead of 16, and a hollow inside. From the same camera, the two silhouettes differ by 0.73% of the pot's area.
- The terracotta color and surface follow the prop description. They were chosen for this render.
- The blocking size stays 0.28 m. The image itself carries no scale. Flow gets the size from image 1.
- The angular shoulder and belly come from the blocking profile. Flow may keep them, since the prompt asks it to match this design.
- `water-pot-reference-original.jpg` is the render before the editor compressed it on upload. The numbered copies in the shot folders are the ones to attach.

## Checks

- The image was in use right after upload. The only change requests sent were one image upload and the tab or shot selections. Nothing was approved.
- All frames, character images and material sheets are identical to the `e400005` package.
- Each prompt with a pot reference has one added line, for that image. The S4.1 prompt is unchanged.
- File numbers, the order in the editor and the image lines in each prompt match.
- The plan and both locations are unchanged after the export.

## Open before generating

- **S4.1** gives mixed instructions about the pot. See its review status.
- **S2.1 and S2.3** still carry the dialogue-axis warning.
- **Stone slab seat and Trailside stones** have no design image.
- The reference exists only in this package and the isolated copy. The original project does not have it.
