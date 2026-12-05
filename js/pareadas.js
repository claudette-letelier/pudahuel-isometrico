// Casas pareadas de Pudahuel Sur. The generic houses of every residential census block of the sector are replaced by
// pairs of twin houses on lots along the block's edges, each facing its street, after the author's photos (a Street
// View photo of Pudahuel Sur, July 2025, a typical pareada of two gables joined by one wall, and a two-storey stucco
// house with dark window frames as the model): each pair is joined on one side only and has a side yard on the other,
// so a street reads as houses, not as a train. Each half is two storeys under its own gable facing the street, painted
// stucco or wood, with dark-framed windows; some have an extension (in the side yard or over the front yard), a flat
// carport or a small tiled porch; on the property line a plank fence on a low painted wall, or black iron bars.
//
// Guessed: lot width (6.5 m: 5 m house and 1.5 m side yard), depth (13 m: 3 m front yard, 6.5 m house, the rest
// patio), heights, the mix of variants. Kept as they are: the big buildings of a block (deep footprints: schools,
// sheds, shops), its plazas, the landmarks of js/hitos.js and the blocks with too few houses to be residential.

import { Frame, quad } from "./hitos.js?v=60";

export const SUR = [-2000, -3800, 2000, -1680]; // x0, y0, x1, y1 of the sector, in grid metres

const LOT_W = 6.5;
const LOT_D = 13;
const HOUSE_W = 5;
const CELL = 50;

const STUCCO = [[0.93, 0.92, 0.88], [0.92, 0.84, 0.66], [0.94, 0.8, 0.52], [0.9, 0.7, 0.58], [0.8, 0.84, 0.82], [0.9, 0.86, 0.78]];
const WOOD = [[0.66, 0.38, 0.22], [0.58, 0.32, 0.2], [0.72, 0.46, 0.28]];
const ROOFS = [
  [[0.66, 0.28, 0.22], [0.56, 0.24, 0.19]], // red tile
  [[0.27, 0.28, 0.3], [0.22, 0.23, 0.25]], // dark sheet, as in the model house
  [[0.6, 0.62, 0.63], [0.52, 0.54, 0.55]], // zinc
  [[0.56, 0.36, 0.27], [0.48, 0.31, 0.23]], // rust
];
const PATIO = [[0.74, 0.67, 0.52], [0.68, 0.66, 0.56], [0.62, 0.68, 0.42]];
const C = {
  glass: [0.32, 0.4, 0.48],
  frame: [0.18, 0.19, 0.21],
  white: [0.93, 0.92, 0.89],
  door: [0.4, 0.28, 0.19],
  slab: [0.58, 0.56, 0.52],
  slabTop: [0.62, 0.6, 0.56],
  beam: [0.82, 0.42, 0.18],
  plank: [0.6, 0.36, 0.22],
  base: [0.74, 0.26, 0.2],
  iron: [0.14, 0.15, 0.16],
  wall: [0.76, 0.74, 0.7],
  tile: [0.66, 0.3, 0.22],
  post: [0.52, 0.36, 0.24],
  zinc: [0.62, 0.64, 0.65],
};

function hash(a, b) {
  const t = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return t - Math.floor(t);
}

function inRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const yi = ring[i][1];
    const yj = ring[j][1];
    if ((yi > y) !== (yj > y) && x < ((ring[j][0] - ring[i][0]) * (y - yi)) / (yj - yi || 1e-9) + ring[i][0]) inside = !inside;
  }
  return inside;
}

function signedArea(ring) {
  let a = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    a += p[0] * q[1] - q[0] * p[1];
  }
  return a / 2;
}

function bbox(ring) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const [x, y] of ring) {
    x0 = Math.min(x0, x);
    y0 = Math.min(y0, y);
    x1 = Math.max(x1, x);
    y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}

// A spatial hash of items with a bbox, for the "what is near here" questions.
class Grid {
  constructor() {
    this.map = new Map();
  }

  add(item, box) {
    for (let i = Math.floor(box[0] / CELL); i <= Math.floor(box[2] / CELL); i += 1) {
      for (let j = Math.floor(box[1] / CELL); j <= Math.floor(box[3] / CELL); j += 1) {
        const key = i * 100000 + j;
        const list = this.map.get(key);
        if (list) list.push(item);
        else this.map.set(key, [item]);
      }
    }
  }

  at(x, y) {
    return this.map.get(Math.floor(x / CELL) * 100000 + Math.floor(y / CELL)) || [];
  }
}

