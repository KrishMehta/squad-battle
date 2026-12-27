import * as T from 'three';

import { blade, wing } from '../emblem';
import { random, type Kit } from '../scene/kit';

const tau = 2 * Math.PI;

function sheet(w: number, h = w) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return canvas.getContext('2d')!;
}

function texture(c: CanvasRenderingContext2D) {
  const map = new T.CanvasTexture(c.canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function crest(c: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  c.save();
  c.translate(x - scale * 110, y - scale * 59);
  c.scale(scale, scale);
  c.fill(new Path2D(wing), 'evenodd');
  c.fill(new Path2D(blade), 'evenodd');
  c.translate(220, 0);
  c.scale(-1, 1);
  c.fill(new Path2D(wing), 'evenodd');
  c.restore();
}

// Multi-scale dye and abrasion. Work on small tiles and let the canvas filter
// handle the interpolation so that even the full-size mat loads quickly.
function patina(c: CanvasRenderingContext2D, seed: number, opacity = 1) {
  const rng = random(seed);
  c.save();
  c.globalCompositeOperation = 'overlay';
  for (const size of [16, 64, 256, 512]) {
    const tile = sheet(size);
    const pixels = tile.createImageData(size, size);
    for (let i = 0; i < pixels.data.length; i += 4) {
      const value = Math.floor(rng() * 255);
      pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = value;
      pixels.data[i + 3] = 255;
    }
    tile.putImageData(pixels, 0, 0);
    c.globalAlpha = opacity * (size === 512 ? 0.22 : 0.16);
    c.drawImage(tile.canvas, 0, 0, c.canvas.width, c.canvas.height);
  }
  c.restore();
}

function ring(c: CanvasRenderingContext2D, x: number, y: number, radius: number, stroke: number) {
  c.beginPath();
  c.arc(x, y, radius, 0, tau);
  c.lineWidth = stroke;
  c.stroke();
}

export const edge = 4.35;
export const matY = 0.048;

function leather(size: number) {
  const c = sheet(size);
  const rng = random(21505);
  c.save();
  c.scale(size / 2000, size / 2000);
  c.fillStyle = '#3e302a';
  c.fillRect(0, 0, 2000, 2000);
  const slice = 400;
  for (let x = 0; x < 2000; x += slice) {
    for (let y = 0; y < 2000; y += slice) {
      const inset = c.createRadialGradient(x + 226, y + 165, 10, x + 193, y + 171, 274);
      const tint = 118 + Math.floor(rng() * 20);
      inset.addColorStop(0, 'rgb(' + tint + ',' + (tint - 27) + ',' + (tint - 40) + ')');
      inset.addColorStop(0.76, '#76574b');
      inset.addColorStop(1, '#593d34');
      c.fillStyle = inset;
      c.fillRect(x, y, slice, slice);
    }
  }
  c.globalAlpha = 0.65;
  c.save();
  c.translate(1000, 1000);
  c.fillStyle = '#e2c594';
  c.strokeStyle = '#ddb579';
  crest(c, 0, 0, 2.24);
  ring(c, 0, 0, 289, 4);
  ring(c, 0, 0, 310, 1.65);
  ring(c, 0, 0, 856, 3);
  c.strokeStyle = '#eed6aa';
  ring(c, 0, 0, edge * 200, 14);
  ring(c, 0, 0, 892, 2);
  c.lineWidth = 4;
  c.strokeRect(-959, -959, 1918, 1918);
  c.lineWidth = 10;
  c.strokeRect(-972, -972, 1944, 1944);
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    crest(c, 780, 780, 1.15);
    c.fillRect(-94, 357, 188, 9);
    c.beginPath();
    c.moveTo(-40, 905);
    c.lineTo(0, 937);
    c.lineTo(40, 905);
    c.lineTo(0, 923);
    c.fill();
  }
  for (let i = 0; i < 80; i++) {
    c.rotate(tau / 80);
    c.fillRect(-3, 297, 6, 7);
    if (i % 2) c.fillRect(-2, 828, 4, 20);
  }
  c.restore();

  // Heel marks, darkened cuts and patches of chalk.
  for (let i = 0; i < 2300; i++) {
    c.save();
    const ang = rng() * tau;
    const radius = 925 * Math.sqrt(rng());
    c.translate(1000 + Math.cos(ang) * radius, 1000 + Math.sin(ang) * radius);
    c.rotate(rng() * tau);
    const width = 4 + rng() * 33;
    c.globalAlpha = 0.02 + rng() * 0.145;
    c.strokeStyle = rng() < 0.56 ? '#281e16' : '#f4dbb4';
    c.lineWidth = 0.45 + rng() * 4;
    c.beginPath();
    c.moveTo(-width, 0);
    c.quadraticCurveTo(0, 3 + rng() * 12, width, 0);
    c.stroke();
    c.restore();
  }
  c.globalAlpha = 0.8;
  for (let i = 0; i < 2; i++) {
    for (let x = 0; x <= 2000; x += slice) {
      const seam = c.createLinearGradient(x - 18, 0, x + 20, 0);
      seam.addColorStop(0, '#29191400');
      seam.addColorStop(0.39, '#301f19ba');
      seam.addColorStop(0.5, '#140e0c');
      seam.addColorStop(0.66, '#341f19aa');
      seam.addColorStop(1, '#2c1e1400');
      c.fillStyle = seam;
      c.fillRect(x - 18, 0, 38, 2000);
      c.strokeStyle = '#160f0b';
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x, 2000);
      c.stroke();
      c.setLineDash([6, 5]);
      c.strokeStyle = '#e7c6989a';
      c.lineWidth = 1.3;
      c.beginPath();
      c.moveTo(x - 5, 0);
      c.lineTo(x - 5, 2000);
      c.moveTo(x + 5, 0);
      c.lineTo(x + 5, 2000);
      c.stroke();
      c.setLineDash([]);
    }
    c.translate(2000, 0);
    c.rotate(Math.PI / 2);
  }
  c.restore();
  patina(c, 917, 0.5);
  return texture(c);
}

