const trees = [
  [3.7, -7, 5.2], [4.6, 3.8, 5.8], [3.4, 11.5, 5.3], [5.2, 19, 6.4],
  [-4.5, -14, 5.7], [-4.7, 15, 5.5], [-7.7, 5, 6], [-8.8, -5, 5.5],
  [9, -12, 6.5], [8.3, 7, 6], [11, 17, 6.7], [-9, 22, 6.3],
  [-3.8, -23, 6.3], [3.8, -20, 5.7], [4, 27, 5.8], [-5.5, 31, 5.7]
];

export const location = {
  id: 'forest-path',
  axes: 'X east/right of path, Y up, +Z forward along path. Units are meters.',
  objects: [
    { id: 'ground', type: 'ground', name: 'Forest floor', position: [0, -0.12, 0], rotation: [0, 0, 0], dimensions: [80, 0.2, 80], major: false },
    { id: 'path', type: 'path', name: 'Earth forest path', position: [0, -0.01, 0], rotation: [0, 0, 0], dimensions: [2.8, 0.035, 74], major: true },
    { id: 'rock', type: 'rock', name: 'Large moss-topped gray rock', position: [1.9, 0.65, 0.35], rotation: [0.17, 0.6, -0.12], dimensions: [2.26, 1.74, 1.68], major: true },
    ...trees.map(([x, z, height], index) => ({
      id: index === 2 ? 'destination-tree' : `tree-${index + 1}`,
      type: 'tree', name: index === 2 ? 'Destination tree (tall green broadleaf tree)' : `Forest tree ${index + 1}`,
      position: [x, 0, z], rotation: [0, 0, 0], dimensions: [4.46, height + 1.85, 3.8], trunkHeight: height, major: index === 2
    }))
  ],
  walkablePath: {
    centerline: [[0, 0, -37], [0, 0, 37]], width: 2.8,
    destinationBranch: [[0, 0, 7.8], [1.8, 0, 11.5]]
  },
  waypoints: [
    { id: 'entrance', name: 'Path before rock', position: [0, 0, -9] },
    { id: 'approach-rock', name: 'Approaching rock on path', position: [0, 0, -5] },
    { id: 'pass-rock', name: 'Just past rock on path', position: [0, 0, 0.8] },
    { id: 'toward-tree', name: 'Path between rock and destination tree', position: [0, 0, 7.8] },
    { id: 'under-tree', name: 'Under destination canopy beside trunk', position: [1.8, 0, 11.5] }
  ]
};

export const landmark = (id) => location.objects.find((object) => object.id === id);
export const waypoint = (id) => location.waypoints.find((point) => point.id === id);
