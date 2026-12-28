import type { Heist } from '../heist';
import { aligned } from '../heist/brief';
import { dossier } from '../heist/intelligence';
import { dispatch, sheet, stamp, vellum, type Pen } from '../heist/paper';

// Each sheet is opaque. Cache its soft silhouette once, without blurring
// the type or redrawing a full-resolution shadow on every movement.
function paperShadow(width: number, height: number, blur: number, colour: string) {
  const w = width + 4 * blur, h = height + 4 * blur;
  let mask: HTMLCanvasElement;
  return (c: Pen, drop: number) => {
    if (!mask) {
      const pen = sheet(Math.ceil(w / 4), Math.ceil(h / 4));
      mask = pen.canvas;
      pen.shadowColor = colour;
      pen.shadowBlur = blur / 4;
      pen.shadowOffsetX = mask.width;
      pen.fillRect(blur / 2 - mask.width, blur / 2, width / 4, height / 4);
    }
    c.drawImage(mask, -w / 2, drop - h / 2, w, h);
  };
}

const letterShadow = paperShadow(860, 1112, 32, '#07080db8');
const sheetShadow = paperShadow(1370, 856, 46, '#050303bd');
const uprightShadow = paperShadow(856 * 0.72, 1370 * 0.72, 46, '#050303bd');

function brass(c: Pen, x: number, y: number, fixed: boolean) {
  c.save();
  c.translate(x, y);
  c.rotate(Math.PI / 4);
  const edge = c.createLinearGradient(-39, -39, 39, 39);
  const light = fixed ? '#b6f3e8' : '#ffe6ad';
  edge.addColorStop(0, '#644527');
  edge.addColorStop(0.35, light);
  edge.addColorStop(0.57, '#9f6d38');
  edge.addColorStop(0.71, light);
  edge.addColorStop(1, '#54361d');
  c.lineWidth = 13;
  c.strokeStyle = edge;
  c.shadowBlur = 8;
  c.shadowColor = '#191007';
  c.strokeRect(-36, -36, 72, 72);
  c.fillStyle = light;
  c.fillRect(-7, -7, 14, 14);
  c.restore();
}

export function frameSheet(c: Pen, heist: Heist) {
  const s = heist.mission.s;
  const { rotation, offset } = s.recon;
  const drawing = heist.atlas.classroom().map!.image as HTMLCanvasElement;
  c.save();
  c.clearRect(0, 0, 2048, 1280);
  c.translate(1024, 640);
  const shade = c.createRadialGradient(0, 0, 104, 0, 0, 846);
  shade.addColorStop(0, '#764526');
  shade.addColorStop(1, '#211711');
  c.fillStyle = shade;
  c.fillRect(-772, -490, 1544, 980);
  c.lineWidth = 6;
  c.strokeStyle = '#bb8e55';
  c.strokeRect(-755, -470, 1510, 940);
  c.strokeStyle = '#b6855554';
  for (let k = -421; k < 470; k += 52) {
    c.beginPath();
    c.moveTo(-760, k);
    c.bezierCurveTo(-310, k - 30, 281, k + 26, 764, k);
    c.stroke();
  }
  c.save();
  c.translate(offset[0] * 47, offset[1] * 47);
  const shadow = rotation % 2 ? uprightShadow : sheetShadow;
  shadow(c, 18);
  c.rotate(rotation * Math.PI / 2);
  if (rotation % 2) c.scale(0.72, 0.72);
  c.drawImage(drawing, -685, -428, 1370, 856);
  stamp(c, 0, -351, 176, '#653723');
  for (const x of [-1, 1]) for (const y of [-1, 1]) {
    c.save();
    c.scale(x, y);
    c.fillStyle = '#315256';
    c.beginPath();
    c.moveTo(685, 327); c.lineTo(685, 428); c.lineTo(584, 428); c.closePath(); c.fill();
    c.strokeStyle = '#acaa89';
    c.lineWidth = 2;
    c.stroke();
    c.restore();
  }
  c.restore();
  for (const x of [-654, 654]) for (const y of [-397, 397]) brass(c, x, y, aligned(s));
  c.restore();
}

export function documents(c: Pen, heist: Heist) {
  const { s } = heist.mission;
  const { art } = heist.env;
  c.clearRect(0, 0, 2048, 1280);
  for (let i = 0; i < 2; i++) {
    const id = s.recon.documents[i];
    c.save();
    c.translate(547 + i * 954, 636);
    c.rotate(i ? 0.033 : -0.026);
    if (id) {
      const file = dossier[id];
      const mat = art.print('doc-' + id, () => dispatch(file.name, file.author, file.text));
      letterShadow(c, 16);
      c.drawImage(mat.map!.image as HTMLCanvasElement, -430, -556, 860, 1112);
    } else {
      const paper = art.print('empty', () => vellum(774, 1000, 113));
      c.globalAlpha = 0.17;
      c.drawImage(paper.map!.image as HTMLCanvasElement, -430, -556, 860, 1112);
      c.globalAlpha = 0.82;
      stamp(c, 0, -95, 224, '#e8d1a0');
      c.textAlign = 'center';
      c.fillStyle = '#e8d1a0';
      c.font = '500 46px "Cinzel Variable", serif';
      c.fillText('Source ' + (i ? 'II' : 'I'), 0, 79);
    }
    c.restore();
  }
}