// Lot geometry: origin on the front line, u along the street, v outward (to the street); the lot is u -3..3, v -13..0.
function lotLocal(lot, x, y) {
  const dx = x - lot.x;
  const dy = y - lot.y;
  return [dx * lot.c + dy * lot.s, -dx * lot.s + dy * lot.c];
}

function inLot(lot, x, y, pad = 0) {
  const [u, v] = lotLocal(lot, x, y);
  return u > -LOT_W / 2 - pad && u < LOT_W / 2 + pad && v > -LOT_D - pad && v < pad;
}

// A gable whose ridge runs along v (across the street): the triangle of each gable faces the street and the back.
function gable(f, S, u0, v0, u1, v1, h, rh, wall, roof, roof2, ov) {
  f.box(u0, v0, u1, v1, 0, h, wall, null);
  const um = (u0 + u1) / 2;
  quad(S, f.P(u0 - ov, v0 - ov, h - 0.15), f.P(um, v0 - ov, h + rh), f.P(um, v1 + ov, h + rh), f.P(u0 - ov, v1 + ov, h - 0.15), roof, [0, 1, 0]);
  quad(S, f.P(um, v0 - ov, h + rh), f.P(u1 + ov, v0 - ov, h - 0.15), f.P(u1 + ov, v1 + ov, h - 0.15), f.P(um, v1 + ov, h + rh), roof2, [0, 1, 0]);
  quad(S, f.P(u0, v0, h), f.P(u1, v0, h), f.P(um, v0, h + rh), f.P(um, v0, h + rh), wall, f.dir("v", -1));
  quad(S, f.P(u0, v1, h), f.P(u1, v1, h), f.P(um, v1, h + rh), f.P(um, v1, h + rh), wall, f.dir("v", 1));
}

// A window with a dark frame on the face `axis` = k.
function win(f, axis, k, sign, a0, a1, h0, h1) {
  f.face(axis, k, sign, a0 - 0.12, a1 + 0.12, h0 - 0.12, h1 + 0.12, C.frame, 0.06);
  f.face(axis, k, sign, a0, a1, h0, h1, C.glass, 0.09);
}