/** Five panels per side with inset welts and a shallow dish at each seam. */
export function fightingMat(kit: Kit, quality: number) {
  const map = leather(quality ? 2048 : 1024);
  const geometry = new T.PlaneGeometry(10, 10, 110, 110).rotateX(-Math.PI / 2);
  const p = geometry.attributes.position;
  const welt = (v: number) => Math.exp(-55 * (Math.abs(v) - Math.round((Math.abs(v) - 1) * 0.5) * 2 - 1) ** 2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i);
    p.setY(i, matY - 0.014 * (welt(x) + welt(z)) + Math.sin(5.4 * z + 5 * x) * 0.001);
  }
  geometry.computeVertexNormals();
  const grain = kit.mat.stone.normalMap!.clone();
  grain.repeat.set(8, 8);
  grain.needsUpdate = true;
  const material = new T.MeshStandardMaterial({
    map, normalMap: grain, normalScale: new T.Vector2(0.4, 0.4), roughness: 0.68, metalness: 0.04
  });
  const mesh = new T.Mesh(geometry, material);
  mesh.name = 'Hand-stitched competition mat';
  mesh.receiveShadow = true;
  return mesh;
}

export function standard(index: number) {
  const c = sheet(320, 960);
  const fabric = ['#732627', '#283849', '#6a4b2b', '#222127'];
  c.fillStyle = fabric[index];
  c.fillRect(0, 0, 320, 960);
  c.fillStyle = '#d9b675';
  c.strokeStyle = '#c59960';
  c.lineWidth = 6;
  c.strokeRect(10, 4, 300, 955);
  c.lineWidth = 2;
  c.strokeRect(18, 12, 284, 932);
  crest(c, 160, 224, 1.08);
  c.textAlign = 'center';
  c.font = '93px "Cinzel Variable", Georgia, serif';
  c.fillText(['I', 'II', 'III', 'IV'][index], 160, 515);
  ring(c, 160, 483, 109, 2);
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.moveTo(34, 666 + 28 * i);
    c.lineTo(160, 827 + 28 * i);
    c.lineTo(286, 666 + 28 * i);
    c.lineWidth = i === 1 ? 7 : 2;
    c.stroke();
  }
  patina(c, 117 + index);
  return new T.MeshStandardMaterial({ map: texture(c), roughness: 0.95, side: T.DoubleSide });
}

export function windowGlass(night: boolean, rose: boolean) {
  const c = sheet(384, rose ? 384 : 768);
  const h = c.canvas.height;
  const rng = random(841);
  const glow = c.createLinearGradient(0, 0, 0, h);
  glow.addColorStop(0, night ? '#293a5f' : '#abcbe0');
  glow.addColorStop(0.69, night ? '#5e87be' : '#fff2db');
  glow.addColorStop(1, night ? '#33476d' : '#b5c3cd');
  c.fillStyle = glow;
  c.fillRect(0, 0, 384, h);
  if (rose) {
    c.translate(192, 192);
    c.strokeStyle = night ? '#24354e' : '#994d26';
    for (let i = 0; i < 16; i++) {
      c.rotate(tau / 16);
      c.beginPath();
      c.moveTo(0, 63);
      c.bezierCurveTo(-59, 73, -23, 160, 0, 178);
      c.bezierCurveTo(23, 160, 59, 73, 0, 63);
      c.fillStyle = i % 2 ? '#97612a' : '#24556a';
      c.fill();
      c.lineWidth = 5;
      c.stroke();
      ring(c, 0, 95, 11, 3);
    }
    ring(c, 0, 0, 181, 11);
    ring(c, 0, 0, 63, 8);
    c.fillStyle = '#4c2822';
    crest(c, 0, 0, 0.46);
  } else {
    c.lineWidth = 1.8;
    c.strokeStyle = night ? '#07132999' : '#3e373199';
    for (let x = -256; x < 660; x += 39) {
      c.beginPath();
      c.moveTo(x, 0);
      c.lineTo(x + 250, h);
      c.moveTo(x, 0);
      c.lineTo(x - 250, h);
      c.stroke();
    }
    for (let i = 0; i < 270; i++) {
      c.fillStyle = 'rgba(56,43,32,' + rng() * 0.1 + ')';
      const x = Math.floor(rng() * 10) * 39;
      c.fillRect(x, rng() * h, 38, rng() * 58);
    }
  }
  c.resetTransform();
  patina(c, 6481, 0.75);
  const tint = new T.Color(0xffffff).multiplyScalar(night ? 0.88 : rose ? 1.7 : 2.45);
  return new T.MeshBasicMaterial({ map: texture(c), color: tint, side: T.DoubleSide, fog: false });
}

export function halo(night: boolean) {
  const c = sheet(128);
  const gradient = c.createRadialGradient(64, 64, 0.25, 64, 64, 64);
  gradient.addColorStop(0, '#fff5c8ff');
  gradient.addColorStop(0.05, '#ffc978d8');
  gradient.addColorStop(0.19, '#ff9f4a88');
  gradient.addColorStop(0.48, '#ff702331');
  gradient.addColorStop(1, '#f6943200');
  c.fillStyle = gradient;
  c.fillRect(0, 0, 128, 128);
  return new T.SpriteMaterial({ map: texture(c), transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    opacity: night ? 0.47 : 0.39 });
}

