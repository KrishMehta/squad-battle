import { clamp, mix, wrap, type Point } from '../sim/course';
import { bearing, distance, elevation } from '../sim/land';

// One continuous circuit. The first point is at the end of the summit turn.
// Distances are measured along the outside line, in metres, from there.
type Location = [x: number, y: number, z: number];
const point = ([x, y, z]: Location): Point => ({ x, y, z });

export const sectors = [
  { from: 1, name: 'The bell towers', wind: 0.3, width: 38 },
  { from: 8, name: 'Needle Pass', wind: 0.62, width: 29 },
  { from: 17, name: 'The long drop', wind: 0.57, width: 31 },
  { from: 26, name: 'The western spur', wind: 0.94, width: 27 },
  { from: 33, name: 'The hanging road', wind: 0.33, width: 27 },
  { from: 39, name: 'The gorge', wind: 0.46, width: 25 },
  { from: 45, name: 'The red wind', wind: 1.14, width: 33 },
  { from: 53, name: 'The high watch', wind: 0.79, width: 29 },
  { from: 64, name: 'The home stretch', wind: 0.58, width: 25 }
];

const course: Location[] = [
  [31, 68, 9],
  [180, 29, -80], [350, -25, -185], [500, 80, -370], [465, 112, -555],
  [285, 49, -740], [80, 2, -650], [5, 52, -825],

  [90, 154, -1070], [275, 223, -1270], [478, 377, -1470], [750, 296, -1370],
  [875, 223, -1280], [825, 125, -1080], [585, 47, -934], [405, 72, -882], [170, 90, -1070],

  [-105, 81, -1280], [-290, -17, -1300], [-420, 38, -1200], [-579, 166, -1015],
  [-740, 192, -830], [-910, 211, -700], [-1200, 146, -563], [-1575, 51, -438], [-1530, 163, -250],

  [-1320, 272, -100], [-1260, 204, 150], [-960, 249, 165], [-794, 191, 28],
  [-550, 166, -50], [-335, 132, -80], [-247, 65, 60],

  [-145, 32, 263], [10, -24, 344], [228, -55, 324], [370, -17, 224], [274, -65, 94], [54, -89, 91],

  [42, -92, -70], [77, -20, -243], [295, 12, -385], [510, -32, -500], [660, 58, -580], [850, 134, -460],

  [1040, 153, -348], [1240, 218, -152], [1480, 338, -30], [1630, 358, 167],
  [1530, 180, 360], [1410, 28, 612], [1140, 110, 708], [925, 201, 592],

  [719, 187, 620], [560, 159, 876], [354, 82, 1022], [163, 130, 1240], [-7, 224, 1390],
  [-225, 126, 1312], [-325, 128, 1080], [-598, 200, 895], [-772, 169, 693], [-630, 88, 442], [-380, 127, 344],

  [-150, 138, 200], [-58, 123, 42], [2, 140, -190], [175, 50, -375],
  [280, 15, -282], [181, -6, -144], [32, 64, -92], [-25, 84, -30]
];

// The red pennants mark a shorter, narrower route to the same next gate.
// Neither path locks until the rider passes it.
const cuts: Record<number, Location> = {
  5: [256, 50, -580],
  10: [499, 166, -1235],
  24: [-1420, 75, -351],
  36: [285, -49, 218],
  50: [1333, 97, 515],
  57: [-23, 110, 1247],
  68: [220, 26, -276]
};

export interface Mark extends Point {
  id: number;
  yaw: number;
  width: number;
  height: number;
  inside: boolean;
}

const path = course.map(point);
const measured = [0];
for (let i = 1; i < path.length; i++) measured.push(measured[i - 1] + distance(path[i - 1], path[i]));

export const finish = path.length - 1;
export const length = measured[finish];
export const legs = path.map((p, id) => {
  const last = path[Math.max(0, id - 1)];
  const next = path[Math.min(finish, id + 1)];
  const sector = sectors.filter(s => s.from <= id).pop() ?? sectors[0];
  const mark = (at: Point, inside = false): Mark => {
    const incoming = bearing(last, at);
    const yaw = id === finish ? incoming : incoming + wrap(bearing(at, next) - incoming) * 0.5;
    const width = inside ? 19 : sector.width;
    return { ...at, id, yaw, width, height: inside ? 16 : width * 0.89, inside };
  };
  return {
    outside: mark(p), cut: cuts[id] ? mark(point(cuts[id]), true) : undefined,
    sector, distance: measured[id], slope: elevation(last, p)
  };
});

export function progress(at: Point, next: Mark, previous: Point) {
  const ratio = clamp(1 - distance(at, next) / distance(previous, next));
  return mix(measured[next.id - 1], measured[next.id], ratio);
}

// Coordinates fixed to each pair of standards. Negative depth is the approach.
export function crossing(at: Point, gate: Mark) {
  const x = at.x - gate.x, z = at.z - gate.z;
  const c = Math.cos(gate.yaw), s = Math.sin(gate.yaw);
  return { depth: s * x - c * z, right: c * x + s * z, rise: at.y - gate.y };
}
