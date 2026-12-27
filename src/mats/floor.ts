/** Coordinates are local to the centre of the mat, with the floor at y = 0.
 * The two open portals are centred on z = +/-12, 3.6 m wide and 4.2 m high. */
export type GymObstacle = { x: number; z: number; w: number; d: number; h: number };
export const gymObstacles: GymObstacle[] = [];

for (const side of [-1, 1]) {
  for (const z of [-6, 0, 6]) gymObstacles.push({ x: 14.69 * side, z, w: 0.62, d: 1, h: 9 });
  gymObstacles.push({ x: 9.55 * side, z: 0, w: 2.2, d: 12, h: 1.15 });
  for (const end of [-1, 1]) {
    gymObstacles.push(
      { x: 7.25 * side, z: 8.47 * end, w: 6.75, d: 2.2, h: 1.15 },
      { x: 7.25 * side, z: 11.2 * end, w: 4.3, d: 1, h: 2.6 },
      { x: 12.8 * side, z: 7.4 * end, w: 1.7, d: 1.05, h: 1.9 },
      { x: 12.8 * side, z: 2.4 * end, w: 0.72, d: 0.72, h: 2.1 },
      { x: 2.02 * side, z: 11.78 * end, w: 0.44, d: 0.44, h: 4.2 }
    );
  }
}


export const edge = 4.35;
export const matY = 0.048;