function drawHouse(S, ground, height, lot) {
  const deg = (Math.atan2(lot.s, lot.c) * 180) / Math.PI;
  const f = new Frame(S, height, lot.x, lot.y, deg);
  const g = new Frame(ground, height, lot.x, lot.y, deg);
  const { seed, pairSeed, join } = lot;
  const L0 = -LOT_W / 2;
  const L1 = LOT_W / 2;
  // The house sits against the twin's side (join = +1: the twin is at +u); the side yard is on the other side.
  const u0 = join > 0 ? L1 - HOUSE_W : L0;
  const u1 = u0 + HOUSE_W;
  const free = join > 0 ? -1 : 1; // the side of the side yard
  const fv = -3; // facade
  const bv = -9.5; // back wall
  const wall = hash(pairSeed, 7) < 0.8 ? STUCCO[Math.floor(hash(seed, 13) * STUCCO.length)] : WOOD[Math.floor(hash(seed, 13) * WOOD.length)];
  g.top(L0, -LOT_D, L1, 0, 0.4, PATIO[Math.floor(hash(pairSeed, 2) * PATIO.length)]);

  // Two storeys under the half's own gable; the pair shares roof colour and height.
  const rp = hash(pairSeed, 3);
  const roof = ROOFS[rp < 0.4 ? 0 : rp < 0.65 ? 1 : rp < 0.85 ? 2 : 3];
  const h = 5.0 + hash(pairSeed, 5) * 0.4;
  gable(f, S, u0, bv, u1, fv, h, 1.9, wall, roof[0], roof[1], 0.4);
  // Front: two windows upstairs, door and a wide window downstairs (door on the yard side).
  const doorAt = free < 0 ? u0 + 0.5 : u1 - 1.5;
  const wideAt = free < 0 ? u1 - 2.6 : u0 + 0.6;
  win(f, "v", fv, 1, u0 + 0.6, u0 + 2.1, 3.0, 4.4);
  win(f, "v", fv, 1, u1 - 2.1, u1 - 0.6, 3.0, 4.4);
  f.face("v", fv, 1, doorAt, doorAt + 1.0, 0, 2.1, C.door, 0.06);
  win(f, "v", fv, 1, wideAt, wideAt + 2.0, 0.8, 2.1);
  // Side windows on the free wall, back windows.
  const side = free < 0 ? u0 : u1;
  win(f, "u", side, free, -5.2, -4.4, 3.2, 4.2);
  win(f, "u", side, free, -7.6, -6.8, 0.9, 1.9);
  win(f, "v", bv, -1, u0 + 1.4, u0 + 3.0, 3.1, 4.3);

  // Extensions and front structures: one per lot at most.
  const kind = hash(seed, 21);
  const ext = [0.9, 0.88, 0.84].map((c, i) => (c + wall[i]) / 2);
  if (kind < 0.18) {
    // one-storey extension in the side yard, up to the facade, with a flat sheet roof
    const e0 = free < 0 ? L0 : u1;
    const e1 = free < 0 ? u0 : L1;
    f.box(e0, -LOT_D + 1.5, e1, fv, 0, 2.6, ext, C.zinc);
  } else if (kind < 0.33) {
    // one-storey extension over the front yard
    f.box(u0, fv, u1, -0.8, 0, 2.7, ext, C.zinc);
    win(f, "v", -0.8, 1, u0 + 1.2, u0 + 3.6, 0.9, 2.0);
  } else if (kind < 0.55) {
    // flat carport from the facade to the fence, with its beam and a post
    f.box(u0, fv, u1, -0.3, 2.6, 2.75, C.slab, C.slabTop, 0);
    f.face("v", -0.3, 1, u0, u1, 2.4, 2.75, C.beam, 0.02);
    const p = free < 0 ? u0 + 0.3 : u1 - 0.3;
    f.box(p - 0.12, -0.6, p + 0.12, -0.36, 0, 2.6, C.beam, C.beam, 0.4);
  } else if (kind < 0.65) {
    // small tiled porch over the door
    f.box(doorAt - 0.4, -1.7, doorAt - 0.2, -1.5, 0, 2.4, C.post, C.post, 0.4);
    f.box(doorAt + 1.2, -1.7, doorAt + 1.4, -1.5, 0, 2.4, C.post, C.post, 0.4);
    quad(S, f.P(doorAt - 0.6, -1.3, 2.4), f.P(doorAt + 1.6, -1.3, 2.4), f.P(doorAt + 1.6, fv, 3.0), f.P(doorAt - 0.6, fv, 3.0), C.tile, [0, 1, 0]);
  }
  // Fence on the property line: planks on a low painted wall, or black bars alone.
  if (hash(seed, 29) < 0.65) {
    f.box(L0, -0.4, L1, -0.1, 0, 0.45, C.base, C.base, 0.4);
    f.box(L0 + 0.05, -0.32, L1 - 0.05, -0.18, 0.45, 1.9, C.plank, C.plank, 0);
  } else {
    for (let u = L0 + 0.25; u < L1; u += 1.1) f.face("v", -0.2, 1, u, u + 0.12, 0, 1.9, C.iron, 0.02);
    f.face("v", -0.2, 1, L0, L1, 1.7, 1.9, C.iron, 0.04);
  }
  // The wall towards the next pair, along the side yard.
  const edge = free < 0 ? L0 : L1;
  f.box(edge - 0.08, -LOT_D, edge + 0.08, -0.4, 0, 1.8, C.wall, C.wall);
}

