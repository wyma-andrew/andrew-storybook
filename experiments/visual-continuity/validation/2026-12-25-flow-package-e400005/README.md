# Google Flow validation package

Five shots from the saved 21-shot AI Director plan, compiled and rendered with `e400005`. No AI request, Google Flow generation, code change or geometry change was made.

| Shot | Content | Status | Images | Warnings besides scale | No approved reference |
|---|---|---|---|---|---|
| [S1.3](./S1.3-water-pot-close-up/) | water pot close up | 3D ready | 3 | Scale only | Water Pot |
| [S2.1](./S2.1-forest-wide/) | forest wide | 3D ready | 4 | Camera crosses the dialogue axis. | Water Pot, Trailside stones |
| [S2.3](./S2.3-over-the-shoulder/) | over the shoulder | 3D ready | 4 | Camera crosses the dialogue axis. | Water Pot, Trailside stones |
| [S4.1](./S4.1-monastery-arrival/) | monastery arrival | 3D ready | 4 | The Blessed One (Buddha): subject is very small in the wide shot.; Poor Young Man: held prop obstructed. | Water Pot, Stone slab seat |
| [S9.1](./S9.1-departure/) | departure | 3D ready | 4 | Scale only | Water Pot, Stone slab seat |

## How to use a shot folder

1. Attach the numbered images in number order. The 1280 x 720 Semantic Color frame is always image 1.
2. Paste `flow-prompt.txt` unchanged. It refers to the images by number and file name.
3. Read `review-status.md` first.

## Open before generating

- **Water Pot has no approved reference image.** It affects all five shots, and S1.3 most. The pot may look different from shot to shot.
- **The pot's blocking shape is test data.** The vessel shape and 0.28 m size were set in the isolated validation copy. The original project has no handheld setup for the pot and does not contain this plan.
- **Stone slab seat and Trailside stones** have no approved design image either.
- **S4.1** gives mixed instructions about the pot. See its review status.
- **S2.1 and S2.3** still carry the dialogue-axis warning.

Every shot also has two scale warnings about the approved location.

## Sources

- Plan: `../2026-12-25-claude-opus-5-6-ba34fd5/compiled-project.json`
- Character images and material sheets: the files currently attached to the original project, copied unchanged.
