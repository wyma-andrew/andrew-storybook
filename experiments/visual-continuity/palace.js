export const palaceScene = {
  location: 'Palace hall',
  objects: [
    { name: 'Floor', position: [0, -0.1, 0], dimensions: [10, 0.2, 14], color: 0xb8a184 },
    { name: 'Back wall', position: [0, 2, -3.6], dimensions: [10, 4, 0.2], color: 0xd8b98b },
    { name: 'Left wall', position: [-5, 2, 0], dimensions: [0.2, 4, 7.2], color: 0xc9aa7d },
    { name: 'Right wall', position: [5, 2, 0], dimensions: [0.2, 4, 7.2], color: 0xc9aa7d },
    { name: 'Platform', position: [-2.1, 0.225, 0], dimensions: [2.4, 0.45, 2.2], color: 0x9e7952 },
    { name: 'Step', position: [-0.65, 0.1125, 0], dimensions: [0.5, 0.225, 1.2], color: 0xa98860 },
    { name: 'Throne base', position: [-2.05, 0.65, 0], dimensions: [0.76, 0.4, 0.72], color: 0x835633 },
    { name: 'Throne seat', position: [-2.05, 0.88, 0], dimensions: [0.76, 0.06, 0.76], color: 0xb7793f },
    { name: 'Throne back', position: [-2.40, 1.43, 0], dimensions: [0.12, 1.1, 0.76], color: 0x835633 },
    ...[-3.8, -1.3, 1.3, 3.8].map((x) => ({ name: 'Pillar', position: [x, 2, -3.15], dimensions: [0.32, 4, 0.32], color: 0xab8459 }))
  ],
  actors: [
    { name: 'King', position: [-2.05, 0.45, 0], rotationY: Math.PI / 2, pose: 'seated', color: 0xa34b35 },
    { name: 'Minister', position: [1.35, 0, 0], rotationY: -Math.PI / 2, pose: 'standing', color: 0x536d80 }
  ],
  shot: { name: 'Wide two-shot', camera: { position: [0, 2.25, 6.5], target: [-0.35, 1.15, 0], fov: 42 } }
};

export const palaceDialogueCoverage = [
  {
    name: 'King OTS — Minister',
    camera: { position: [-2.82, 1.83, 1.15], target: [1.35, 1.4, -1.0], fov: 44 }
  },
  {
    name: 'Minister OTS — King',
    camera: { position: [2.28, 1.68, 0.65], target: [-2.05, 1.45, -0.2], fov: 38 }
  }
];

export const palaceKeyObjects = [
  {
    id: 'throne',
    name: 'Throne',
    placeholderNames: ['Throne base', 'Throne seat', 'Throne back'],
    placeholderDescription: 'the brown throne placeholder on the raised platform',
    description: 'A dignified ancient Indian royal throne in dark honey-brown carved hardwood, solid rectangular base, flat seat and tall rectangular back with restrained period-appropriate carved detail. Preserve believable human seating proportions and the existing blocking silhouette.'
  }
];