// Lays the lots out and draws them. Returns what the caller has to leave out (the replaced buildings and houses) and
// a test for "is this point on a lot" (to keep trees off the houses).
export function buildPareadas({ S, ground, height, city, removed }) {
  const [X0, Y0, X1, Y1] = SUR;
  const inSur = (x, y) => x >= X0 && x <= X1 && y >= Y0 && y <= Y1;
  const skip = new Set();
  const lots = [];
  const lotGrid = new Grid();

  // Blocks of the sector, and what stands in each.
  const blocks = [];
  const blockGrid = new Grid();
  for (const block of city.blocks || []) {
    if (block.k !== "data") continue;
    const box = bbox(block.p);
    if (!inSur((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)) continue;
    const item = { ring: block.p, box, small: [], big: [], houses: [] };
    blocks.push(item);
    blockGrid.add(item, box);
  }
  const blockAt = (x, y) => blockGrid.at(x, y).find((b) => x >= b.box[0] && x <= b.box[2] && y >= b.box[1] && y <= b.box[3] && inRing(x, y, b.ring));
  for (const building of city.buildings || []) {
    const box = bbox(building.p);
    const cx = (box[0] + box[2]) / 2;
    const cy = (box[1] + box[3]) / 2;
    if (!inSur(cx, cy)) continue;
    const block = blockAt(cx, cy);
    if (!block) continue;
    // Deep or tall footprints are not houses (schools, sheds, shops): they stay. Long thin rows of houses go.
    const area = Math.abs(signedArea(building.p));
    const span = Math.max(box[2] - box[0], box[3] - box[1]);
    const depth = area / Math.max(span, 1);
    if (building.g || building.h > 10 || (area > 300 && depth > 13)) block.big.push({ ring: building.p, box });
    else block.small.push(building);
  }
  for (const house of city.houses || []) {
    if (!inSur(house.c[0], house.c[1])) continue;
    const block = blockAt(house.c[0], house.c[1]);
    if (block) block.houses.push(house);
  }
  const parkGrid = new Grid();
  for (const ring of city.parks || []) {
    const box = bbox(ring);
    if (box[2] < X0 || box[0] > X1 || box[3] < Y0 || box[1] > Y1) continue;
    parkGrid.add({ ring, box }, box);
  }
  const inPark = (x, y) => parkGrid.at(x, y).some((p) => x >= p.box[0] && x <= p.box[2] && y >= p.box[1] && y <= p.box[3] && inRing(x, y, p.ring));

  let seed = 0;
  for (const block of blocks) {
    if (block.small.length + block.houses.length < 4) continue; // not a residential block
    const ring = block.ring;
    const n = ring.length - (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0);
    const ccw = signedArea(ring) > 0;
    const edges = [];
    for (let i = 0; i < n; i += 1) {
      const a = ring[i];
      const b = ring[(i + 1) % n];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len >= LOT_W) edges.push({ a, b, len });
    }
    edges.sort((p, q) => q.len - p.len);
    const free = (x, y) =>
      inRing(x, y, ring) &&
      !removed(x, y) &&
      !inPark(x, y) &&
      !block.big.some((g) => x >= g.box[0] - 1 && x <= g.box[2] + 1 && y >= g.box[1] - 1 && y <= g.box[3] + 1 && inRing(x, y, g.ring)) &&
      !lotGrid.at(x, y).some((lot) => inLot(lot, x, y));
    let placed = 0;
    for (const { a, b, len } of edges) {
      const dx = (b[0] - a[0]) / len;
      const dy = (b[1] - a[1]) / len;
      // u along the edge, chosen so that v (90 degrees to its left) points out of the block.
      const c = ccw ? -dx : dx;
      const s = ccw ? -dy : dy;
      const count = Math.floor(len / LOT_W);
      const start = (len - count * LOT_W) / 2;
      let run = 0;
      for (let k = 0; k < count; k += 1) {
        const t = start + (k + 0.5) * LOT_W;
        const lot = { x: a[0] + dx * t, y: a[1] + dy * t, c, s };
        // Sample the lot (inset 0.6 m) on a 1.5 m grid: every point must be free.
        let ok = true;
        for (let u = -LOT_W / 2 + 0.6; u <= LOT_W / 2 - 0.6 + 1e-6 && ok; u += (LOT_W - 1.2) / 3) {
          for (let v = -0.6; v >= -LOT_D + 0.6 - 1e-6; v -= (LOT_D - 1.2) / 7) {
            if (!free(lot.x + u * c - v * s, lot.y + u * s + v * c)) {
              ok = false;
              break;
            }
          }
        }
        if (!ok) {
          run = 0;
          continue;
        }
        seed += 1;
        lot.seed = seed;
        lot.mirror = run % 2;
        // The twin of a first half is the next lot along the edge (+d), the twin of a second half the previous one.
        lot.join = (lot.mirror ? -1 : 1) * (ccw ? -1 : 1);
        lot.pairSeed = lot.mirror ? lots[lots.length - 1].pairSeed : seed;
        run += 1;
        lots.push(lot);
        placed += 1;
        const corners = [[-3, 0], [3, 0], [3, -LOT_D], [-3, -LOT_D]].map(([u, v]) => [lot.x + u * c - v * s, lot.y + u * s + v * c]);
        lotGrid.add(lot, bbox(corners));
      }
    }
    if (!placed) continue;
    // The generic houses whose centre falls on a lot go; the rest of the block (deep interiors, odd corners) stays.
    const onLots = (x, y) => lotGrid.at(x, y).some((lot) => inLot(lot, x, y, 1.5));
    for (const building of block.small) {
      const box = bbox(building.p);
      if (onLots((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)) skip.add(building);
    }
    for (const house of block.houses) if (onLots(house.c[0], house.c[1])) skip.add(house);
  }
  for (const lot of lots) drawHouse(S, ground, height, lot);
  const onLot = (x, y) => lotGrid.at(x, y).some((lot) => inLot(lot, x, y, 0.5));
  return { skip, onLot, count: lots.length };
}
