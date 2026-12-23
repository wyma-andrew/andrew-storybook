// P0 throwaway spike: hand-written semantic staging (AI staging is out of P0 scope).
export const characters = {
  king: { name: 'King', color: 0x9a2f2a, reference: 'Mature adult man of average height and build, natural proportions, warm medium-brown skin. Oval face, dark almond-shaped eyes, straight nose, defined jaw. Dark hair with a natural hairline gathered neatly in a royal topknot. Fine cream cotton or silk lower wrap, pleated and secured at the waist, with a draped shawl; restrained gold earrings, armlets and a simple royal head ornament; leather sandals.' },
  buddha: { name: 'Buddha', color: 0xc9792b, reference: 'Idealized, dignified mature adult man, graceful balanced natural proportions, warm medium-brown skin. Serene symmetrical South Asian face with calm, gently focused eyes, a straight nose, subtle urna centred between the brows and elongated earlobes. Ushnisha-shaped cranial prominence covered in compact dark snail-shell curls. Refined, unadorned saffron monastic robe wrapped with elegant folds; no jewelry or crown.' },
};

const towardCamera = (space) => ({ toward: space.analysisCamera.position });

export const shots = [
  {
    id: 'P0-1', location: 'palace', label: 'King alone, seated (wide, original photo viewpoint)', action: 'The king sits alone on his seat, still and thoughtful.',
    staging: () => [{ name: 'King', color: characters.king.color, pose: 'sit-seat', anchor: { kind: 'seat', pick: 'largest' } }],
    camera: { type: 'photo' },
  },
  {
    id: 'P0-2', location: 'grove', label: 'King kneels before the seated Buddha (wide)', action: 'The Buddha sits cross-legged on the stone platform; the king kneels on the ground before him with hands joined.',
    staging: (space) => [
      { name: 'Buddha', color: characters.buddha.color, pose: 'sit-floor', anchor: { partId: 'stone-plinth' }, facing: towardCamera(space) },
      { name: 'King', color: characters.king.color, pose: 'kneel', near: { name: 'Buddha', towardCamera: 1.2, clearOf: { partId: 'stone-plinth' } }, facing: { name: 'Buddha' } },
    ],
    camera: { type: 'wide', yawOffsetDeg: 28, framing: 3.2 },
  },
  { id: 'P0-3', location: 'grove', label: 'Over the king\'s shoulder toward the Buddha', sameStagingAs: 'P0-2', camera: { type: 'ots', from: 'King', toward: 'Buddha', side: 1 } },
  { id: 'P0-4', location: 'palace', label: 'King seated, palace from the left side (wide)', sameStagingAs: 'P0-1', camera: { type: 'fixed', position: [-8.8, 2.1, -10.6], target: [0.2, 1.4, -13.8], fov: 58 } },
];
