import { sheet, stamp, type Pen } from '../heist/paper';
import { circuits, floors } from '../heist/shutters';
import { routes } from '../heist/squad';
import type { Operation } from '../heist/state';
import { random } from '../scene/kit';

const columns = [752, 1224, 1696];
const rows = [1000, 670, 340];

export function shutterHit(x: number, y: number) {
  const row = rows.findIndex(v => Math.abs(v - y * 1280) < 154);
  const wing = columns.findIndex(u => Math.abs(u - x * 2048) < 219);
  if (row >= 0 && wing >= 0) return 'row/' + row + '/' + wing;
}

function disk(c: Pen, x: number, y: number, radius: number, fill: string | CanvasGradient) {
  c.beginPath();
  c.arc(x, y, radius, 0, Math.PI * 2);
  c.fillStyle = fill;
  c.fill();
}

function collar(c: Pen, x: number, y: number, radius: number) {
  const metal = c.createLinearGradient(x, y - radius, x, y + radius);
  for (const [k, colour] of ['#fbdaa2', '#725331', '#9c7247', '#5b3e25', '#ebc18c'].entries()) {
    metal.addColorStop(k / 4, colour);
  }
  disk(c, x, y + 3, radius + 4, '#070a0a');
  disk(c, x, y, radius, metal);
}

// Only three versions of the lantern can appear on the nine circuits.
const lamps: HTMLCanvasElement[] = [];

function brassLamp(shutter: boolean, active: boolean) {
  const id = shutter ? active ? 2 : 1 : 0;
  if (lamps[id]) return lamps[id];
  const c = sheet(352, 352);
  c.translate(176, 176);
  collar(c, 0, 0, 100);
  disk(c, 0, 0, 94, '#150e08');
  collar(c, 0, 0, 89);
  for (let i = 0; i < 36; i++) {
    c.rotate(Math.PI / 18);
    c.fillStyle = '#432811';
    c.fillRect(-2, -88, 4, 9);
  }
  disk(c, 0, 0, 78, '#221a15');
  const glow = c.createRadialGradient(-22, -27, 0, 0, 0, 69);
  const colours = shutter ? ['#c8f0ff', '#68b7df', '#204f7a', '#0a1930'] :
    ['#fffef4', '#ffedb2', '#e89a39', '#743815'];
  colours.forEach((colour, i) => glow.addColorStop(i / 3, colour));
  c.shadowColor = shutter ? '#50b4ff' : '#f1b75f';
  c.shadowBlur = shutter ? 25 : 65;
  disk(c, 0, 0, 68, glow);
  c.shadowBlur = 0;
  if (shutter) {
    const y = active ? -68 : -45;
    c.save();
    c.beginPath(); c.arc(0, 0, 68, 0, Math.PI * 2); c.clip();
    const slat = c.createLinearGradient(-48, -30, 26, 41);
    slat.addColorStop(0, '#38536a');
    slat.addColorStop(0.5, '#101c2b');
    slat.addColorStop(1, '#1b2d3b');
    c.fillStyle = slat;
    c.fillRect(-70, y, 140, 140);
    c.restore();
    stamp(c, 0, 6, 95, '#a2e4ff');
  }
  for (const side of [-1, 1]) {
    collar(c, side * 109, 0, 17);
    disk(c, side * 109, 0, 6, '#482f17');
  }
  lamps[id] = c.canvas;
  return lamps[id];
}

export function patrolBoard(c: Pen, s: Operation) {
  const q = s.shutters;
  c.save();
  const brass = c.createLinearGradient(0, 0, 1200, 1280);
  for (const [k, colour] of ['#97704c', '#eed6ab', '#876443', '#d8b079', '#664b2f'].entries()) {
    brass.addColorStop(k / 4, colour);
  }
  c.fillStyle = brass;
  c.fillRect(0, 0, 2048, 1280);
  const body = c.createRadialGradient(756, 304, 0, 750, 530, 1360);
  body.addColorStop(0, '#3b3b36');
  body.addColorStop(0.8, '#18212a');
  body.addColorStop(1, '#0a0c10');
  c.fillStyle = body;
  c.fillRect(14, 14, 2020, 1252);
  const rng = random(831);
  for (let i = 0; i < 10500; i++) {
    c.fillStyle = rng() < 0.5 ? '#fff4d711' : '#03010212';
    c.fillRect(rng() * 2048, rng() * 1280, 2 + rng() * 15, 1.7);
  }
  c.strokeStyle = brass; c.lineWidth = 4;
  for (const k of [33, 44]) c.strokeRect(k, k, 2048 - 2 * k, 1280 - 2 * k);
  for (const x of [76, 1972]) for (const y of [76, 1204]) {
    collar(c, x, y, 16);
    c.fillStyle = '#664227'; c.fillRect(x - 9, y - 1, 18, 3);
  }
  stamp(c, 270, 129, 181, '#dfbd81');
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.font = '600 58px "Cinzel Variable", Georgia';
  c.fillStyle = '#ffe2af';
  for (const [wing, x] of columns.entries()) c.fillText(routes[wing], x, 128);
  for (const [row, y] of rows.entries()) {
    c.strokeStyle = brass;
    c.lineWidth = 5;
    c.beginPath(); c.moveTo(515, y); c.lineTo(1890, y); c.stroke();
    c.fillStyle = brass;
    c.fillRect(87, y - 52, 381, 104);
    c.strokeStyle = '#60411b';
    c.strokeRect(97, y - 42, 361, 84);
    c.fillStyle = '#312219';
    c.font = '600 47px "Cinzel Variable", Georgia';
    c.fillText(floors[row], 277, y + 3, 333);
    for (const [wing, x] of columns.entries()) {
      const down = q.rows[row] === wing;
      c.drawImage(brassLamp(down, q.phase === 'dark'), x - 176, y - 176);
      c.font = '500 62px "Crimson Pro Variable", Georgia';
      c.fillStyle = down ? '#bceaff' : '#f6e7c9';
      c.fillText(circuits[row][wing], x, y + 151);
    }
  }
  c.restore();
}
