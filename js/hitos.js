// Hand-modelled landmarks of the casco, in Talca's way (docs/ESTETICA.md of talca-isometrica): the footprint is the
// real one, the elevation is interpreted from photos, and everything is drawn with few flat colours and big details.
//
// Rules taken from there:
//  - Facade details are faces parallel to the wall, a few cm in front of it and in fixed layers (0.06 panels and
//    openings, 0.09 bands and what sits on them, 0.12 on top of both), so two details never share a plane.
//  - Openings are dark and cool, trims are light or dark, two tones alternate where the real thing has rhythm.
//  - Nothing smaller than ~0.4 m is drawn, except where the real thing is exactly that (fence posts).
//
// Everything goes in `S`, a Lambert mesh without the procedural windows of the generic buildings: these windows are
// drawn by hand. Positions and sizes come from Google satellite / Street View images that the author supplied
// (2025-2026) and are approximate; each model says what is a measurement and what is a guess.

const K = {
  slate: [0.3, 0.35, 0.43],
  slate2: [0.26, 0.31, 0.39],
  trim: [0.16, 0.17, 0.19],
  cap: [0.2, 0.22, 0.25],
  glass: [0.17, 0.21, 0.26],
  glass2: [0.37, 0.46, 0.54],
  wood: [0.52, 0.36, 0.24],
  woodDark: [0.4, 0.28, 0.19],
  concrete: [0.72, 0.71, 0.68],
  roof: [0.56, 0.57, 0.58],
  red: [0.74, 0.16, 0.14],
  green: [0.45, 0.68, 0.25],
  white: [0.93, 0.92, 0.89],
  whiteShade: [0.84, 0.83, 0.8],
  iron: [0.14, 0.15, 0.16],
  yellow: [0.93, 0.7, 0.14],
  stone: [0.7, 0.69, 0.66],
  frond: [0.28, 0.46, 0.26],
  frond2: [0.21, 0.37, 0.21],
  trunk: [0.46, 0.37, 0.29],
  brick: [0.7, 0.46, 0.36],
  paving: [0.84, 0.8, 0.73],
  schoolYellow: [0.93, 0.77, 0.1],
  schoolYellow2: [0.86, 0.69, 0.08],
  cream: [0.9, 0.83, 0.68],
  blue: [0.11, 0.3, 0.78],
  blueDark: [0.08, 0.2, 0.55],
  gray: [0.62, 0.66, 0.7],
  grayDark: [0.3, 0.32, 0.34],
  roofBrown: [0.46, 0.38, 0.32],
  gantzWall: [0.93, 0.92, 0.88],
  gantzRoof: [0.5, 0.45, 0.4],
};

export function quad(S, a, b, c, d, color, n) {
  const ux = b[0] - a[0];
  const uy = b[1] - a[1];
  const uz = b[2] - a[2];
  const vx = c[0] - a[0];
  const vy = c[1] - a[1];
  const vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  if (nx * n[0] + ny * n[1] + nz * n[2] >= 0) {
    S.tri(a, b, c, color);
    S.tri(a, c, d, color);
  } else {
    S.tri(a, c, b, color);
    S.tri(a, d, c, color);
  }
}

// Local frame of a landmark: origin (cx, cy) in grid metres, u axis at `deg` degrees from east, v 90 degrees to its
// left, h up from the ground at the origin (h0). P(u, v, h) gives the three.js position (x, y, -north).
export class Frame {
  constructor(S, height, cx, cy, deg) {
    this.S = S;
    this.cx = cx;
    this.cy = cy;
    const a = (deg * Math.PI) / 180;
    this.c = Math.cos(a);
    this.s = Math.sin(a);
    this.h0 = height(cx, cy);
  }

  xy(u, v) {
    return [this.cx + u * this.c - v * this.s, this.cy + u * this.s + v * this.c];
  }

  P(u, v, h) {
    const [x, y] = this.xy(u, v);
    return [x, this.h0 + h, -y];
  }

  // Outward direction of the axis in three.js coordinates.
  dir(axis, sign) {
    return axis === "u" ? [this.c * sign, 0, -this.s * sign] : [-this.s * sign, 0, -this.c * sign];
  }

  // A vertical face on the plane `axis` = k, spanning a0..a1 along the other axis and h0..h1 in height, facing `sign`
  // along `axis`; `off` moves it that far outward (the relief layers).
  face(axis, k, sign, a0, a1, h0, h1, color, off = 0) {
    const kk = k + sign * off;
    const at = axis === "v" ? (a, h) => this.P(a, kk, h) : (a, h) => this.P(kk, a, h);
    quad(this.S, at(a0, h0), at(a1, h0), at(a1, h1), at(a0, h1), color, this.dir(axis, sign));
  }

  top(u0, v0, u1, v1, h, color) {
    quad(this.S, this.P(u0, v0, h), this.P(u1, v0, h), this.P(u1, v1, h), this.P(u0, v1, h), color, [0, 1, 0]);
  }

  // A box: four walls from the ground (sunk `skirt` m when it starts at 0, so slopes never show a gap) and a flat top.
  box(u0, v0, u1, v1, h0, h1, wall, roof, skirt = 1.5) {
    const lo = h0 <= 0 ? h0 - skirt : h0;
    this.face("v", v0, -1, u0, u1, lo, h1, wall);
    this.face("v", v1, 1, u0, u1, lo, h1, wall);
    this.face("u", u0, -1, v0, v1, lo, h1, wall);
    this.face("u", u1, 1, v0, v1, lo, h1, wall);
    if (roof) this.top(u0, v0, u1, v1, h1, roof);
  }

  // A box whose roof rises along u from hA (at u0) to hB (at u1): a mono-pitch nave.
  shed(u0, v0, u1, v1, hA, hB, wall, roof, skirt = 1.5) {
    const S = this.S;
    quad(S, this.P(u0, v0, -skirt), this.P(u1, v0, -skirt), this.P(u1, v0, hB), this.P(u0, v0, hA), wall, this.dir("v", -1));
    quad(S, this.P(u0, v1, -skirt), this.P(u1, v1, -skirt), this.P(u1, v1, hB), this.P(u0, v1, hA), wall, this.dir("v", 1));
    this.face("u", u0, -1, v0, v1, -skirt, hA, wall);
    this.face("u", u1, 1, v0, v1, -skirt, hB, wall);
    if (roof) quad(S, this.P(u0, v0, hA), this.P(u1, v0, hB), this.P(u1, v1, hB), this.P(u0, v1, hA), roof, [0, 1, 0]);
  }
}

export function buildHitos(ctx) {
  const { S, height, drape, plaza } = ctx;
  const edits = [];
  const noTrees = [];
  const trees = []; // [x, y, size] added to the map's tree field (it drops those inside a noTrees ring)
  const frame = (cx, cy, deg) => new Frame(S, height, cx, cy, deg);
  const worldRing = (f, u0, v0, u1, v1) => [f.xy(u0, v0), f.xy(u1, v0), f.xy(u1, v1), f.xy(u0, v1)];

  // A fence between two world points: posts every `gap` m plus a top and a bottom rail. Segments inside a gate are
  // left out.
  function fence(points, h, color, { gap = 3, gates = [], gateHalf = 3, base = null, baseH = 0.8 } = {}) {
    for (let i = 0; i < points.length - 1; i += 1) {
      const [ax, ay] = points[i];
      const [bx, by] = points[i + 1];
      const len = Math.hypot(bx - ax, by - ay);
      const steps = Math.max(1, Math.round(len / gap));
      const deg = (Math.atan2(by - ay, bx - ax) * 180) / Math.PI;
      for (let k = 0; k < steps; k += 1) {
        const x0 = ax + ((bx - ax) * k) / steps;
        const y0 = ay + ((by - ay) * k) / steps;
        const x1 = ax + ((bx - ax) * (k + 1)) / steps;
        const y1 = ay + ((by - ay) * (k + 1)) / steps;
        const mx = (x0 + x1) / 2;
        const my = (y0 + y1) / 2;
        if (gates.some(([gx, gy]) => Math.hypot(gx - mx, gy - my) < gateHalf)) continue;
        const f = frame(mx, my, deg);
        const half = Math.hypot(x1 - x0, y1 - y0) / 2;
        if (base) f.box(-half, -0.12, half, 0.12, 0, baseH, base, base, 0.6);
        f.box(-0.25, -0.25, 0.25, 0.25, 0, h, color, color, 0.6);
        f.box(-half, -0.12, half, 0.12, h * 0.8, h * 0.8 + 0.28, color, color);
        f.box(-half, -0.1, half, 0.1, h * 0.2, h * 0.2 + 0.22, color, color);
      }
    }
  }

  function palm(x, y, h) {
    const f = frame(x, y, 0);
    f.box(-0.3, -0.3, 0.3, 0.3, 0, h * 0.55, K.trunk, K.trunk);
    f.box(-0.24, -0.24, 0.24, 0.24, h * 0.55, h, K.trunk, K.trunk);
    for (let k = 0; k < 8; k += 1) {
      const g = frame(x, y, k * 45);
      const long = k % 2 ? 2.4 : 3.2;
      g.box(0.1, -0.45, long, 0.45, h - 0.1, h + 0.15, K.frond, K.frond, 0);
      g.box(0.3, -0.35, long * 0.7, 0.35, h - 0.5, h - 0.3, K.frond2, K.frond2, 0);
    }
  }

  // ---- Sexta Compañía del Cuerpo de Bomberos de Quinta Normal (Av. La Estrella) -------------------------------------
  // Source: Street View photo of the facade (author's image). Measured: footprint from the 2026 satellite image
  // calibrated against the SAR La Estrella roof (strip ~36 x 9 m centred near (-33, -96)); facade proportions from the
  // photo (24 m long, 9 m high, 5 glass panels + 3 trucks, 4 windows, 2 wood louvres, framed door). Guessed: the
  // facade faces north onto the yard (the long side, away from the avenue), the annex at the east end, the roof.
  function bomberos() {
    const L = 24.5;
    const W = 9.5;
    const H = 9;
    const f = frame(-37, -96.2, -3);
    const vf = W / 2;
    const bu = (s) => L / 2 - s; // s: distance from the east end, as seen by someone facing the facade
    const panel = (s0, s1, h0, h1, color, off) => f.face("v", vf, 1, bu(s1), bu(s0), h0, h1, color, off);

    f.box(-L / 2, -W / 2, L / 2, W / 2, 0, H, K.slate, K.roof);
    // Corrugated cladding: panels of two tones every 2.45 m, above the glazing and over the whole right-hand part.
    for (let k = 0; k * 2.45 < L; k += 1) {
      if (k % 2 === 0) continue;
      const s0 = k * 2.45;
      const s1 = Math.min(L, s0 + 2.45);
      panel(s0, s1, 5.1, H, K.slate2, 0.04);
      if (s1 > 13.1) panel(Math.max(s0, 13.1), s1, 0, 5.1, K.slate2, 0.04);
    }
    // Ground floor: dark frame with six glass panels and the trucks behind them.
    panel(0.1, 13.1, 0, 5.1, K.trim, 0.06);
    const cuts = [0.1, 2.4, 4.7, 7.0, 9.2, 11.5, 13.1];
    for (let i = 0; i < 6; i += 1) panel(cuts[i] + 0.25, cuts[i + 1] - 0.25, 0.35, 4.4, K.glass, 0.09);
    for (const t of [
      { s: 0.7, w: 3.7, color: K.red },
      { s: 5.0, w: 3.9, color: K.green },
      { s: 9.5, w: 3.0, color: K.red },
    ]) {
      panel(t.s, t.s + t.w, 0.5, 2.5, t.color, 0.12);
      panel(t.s + 0.2, t.s + t.w - 0.2, 2.5, 3.3, K.white, 0.12);
    }
    // Upper floor: four windows with a dark frame, two wood louvres, the framed entrance and the window above it.
    for (const [s0, s1] of [[1.6, 3.5], [5.8, 7.3], [9.0, 10.5], [11.0, 12.5]]) {
      panel(s0 - 0.15, s1 + 0.15, 6.35, 8.15, K.trim, 0.06);
      panel(s0, s1, 6.5, 8.0, K.glass2, 0.09);
    }
    for (const [s0, s1] of [[14.3, 16.0], [19.8, 21.0]]) {
      panel(s0, s1, 2.5, 7.4, K.wood, 0.09);
      for (let h = 2.8; h < 7.2; h += 0.9) panel(s0, s1, h, h + 0.3, K.woodDark, 0.12);
    }
    panel(16.5, 19.2, 0, 4.9, K.trim, 0.06);
    panel(17.3, 18.7, 0, 3.0, K.wood, 0.09);
    panel(17.1, 18.5, 3.5, 4.5, K.glass2, 0.09);
    panel(0, L, H - 0.55, H, K.cap, 0.09); // parapet cap
    f.box(-4, -1.5, -1, 1.5, H, H + 0.9, K.whiteShade, K.whiteShade, 0); // roof unit
    // Annex at the east end (guessed: the satellite strip is longer than the facade of the photo).
    f.box(L / 2, -W / 2, L / 2 + 9, W / 2, 0, 4.3, [0.66, 0.66, 0.63], K.roof);
    // Concrete forecourt in front of the facade and the iron fence with its palms.
    drape(worldRing(f, -L / 2 - 1, W / 2, L / 2 + 10, W / 2 + 9), K.concrete, 0.38);
    const fz = (s, v) => f.xy(bu(s), W / 2 + v);
    fence([fz(13, 3.6), fz(L + 16, 3.6)], 1.9, K.iron, { gap: 2.6 });
    palm(...fz(22.5, 6.3), 7.5);
    palm(...fz(26.5, 7.2), 6.5);
    noTrees.push(worldRing(f, -L / 2 - 3, -W / 2, L / 2 + 11, W / 2 + 10));
    edits.push({ rect: [-56, -107, -12, -84], remove: true });
  }

  // ---- Capilla del Colegio Madre Ana Eugenia (Av. La Estrella 1183) -------------------------------------------------
  // Source: Street View photo (author's image, 2025). Measured: position and ~28 x 17 m of the white roof from the
  // satellite image, axes along Av. La Estrella (heading 75 deg). Guessed: heights (the photo has no scale: door 2.8 m,
  // nave 6.2 m rising to 7.8 m, tower 11.5 m), the porch depth and where the fence and the statue stand.
  function capilla() {
    const f = frame(-76.6, 29.8, 75); // u runs north-north-east along the avenue, v to the west, the street is at -v
    f.shed(-9, -8, 14, 8, 6.2, 7.8, K.white, K.white);
    // Low porch along the street between the tower and the nave.
    f.box(-12, -11, 3, -8, 0, 3.0, K.white, K.white);
    f.top(-12, -11, 3, -10.7, 3.0, K.whiteShade);
    // Door under a canopy, on the street face of the nave.
    f.face("v", -8, -1, 5.4, 7.8, 0, 2.9, K.woodDark, 0.06);
    f.face("v", -8, -1, 5.6, 7.6, 0, 2.8, K.wood, 0.09);
    f.face("v", -8, -1, 5.6, 7.6, 1.9, 2.1, K.woodDark, 0.12);
    f.box(4, -9.6, 9.4, -8, 3.2, 3.55, K.white, K.whiteShade, 0);
    // Cross on the nave (charcoal, thicker than the real one so it reads).
    f.face("v", -8, -1, 11.7, 12.2, 3.9, 7.0, [0.28, 0.28, 0.29], 0.06);
    f.face("v", -8, -1, 10.7, 13.2, 5.7, 6.2, [0.28, 0.28, 0.29], 0.06);
    // Bell tower at the south end: a narrow shaft with a slit, the belfry opening with its bell and a darker cap.
    f.box(-13, -11, -10.5, -8.5, 0, 11.5, K.white, K.whiteShade);
    f.face("v", -11, -1, -12.2, -11.3, 4.0, 6.4, K.glass, 0.06);
    f.face("u", -10.5, 1, -10.4, -9.1, 8.3, 10.2, K.glass, 0.06);
    f.face("u", -10.5, 1, -10.0, -9.5, 8.6, 9.6, [0.34, 0.27, 0.2], 0.09);
    f.face("v", -11, -1, -13, -10.5, 8.3, 10.2, K.glass, 0.06);
    f.box(-13.2, -11.2, -10.3, -8.3, 11.5, 11.9, K.stone, K.stone, 0);
    // Black iron fence along the front, open at the door, white statue on a pedestal and the yellow guard rail.
    const fx = (u, v) => f.xy(u, v);
    const door = fx(6.5, -14);
    fence([fx(-16, -14), fx(20, -14)], 1.9, K.iron, { gap: 3, gates: [door], gateHalf: 2.2 });
    f.box(2.4, -12.6, 3.4, -11.6, 0, 1.0, K.stone, K.stone);
    f.box(2.65, -12.35, 3.15, -11.85, 1.0, 2.7, K.white, K.white, 0);
    fence([fx(-16, -19.5), fx(20, -19.5)], 1.0, K.yellow, { gap: 2.5 });
    noTrees.push(worldRing(f, -16, -20, 16, 9));
    edits.push({ at: [-110, 42], keep: [-200, -200, -96.5, 200] });
  }

  // ---- Plaza de Armas: iron fence on its whole contour, with gates, and the entrance esplanade -------------------------
  // Source: the author's description (esplanade before the entrance, fence around the contour). Guessed: the gate
  // positions and that the main entrance, with the esplanade, is the corner of Av. La Estrella and San Francisco.
  function plazaFence() {
    if (!plaza) return;
    const mid = (a, b, t = 0.5) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const gates = [
      mid(plaza[0], plaza[1]), // corner Av. La Estrella / San Francisco (main entrance)
      mid(plaza[13], plaza[0], 0.6), // San Francisco
      mid(plaza[1], plaza[2]), // Av. La Estrella
      mid(plaza[6], plaza[7], 0.38), // south
      [50.2, -5], // east
    ];
    const ring = plaza.concat([plaza[0]]);
    fence(ring, 1.7, K.iron, { gap: 3.2, gates, gateHalf: 3.4 });
    // Esplanade: a paved apron inside the main entrance, edged in brick.
    const g = gates[0];
    const a = Math.atan2(plaza[1][1] - plaza[0][1], plaza[1][0] - plaza[0][0]);
    const f = frame(g[0], g[1], (a * 180) / Math.PI);
    drape(worldRing(f, -6, 2, 6, 13), K.paving, 0.47);
    drape(worldRing(f, -6, 2, 6, 3), K.brick, 0.5);
    drape(worldRing(f, -6, 12, 6, 13), K.brick, 0.5);
    drape(worldRing(f, -6, 3, -5, 12), K.brick, 0.5);
    drape(worldRing(f, 5, 3, 6, 12), K.brick, 0.5);
    noTrees.push(worldRing(f, -7, 1.5, 7, 14));
  }


  // Rows of windows on a wall: floors is [[h0, h1], ...]; every `pitch` m, `w` wide, with a pale sill.
  function windows(f, axis, k, sign, a0, a1, floors, { pitch = 3.1, w = 1.5, glass = K.glass2, sill = K.white } = {}) {
    for (const [h0, h1] of floors) {
      for (let a = a0 + 1.2; a + w <= a1 - 0.8; a += pitch) {
        f.face(axis, k, sign, a - 0.12, a + w + 0.12, h0 - 0.12, h1 + 0.1, K.trim, 0.06);
        f.face(axis, k, sign, a, a + w, h0, h1, glass, 0.09);
        f.face(axis, k, sign, a - 0.15, a + w + 0.15, h0 - 0.3, h0 - 0.12, sill, 0.09);
      }
    }
  }

  // ---- Escuela Básica Estrella de Chile (San Francisco / Diagonal Dagoberto Godoy) -----------------------------------
  // Source: two Street View photos from San Francisco (author's images, 2025). Measured: the footprint from the
  // 2026 satellite image (U of three wings around a courtyard, gym closing the south-east, ~58 x 78 m). Seen in the
  // photos: three yellow floors with rows of small windows and a white louvred band under the roof, a long low yellow
  // wall with the school's name along the street and a white gate fence. Guessed: floor height (3.3 m), the roof
  // colour, which faces carry windows, and the gym (seen only from above: grey vault).
  function escuela() {
    const H = 10;
    const floors = [[1.0, 2.5], [4.3, 5.8], [7.6, 9.1]];
    const wing = (x0, y0, x1, y1, windowFaces) => {
      const f = frame((x0 + x1) / 2, (y0 + y1) / 2, 0);
      const w = x1 - x0;
      const d = y1 - y0;
      f.box(-w / 2, -d / 2, w / 2, d / 2, 0, H, K.schoolYellow, K.roof);
      f.box(-w / 2 - 0.3, -d / 2 - 0.3, w / 2 + 0.3, d / 2 + 0.3, H - 0.5, H, K.schoolYellow2, null, 0);
      if (windowFaces.includes("N")) windows(f, "v", d / 2, 1, -w / 2, w / 2, floors);
      if (windowFaces.includes("S")) windows(f, "v", -d / 2, -1, -w / 2, w / 2, floors);
      if (windowFaces.includes("E")) windows(f, "u", w / 2, 1, -d / 2, d / 2, floors);
      if (windowFaces.includes("W")) windows(f, "u", -w / 2, -1, -d / 2, d / 2, floors);
      if (windowFaces.includes("N")) {
        // white louvred band under the roof, as in the photos
        f.face("v", d / 2, 1, -w / 2 + 1, w / 2 - 1, 8.0, 9.2, K.white, 0.12);
      }
    };
    wing(317, 34, 371, 48, "NS");
    wing(358, -2, 371, 34, "EW");
    wing(304, -27, 319, 34, "EW");
    // Gym: grey vaulted roof, yellow walls, closing the courtyard to the south-east.
    const g = frame(350, -15, 0);
    g.box(-18, -12.5, 18, 12.5, 0, 7.5, K.schoolYellow, [0.62, 0.63, 0.63]);
    g.box(-18.4, -12.9, 18.4, 12.9, 7.0, 7.5, K.gray, null, 0);
    for (let u = -14; u <= 14; u += 4.7) g.face("v", 12.5, 1, u, u + 1.6, 3.2, 5.6, K.glass, 0.06);
    // Courtyard floor and the street wall with its gate.
    drape([[320, -2], [358, -2], [358, 34], [320, 34]], K.stone, 0.4);
    const wall = (x0, x1, h) => {
      const f = frame((x0 + x1) / 2, 54, 0);
      f.box(-(x1 - x0) / 2, -0.3, (x1 - x0) / 2, 0.3, 0, h, K.schoolYellow, K.schoolYellow2);
    };
    wall(304, 326, 2.4);
    wall(352, 372, 2.4);
    fence([[326, 54], [352, 54]], 2.2, K.white, { gap: 2.4, base: K.schoolYellow, baseH: 0.9 });
    noTrees.push(worldRing(frame(338, 10, 0), -36, -40, 36, 40));
    edits.push({ rect: [298, -36, 372, 53], remove: true });
  }

  // ---- Fundación Gantz, Hospital del Niño con Fisura (El Lazo 8545-8552) --------------------------------------------
  // Source: one Street View photo from El Lazo (author's image, 2025): a single white storey with a low roof behind a
  // lawn and a black iron fence on grey pillars, the foundation's sign on the left. Measured: footprint from the
  // satellite image (a long band with a cross wing, ~46 x 24 m). Guessed: height 3.4 m, the roof pitch and the wing.
  function gantz() {
    const f = frame(340, -91, 0);
    f.shed(-23, -5, 23, 4, 3.2, 4.3, K.gantzWall, K.gantzRoof);
    windows(f, "v", -5, -1, -23, 23, [[1.0, 2.4]], { pitch: 3.6, w: 2.0, glass: K.glass });
    f.face("v", -5, -1, -3, -0.8, 0, 2.5, K.woodDark, 0.09); // entrance
    f.box(-4.5, -8.5, 0.5, -5, 2.7, 3.0, K.white, K.whiteShade, 0); // canopy
    const w = frame(321, -84, 0);
    w.box(-5, -9, 5, 9, 0, 3.3, K.gantzWall, K.gantzRoof);
    drape([[333, -104], [355, -104], [355, -96], [333, -96]], K.paving, 0.4); // walk to the entrance
    // Fence on grey pillars along El Lazo (the street is at y = -127), solid dark panel at the west end.
    const pts = [[292, -120], [366, -120]];
    fence(pts, 2.2, K.iron, { gap: 3 });
    for (let x = 292; x <= 366; x += 6) {
      const q = frame(x, -120, 0);
      q.box(-0.4, -0.4, 0.4, 0.4, 0, 2.5, K.stone, K.stone, 0.6);
    }
    const wall = frame(301, -120, 0);
    wall.box(-9, -0.2, 9, 0.2, 0, 2.3, [0.2, 0.22, 0.23], [0.2, 0.22, 0.23]);
    edits.push({ rect: [296, -112, 366, -76], remove: true });
  }

  // ---- Escuela Santa Beatriz (Av. La Estrella 1082) ----------------------------------------------------------------
  // Source: Street View photo from the avenue (author's image, 2025): two storeys, cream walls with a blue band, the
  // blue name sign, a canopy over the entrance, black gate between yellow walls, yellow guard rail on the pavement.
  // Measured: the broken footprint of the generic building is replaced; position from the satellite image (set back
  // ~12 m from the avenue, with a concrete forecourt). Guessed: depths, heights, and the one-storey wing behind.
  function santaBeatriz() {
    const f = frame(-96, -108, 80.8);
    f.box(-16, 0, 16, 11, 0, 7.6, K.cream, K.roofBrown);
    f.box(-16.2, -0.2, 16.2, 11.2, 6.2, 7.6, K.blue, null, 0); // blue top band
    f.face("v", 0, -1, -16, 16, 3.0, 4.1, K.blue, 0.06); // sign band
    f.face("v", 0, -1, -9, 9, 4.6, 6.2, K.cream, 0.09); // academic banner
    f.face("v", 0, -1, -8.3, 8.3, 4.8, 6.0, [0.86, 0.78, 0.5], 0.12);
    windows(f, "v", 0, -1, -16, -9, [[4.5, 5.9]], { pitch: 3.0, w: 1.6, sill: K.cream });
    windows(f, "v", 0, -1, 9, 16, [[4.5, 5.9]], { pitch: 3.0, w: 1.6, sill: K.cream });
    f.box(-3.5, -3.2, 3.5, 0, 2.7, 3.0, [0.86, 0.66, 0.2], [0.86, 0.66, 0.2], 0); // awning
    f.face("v", 0, -1, -2.6, 2.6, 0, 2.6, K.glass, 0.06);
    f.box(-16, 11, 16, 42, 0, 4.5, K.cream, K.roofBrown); // one-storey wing behind (guess)
    drape(worldRing(f, -17, -14, 17, 0), K.concrete, 0.4);
    const fx = (u, v) => f.xy(u, v);
    fence([fx(-20, -13), fx(20, -13)], 2.1, K.iron, { gap: 2.6, gates: [fx(0, -13)], gateHalf: 3 });
    const yellowWall = (u0, u1) => {
      const q = frame(...fx((u0 + u1) / 2, -13), 80.8);
      q.box(-(u1 - u0) / 2, -0.3, (u1 - u0) / 2, 0.3, 0, 2.5, K.yellow, K.yellow);
    };
    yellowWall(-8, -3.2);
    yellowWall(3.2, 4.4);
    fence([fx(-26, -17.5), fx(26, -17.5)], 1.0, K.yellow, { gap: 2.5 });
    palm(...fx(-19, 1), 7);
    palm(...fx(19, 2), 7.5);
    noTrees.push(worldRing(f, -18, -18, 18, 44));
    edits.push({ rect: [-160, -130, -102, -85], remove: true });
  }

  // ---- Colegio Madre Ana Eugenia, frente por Av. La Estrella ---------------------------------------------------------
  // Source: Street View photo (author's image): from the street only a grey iron fence on a red base and three palms
  // inside are seen; the school buildings behind are not visible, so they stay the generic ones (tile roofs).
  function madreAna() {
    const f = frame(-76.6, 29.8, 75);
    const a = f.xy(-16, -14);
    const ang = (260.8 * Math.PI) / 180;
    const b = [a[0] + Math.cos(ang) * 62, a[1] + Math.sin(ang) * 62];
    fence([a, b], 2.4, K.gray, { gap: 2.4, base: [0.7, 0.2, 0.18], baseH: 0.8, gates: [[a[0] + Math.cos(ang) * 30, a[1] + Math.sin(ang) * 30]], gateHalf: 3 });
    for (const d of [8, 18, 29]) palm(a[0] + Math.cos(ang) * d + 6.5, a[1] + Math.sin(ang) * d + 1, 9);
  }

  // ---- SAR La Estrella (Servicio de Alta Resolutividad) ------------------------------------------------------------
  // Source: one Street View photo from El Lazo 8712 (author's image): a white building with arched and grated windows
  // behind a white wall with blue panels and a blue iron gate. Guessed: that the wall belongs to the SAR lot (it is
  // in front of the low white building at x 150-166); the SAR's main roof (the big grey roof at x 59-97) is only
  // seen from above, so it keeps its generic volume, painted white with a light roof.
  function sar() {
    const x0 = 120;
    const x1 = 192;
    const y = -123;
    for (let x = x0; x <= x1; x += 6) {
      const q = frame(x, y, 0);
      q.box(-0.35, -0.35, 0.35, 0.35, 0, 3.1, K.white, K.white, 0.6);
    }
    const base = frame((x0 + x1) / 2, y, 0);
    const L = (x1 - x0) / 2;
    base.box(-L, -0.15, L, 0.15, 0, 1.6, K.white, K.white);
    base.box(-L, -0.12, L, 0.12, 1.6, 2.9, K.blue, K.blue, 0);
    fence([[x0, y], [x1, y]], 3.4, K.blueDark, { gap: 3, gates: [[166, y]], gateHalf: 3 });
    const gate = frame(166, y, 0);
    gate.box(-2.6, -0.1, 2.6, 0.1, 0, 2.7, K.blue, K.blue, 0);
    edits.push({ paint: [55, -70, 135, -4], wall: [0.94, 0.94, 0.92], roof: [0.78, 0.79, 0.8] });
    edits.push({ paint: [145, -100, 172, -78], wall: [0.94, 0.94, 0.92], roof: [0.74, 0.75, 0.76] });
  }

  // ---- Pudahuel Sur: Av. La Laguna Sur, Isla Grande de Tierra del Fuego y Víctor Jara --------------------------------
  // Source: the author's description (the CESFAM Dr. Gustavo Molina, the Escuela Juanita Fernández behind it; across
  // Tierra del Fuego a jardín infantil on the corner of Laguna Sur, the Colegio Gerónimo de Alderete, and courts along
  // Víctor Jara, the first one roofed), OSM (SAPU w385508286, pitches w606519711-714, school and clinic nodes) and the
  // Esri satellite image (z18, ~2015-2020). Measured: every footprint and court from the image, against the grid marks
  // (±2 m). Guessed: all heights (one storey 3.5-4.5 m, two storeys ~7 m, gyms 8-9 m), wall colours, windows, the
  // roofed court's open sides, the jardín's coloured panels and play yard, the fences.
  // A gable building in frame f: walls up to h, ridge rh higher along u (ridge "u") or along v (ridge "v").
  function gable(f, u0, v0, u1, v1, h, rh, wall, roof, roof2, ridge = "v", ov = 0.4) {
    f.box(u0, v0, u1, v1, 0, h, wall, null);
    if (ridge === "v") {
      const um = (u0 + u1) / 2;
      quad(S, f.P(u0 - ov, v0 - ov, h - 0.12), f.P(um, v0 - ov, h + rh), f.P(um, v1 + ov, h + rh), f.P(u0 - ov, v1 + ov, h - 0.12), roof, [0, 1, 0]);
      quad(S, f.P(um, v0 - ov, h + rh), f.P(u1 + ov, v0 - ov, h - 0.12), f.P(u1 + ov, v1 + ov, h - 0.12), f.P(um, v1 + ov, h + rh), roof2, [0, 1, 0]);
      quad(S, f.P(u0, v0, h), f.P(u1, v0, h), f.P(um, v0, h + rh), f.P(um, v0, h + rh), wall, f.dir("v", -1));
      quad(S, f.P(u0, v1, h), f.P(u1, v1, h), f.P(um, v1, h + rh), f.P(um, v1, h + rh), wall, f.dir("v", 1));
    } else {
      const vm = (v0 + v1) / 2;
      quad(S, f.P(u0 - ov, v0 - ov, h - 0.12), f.P(u1 + ov, v0 - ov, h - 0.12), f.P(u1 + ov, vm, h + rh), f.P(u0 - ov, vm, h + rh), roof, [0, 1, 0]);
      quad(S, f.P(u0 - ov, vm, h + rh), f.P(u1 + ov, vm, h + rh), f.P(u1 + ov, v1 + ov, h - 0.12), f.P(u0 - ov, v1 + ov, h - 0.12), roof2, [0, 1, 0]);
      quad(S, f.P(u0, v0, h), f.P(u0, v1, h), f.P(u0, vm, h + rh), f.P(u0, vm, h + rh), wall, f.dir("u", -1));
      quad(S, f.P(u1, v0, h), f.P(u1, v1, h), f.P(u1, vm, h + rh), f.P(u1, vm, h + rh), wall, f.dir("u", 1));
    }
  }

  // A court in frame f, centred at (0, 0): surface, a white border 0.4 m inside its edge and a centre line.
  function court(f, hu, hv, surface, { line = K.white, lift = 0.44, inner = null } = {}) {
    drape(worldRing(f, -hu, -hv, hu, hv), surface, lift);
    if (inner) {
      drape(worldRing(f, -inner[0], -inner[1], inner[0], inner[1]), inner[2], lift + 0.03);
      hu = inner[0];
      hv = inner[1];
    }
    const t = 0.4;
    const m = 0.6;
    const L = lift + 0.06;
    drape(worldRing(f, -hu + m, -hv + m, hu - m, -hv + m + t), line, L);
    drape(worldRing(f, -hu + m, hv - m - t, hu - m, hv - m), line, L);
    drape(worldRing(f, -hu + m, -hv + m, -hu + m + t, hv - m), line, L);
    drape(worldRing(f, hu - m - t, -hv + m, hu - m, hv - m), line, L);
    drape(worldRing(f, -hu + m, -t / 2, hu - m, t / 2), line, L);
  }

  function car(x, y, deg, color) {
    const f = frame(x, y, deg);
    f.box(-2.15, -0.9, 2.15, 0.9, 0, 0.8, color, color, 0.3);
    f.box(-1.2, -0.8, 1.0, 0.8, 0.8, 1.38, K.glass, color, 0);
  }

  function lagunaSur() {
    const CAR = [[0.93, 0.93, 0.91], [0.72, 0.74, 0.76], [0.45, 0.47, 0.49], [0.13, 0.13, 0.14], [0.68, 0.13, 0.11], [0.16, 0.23, 0.43]];
    const paved = [0.74, 0.72, 0.67];
    const asphalt = [0.42, 0.41, 0.39];
    const dirt = [0.78, 0.7, 0.55];
    const wallWhite = [0.92, 0.9, 0.85];
    const roofGrey = [0.66, 0.68, 0.69];
    const roofGrey2 = [0.6, 0.62, 0.63];
    const blockWest = [[-821, -2373], [-816, -2342], [-830, -2271], [-827, -2239], [-833, -2235], [-889, -2222], [-917, -2353], [-823, -2374]];
    const blockEast = [[-684, -2270], [-814, -2239], [-821, -2244], [-823, -2275], [-810, -2337], [-811, -2373], [-805, -2379], [-714, -2399], [-689, -2292]];
    const box = (x0, y0, x1, y1, h, wall, roof) => {
      const f = frame((x0 + x1) / 2, (y0 + y1) / 2, 0);
      f.box(-(x1 - x0) / 2, -(y1 - y0) / 2, (x1 - x0) / 2, (y1 - y0) / 2, 0, h, wall, roof);
      noTrees.push([[x0 - 1, y0 - 1], [x1 + 1, y0 - 1], [x1 + 1, y1 + 1], [x0 - 1, y1 + 1]]);
      return f;
    };
    const ground = (x0, y0, x1, y1, color, lift = 0.42) => drape([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], color, lift);

    // West block: paved school and clinic grounds, the dirt yard with trees north of the gym (OSM w655498579).
    drape(blockWest, paved, 0.38);
    drape([[-893, -2266], [-842, -2277], [-833, -2239], [-885, -2228]], dirt, 0.42);
    ground(-904, -2370, -889, -2322, asphalt);

    // CESFAM Dr. Gustavo Molina: one storey, a comb of four green gable roofs open to the south (the satellite image).
    const green = [0.43, 0.56, 0.47];
    const green2 = [0.37, 0.5, 0.41];
    const fc = frame(-866, -2339, 0);
    gable(fc, -22, 8, 18, 18, 4.2, 1.5, wallWhite, green, green2, "u");
    for (const u of [-22, -6, 10]) gable(fc, u, -18, u + 11, 8, 4.0, 1.5, wallWhite, green, green2, "v");
    for (const u of [-22, -6, 10]) windows(fc, "v", -18, -1, u, u + 11, [[1.0, 2.3]], { pitch: 3.2, w: 1.6, glass: K.glass });
    fc.face("v", -18, -1, -18.6, -14.4, 0, 2.6, K.glass, 0.09); // entrance of the west wing
    fc.box(-19.5, -21.5, -13.5, -18, 2.9, 3.2, K.white, K.whiteShade, 0); // canopy
    noTrees.push(worldRing(fc, -24, -20, 20, 20));
    box(-897, -2349, -889, -2333, 3.4, wallWhite, [0.82, 0.82, 0.8]);
    box(-844, -2345, -834, -2334, 3.5, wallWhite, [0.35, 0.37, 0.38]);
    box(-844, -2352, -836, -2346, 3.0, wallWhite, [0.8, 0.8, 0.78]);
    court(frame(-839, -2358.5, 0), 6, 5, [0.36, 0.55, 0.35]);
    for (let k = 0; k < 7; k += 1) car(-898, -2328 - k * 5.6, 0, CAR[(k * 5) % CAR.length]);

    // Escuela Juanita Fernández Solar, behind the clinic: a gym with a big grey roof, white two-storey pavilions
    // around a dark roofed patio, a low tan block on the clinic's side and a blue-roofed shed on the west edge.
    box(-888, -2294, -853, -2269, 8, [0.86, 0.84, 0.78], [0.74, 0.74, 0.72]);
    const fw = frame(-881, -2305.5, 0);
    gable(fw, -8, -11.5, 8, 11.5, 6.6, 1.4, wallWhite, roofGrey, roofGrey2, "v");
    windows(fw, "u", 8, 1, -11.5, 11.5, [[1.0, 2.4], [4.2, 5.6]], { pitch: 3.2, w: 1.6 });
    noTrees.push(worldRing(fw, -9, -12.5, 9, 12.5));
    box(-898, -2320, -890, -2292, 3.2, [0.8, 0.8, 0.78], [0.25, 0.38, 0.62]);
    const fp = frame(-854, -2301.5, 0); // the roofed patio: a dark roof on posts
    for (const u of [-11.5, 0, 11.5]) for (const v of [-5, 5]) fp.box(u - 0.2, v - 0.2, u + 0.2, v + 0.2, 0, 4.6, K.grayDark, K.grayDark, 0.5);
    fp.box(-12, -5.5, 12, 5.5, 4.6, 4.9, K.grayDark, [0.36, 0.38, 0.4], 0);
    noTrees.push(worldRing(fp, -13, -6.5, 13, 6.5));
    box(-866, -2321, -841, -2307, 4, [0.88, 0.84, 0.74], [0.72, 0.66, 0.55]);
    const fe = frame(-834.5, -2308.5, 0);
    gable(fe, -6.5, -16.5, 6.5, 16.5, 7, 1.2, wallWhite, roofGrey, roofGrey2, "v");
    windows(fe, "u", 6.5, 1, -16.5, 16.5, [[1.0, 2.4], [4.4, 5.8]], { pitch: 3.2, w: 1.6 });
    windows(fe, "u", -6.5, -1, -16.5, 16.5, [[1.0, 2.4], [4.4, 5.8]], { pitch: 3.2, w: 1.6 });
    noTrees.push(worldRing(fe, -7.5, -17.5, 7.5, 17.5));
    fence([[-828, -2240], [-822, -2271], [-816, -2343], [-821, -2372]], 2.2, K.iron, { gap: 3, gates: [[-819, -2300]], gateHalf: 2.5 });

    // East block: the tree strip along Tierra del Fuego on bare ground; the school yards paved.
    drape(blockEast, [0.66, 0.64, 0.5], 0.38);
    drape([[-772, -2316], [-702, -2296], [-714, -2398], [-776, -2385]], paved, 0.42);

    // Courts along Víctor Jara, at the street's angle (-14 deg), from Tierra del Fuego: the roofed one, the blue
    // tennis court in a green surround (OSM w606519714), a grey-brown multicourt and two of red clay (w606519711-713).
    const deg = -14;
    const fk = frame(-784.4, -2269.4, deg);
    court(fk, 10, 17, [0.32, 0.5, 0.38]);
    for (const u of [-10, 10]) for (let v = -17; v <= 17.01; v += 5.67) fk.box(u - 0.25, v - 0.25, u + 0.25, v + 0.25, 0, 8.4, [0.55, 0.57, 0.58], null, 0.5);
    fk.box(-10, -17.3, 10, -17, 0, 1.1, K.concrete, K.concrete, 0.5);
    fk.box(-10, 17, 10, 17.3, 0, 1.1, K.concrete, K.concrete, 0.5);
    const roofed = [0.8, 0.81, 0.8];
    const roofed2 = [0.73, 0.74, 0.73];
    quad(S, fk.P(-10.8, -17.8, 8.4), fk.P(0, -17.8, 9.6), fk.P(0, 17.8, 9.6), fk.P(-10.8, 17.8, 8.4), roofed, [0, 1, 0]);
    quad(S, fk.P(0, -17.8, 9.6), fk.P(10.8, -17.8, 8.4), fk.P(10.8, 17.8, 8.4), fk.P(0, 17.8, 9.6), roofed2, [0, 1, 0]);
    noTrees.push(worldRing(fk, -11.5, -18.5, 11.5, 18.5));
    const courts = [
      [-766, -2274, [0.33, 0.5, 0.4], [4.6, 11.5, [0.25, 0.4, 0.66]]],
      [-746.75, -2278.25, [0.56, 0.52, 0.47], null],
      [-726.75, -2283, [0.71, 0.45, 0.36], null],
      [-706.25, -2287.5, [0.71, 0.45, 0.36], null],
    ];
    for (const [x, y, surface, inner] of courts) {
      const f = frame(x, y, deg);
      court(f, 8.4, 16.4, surface, { inner });
      noTrees.push(worldRing(f, -9, -17, 9, 17));
    }
    const fn = frame(-736, -2280.8, deg); // chain-link fence along the row of open courts
    fence([fn.xy(-38.5, 17), fn.xy(41, 17)], 3, [0.2, 0.3, 0.24], { gap: 4, gates: [fn.xy(0, 17)], gateHalf: 2 });
    fence([fn.xy(-38.5, -17), fn.xy(41, -17)], 3, [0.2, 0.3, 0.24], { gap: 4 });

    // A small green-roofed building behind the roofed court.
    box(-807, -2309, -793, -2302, 3, wallWhite, [0.4, 0.5, 0.42]);

    // Jardín infantil, towards the corner of Laguna Sur and Tierra del Fuego: one white storey with a blue-roofed hall,
    // coloured panels on its walls, a play yard on rubber floor and the parking by the corner.
    const fj = box(-804, -2339, -776, -2313, 3.4, wallWhite, [0.85, 0.84, 0.8]);
    fj.box(-7, -12, 8, 1, 3.4, 4.4, wallWhite, [0.22, 0.4, 0.66], 0);
    const colours = [[0.93, 0.7, 0.14], [0.36, 0.62, 0.3], [0.8, 0.24, 0.2], [0.2, 0.45, 0.75]];
    for (let k = 0; k < 6; k += 1) fj.face("v", -13, -1, -12 + k * 4.2, -9.6 + k * 4.2, 0.6, 2.8, colours[k % 4], 0.06);
    for (let k = 0; k < 5; k += 1) fj.face("u", -14, -1, -11 + k * 4.6, -8.6 + k * 4.6, 0.6, 2.8, colours[(k + 1) % 4], 0.06);
    fj.face("v", -13, -1, 3, 5.4, 0, 2.5, K.woodDark, 0.09);
    ground(-801, -2349, -782, -2340, [0.75, 0.45, 0.35], 0.46);
    const play = frame(-791, -2344.5, 0);
    play.box(-3, -1.5, 0, 1.5, 0, 2.2, colours[0], colours[2]);
    play.box(0, -0.6, 4, 0.6, 1.0, 1.3, colours[1], colours[1], 0);
    play.box(4, -1.2, 6, 1.2, 0, 1.6, colours[3], colours[3]);
    noTrees.push([[-802, -2350], [-781, -2350], [-781, -2339], [-802, -2339]]);
    ground(-807, -2361, -790, -2349, asphalt, 0.46);
    for (let k = 0; k < 3; k += 1) car(-803 + k * 5.2, -2355, 90, CAR[(k * 2 + 1) % CAR.length]);
    noTrees.push([[-808, -2362], [-789, -2362], [-789, -2348], [-808, -2348]]);
    fence([[-806, -2349], [-781, -2349]], 1.8, [0.36, 0.62, 0.3], { gap: 2.5, gates: [[-795, -2349]], gateHalf: 1.6 });

    // Colegio Polivalente Gerónimo de Alderete: a long two-storey block to the north, the gym (tan roof) to the west,
    // a paved courtyard with a red court, a block on each of the east and south sides; a red court under a half roof
    // and the parking behind the north block.
    const school = (x0, y0, x1, y1, h, faces) => {
      const f = frame((x0 + x1) / 2, (y0 + y1) / 2, 0);
      const w = (x1 - x0) / 2;
      const d = (y1 - y0) / 2;
      gable(f, -w, -d, w, d, h, 1.1, wallWhite, [0.78, 0.78, 0.76], [0.7, 0.71, 0.7], w > d ? "u" : "v");
      const floors = h > 5 ? [[1.0, 2.4], [4.4, 5.8]] : [[1.0, 2.4]];
      if (faces.includes("N")) windows(f, "v", d, 1, -w, w, floors);
      if (faces.includes("S")) windows(f, "v", -d, -1, -w, w, floors);
      if (faces.includes("E")) windows(f, "u", w, 1, -d, d, floors);
      if (faces.includes("W")) windows(f, "u", -w, -1, -d, d, floors);
      noTrees.push(worldRing(f, -w - 1, -d - 1, w + 1, d + 1));
    };
    school(-766, -2341, -707, -2321, 7.2, "NS");
    school(-726, -2368, -709, -2344, 7.2, "W");
    school(-776, -2381, -716, -2368, 7.2, "NS");
    box(-775, -2366, -747, -2343, 9, [0.88, 0.84, 0.74], [0.68, 0.61, 0.5]);
    court(frame(-734.5, -2356.5, 0), 6.5, 7.5, [0.71, 0.45, 0.36]);
    court(frame(-741, -2310, 0), 9, 8, [0.71, 0.45, 0.36]);
    const fs = frame(-756, -2311, 0);
    fs.shed(-6, -9, 6, 9, 7.5, 5.5, [0.6, 0.62, 0.63], [0.62, 0.64, 0.66]);
    noTrees.push(worldRing(fs, -7, -10, 18, 10));
    ground(-728, -2319, -702, -2305, asphalt, 0.46);
    for (let k = 0; k < 5; k += 1) car(-724 + k * 5, -2312, 90, CAR[(k * 3) % CAR.length]);
    noTrees.push([[-729, -2320], [-701, -2320], [-701, -2304], [-729, -2304]]);

    // The trees of the satellite image: the dense grove along Tierra del Fuego (both sides, and filling the east
    // block's strip up to Laguna Sur) and the row in front of the clinic on Laguna Sur.
    const jitter = (x, y) => Math.sin(x * 12.9898 + y * 78.233) * 1.6;
    for (let y = -2372; y <= -2240; y += 6.5) {
      const tx = (yy, x0, y0, x1, y1) => x0 + ((yy - y0) * (x1 - x0)) / (y1 - y0);
      trees.push([tx(y, -828, -2240, -822, -2372) + jitter(y, 1) * 0.4, y, 3]);
      trees.push([tx(y, -812, -2240, -806, -2372) + jitter(y, 2) * 0.4, y + 3, 3]);
    }
    for (let x = -804; x <= -788; x += 7) {
      for (let y = -2368; y <= -2292; y += 7) trees.push([x + jitter(x, y), y + jitter(y, x), 3]);
    }
    for (let x = -905; x <= -830; x += 7) trees.push([x, -2335 + ((x + 1037) * -44) / 219 + 6.5 + jitter(x, 3) * 0.3, 3]);

    edits.push({ ring: blockWest, remove: true });
    edits.push({ ring: blockEast, remove: true });
  }

  // ---- Pudahuel Sur: Av. La Estrella con Av. La Laguna Sur -----------------------------------------------------------
  // Source: the author's description (the Colegio Padre Hurtado, three storeys or more, yellow with red columns; a grass
  // plaza beside it; the Parroquia Santa María del Sur, yellow with a tall tower and a cross, in a garden; the Laguna
  // Sur strip mall, one storey with a butcher, a pharmacy, a hairdresser…, parking and a fence all round; the Octava
  // Compañía de Bomberos, red with a black gate; the old Ekono, now a black two-storey Smart Fit entered from Laguna
  // Sur and shared with a bakery; the plaza across La Estrella, with trees, paths, a playground and exercise machines;
  // two synthetic-grass pitches to the east), OSM (church, mall, fire station, Ekono and pitch outlines) and the Esri
  // satellite image (z18). Measured: every footprint, the green plaza and its inner lawn, the plaza's extent and the
  // trees, against the grid marks (±2 m). Guessed: all heights, wall colours, windows, the shop fronts, which school
  // pavilions are the school's, the church's tower position (a white square at the east end of the nave) and the
  // layout of the plaza's lawns, playground and machines.
  function estrellaLagunaSur() {
    const CAR = [[0.93, 0.93, 0.91], [0.72, 0.74, 0.76], [0.45, 0.47, 0.49], [0.13, 0.13, 0.14], [0.68, 0.13, 0.11], [0.16, 0.23, 0.43]];
    const paved = [0.74, 0.72, 0.67];
    const asphalt = [0.42, 0.41, 0.39];
    const dirt = [0.78, 0.7, 0.55];
    const grass = [0.42, 0.6, 0.3];
    const grass2 = [0.52, 0.68, 0.36];
    const yellow = [0.95, 0.8, 0.3];
    const yellow2 = [0.86, 0.7, 0.22];
    const red = [0.72, 0.17, 0.15];
    const roofLight = [0.8, 0.8, 0.78];
    const jitter = (x, y) => Math.sin(x * 12.9898 + y * 78.233) * 1.6;
    const pyramid = (f, u0, v0, u1, v1, h, apex, color) => {
      const top = f.P((u0 + u1) / 2, (v0 + v1) / 2, apex);
      const c = [f.P(u0, v0, h), f.P(u1, v0, h), f.P(u1, v1, h), f.P(u0, v1, h)];
      const out = [f.dir("v", -1), f.dir("u", 1), f.dir("v", 1), f.dir("u", -1)];
      for (let k = 0; k < 4; k += 1) {
        const n = out[k];
        quad(S, c[k], c[(k + 1) % 4], top, top, color, [n[0], 0.6, n[2]]);
      }
    };

    // Colegio Padre Hurtado de Pudahuel: long pavilions of three yellow storeys with red columns on their faces, a
    // gym with a grey roof and a two-storey ring around a small yard, on a paved ground with a row of trees to the east.
    const school = [[-197, -2426], [-141, -2428], [-148, -2517], [-205, -2517]];
    drape(school, paved, 0.38);
    const bar = (x0, y0, x1, y1, h, faces) => {
      const f = frame((x0 + x1) / 2, (y0 + y1) / 2, -3);
      const w = (x1 - x0) / 2;
      const d = (y1 - y0) / 2;
      f.box(-w, -d, w, d, 0, h, yellow, roofLight);
      f.box(-w - 0.3, -d - 0.3, w + 0.3, d + 0.3, h - 0.6, h, red, null, 0);
      const floors = [[1.0, 2.4], [4.3, 5.7], [7.6, 9.0]].filter(([, top]) => top < h - 0.6);
      const side = (axis, k, sign, a0, a1) => {
        windows(f, axis, k, sign, a0, a1, floors, { pitch: 3.4, w: 1.8, sill: K.white });
        for (let a = a0; a <= a1 + 0.01; a += (a1 - a0) / Math.max(1, Math.round((a1 - a0) / 6.8))) {
          f.face(axis, k, sign, Math.max(a0, a - 0.35), Math.min(a1, a + 0.35), -1, h - 0.6, red, 0.12);
        }
      };
      if (faces.includes("N")) side("v", d, 1, -w, w);
      if (faces.includes("S")) side("v", -d, -1, -w, w);
      if (faces.includes("E")) side("u", w, 1, -d, d);
      if (faces.includes("W")) side("u", -w, -1, -d, d);
      noTrees.push(worldRing(f, -w - 1, -d - 1, w + 1, d + 1));
      return f;
    };
    bar(-188.5, -2438.6, -149, -2428.2, 10.2, "NS");
    bar(-191.7, -2455.7, -152.6, -2440.2, 10.2, "SE");
    bar(-200, -2497, -159, -2486.5, 10.2, "NE");
    bar(-202, -2514, -160, -2499, 10.2, "SE");
    bar(-158.4, -2492, -148.6, -2460, 7, "EW");
    bar(-165.5, -2465, -158.4, -2460, 7, "N");
    bar(-165.5, -2492, -158.4, -2478, 7, "S");
    const gym = frame(-175.3, -2471.6, -3);
    gym.box(-10, -14, 10, 14, 0, 8.5, yellow, [0.62, 0.63, 0.63]);
    gym.box(-10.3, -14.3, 10.3, 14.3, 7.9, 8.5, red, null, 0);
    for (let v = -12; v <= 10; v += 4.4) gym.face("u", 10, 1, v, v + 2.2, 4.6, 6.8, K.glass, 0.06);
    noTrees.push(worldRing(gym, -11, -15, 11, 15));
    for (let y = -2448; y >= -2510; y -= 6.2) trees.push([-145 + (y + 2448) * 0.08 + jitter(y, 4) * 0.4, y, 3]);

    // The grass plaza east of the school (bright lawn on a border, a lighter lawn sunk in its middle, a grove at the
    // south end) and the white one-storey building along its south-east side.
    const lawnRing = [[-127.9, -2439.4], [-95.1, -2448.5], [-95.5, -2491.5], [-118.5, -2491], [-120.6, -2526], [-149.4, -2520.2]];
    drape(lawnRing, grass, 0.42);
    drape([[-131, -2453.2], [-108.9, -2458.6], [-110.5, -2492.6], [-139.6, -2486.4]], grass2, 0.45);
    const fwh = frame(-114.2, -2509, -8);
    fwh.box(-5.8, -17.5, 5.8, 17.5, 0, 4.0, K.white, roofLight);
    windows(fwh, "u", -5.8, -1, -17.5, 17.5, [[1.0, 2.3]], { pitch: 3.6, w: 1.8, glass: K.glass });
    noTrees.push(worldRing(fwh, -6.5, -18.5, 6.5, 18.5));
    for (let x = -140; x <= -122; x += 5.5) {
      for (let y = -2496; y >= -2514; y -= 5.5) trees.push([x + jitter(x, y), y + jitter(y, x), 3]);
    }

    // Parroquia Santa María del Sur: a yellow nave under a red gable roof, the tall tower with a cross at its east end
    // facing La Estrella, all in a garden with a paved walk to the door.
    const fc = frame(-89.9, -2520.8, -11.7);
    drape(worldRing(fc, -19, -14, 25, 14), [0.47, 0.63, 0.33], 0.42);
    drape(worldRing(fc, 19.5, -1.6, 26, 1.6), K.paving, 0.46);
    gable(fc, -15, -8.5, 15, 8.5, 7.5, 4.2, yellow, [0.74, 0.28, 0.2], [0.6, 0.22, 0.17], "u", 0.5);
    for (const sign of [-1, 1]) {
      for (let u = -13; u <= 11; u += 4.8) {
        fc.face("v", 8.5 * sign, sign, u, u + 1.4, 2.0, 5.8, K.glass, 0.06);
        fc.face("v", 8.5 * sign, sign, u - 0.2, u + 1.6, 1.7, 2.0, K.white, 0.09);
      }
    }
    fc.face("u", -15, -1, -2, 2, 2.5, 6.5, K.glass2, 0.06); // apse window
    fc.box(15, -2.4, 19.6, 2.4, 0, 19, yellow, yellow2);
    fc.box(14.8, -2.6, 19.8, 2.6, 18.4, 19, K.white, null, 0);
    for (const [axis, k, sign] of [["u", 19.6, 1], ["v", 2.4, 1], ["v", -2.4, -1]]) {
      fc.face(axis, k, sign, -1, 1, 14.5, 17.2, K.glass, 0.06); // belfry openings
      fc.face(axis, k, sign, -0.9, 0.9, 6.5, 9.5, K.glass2, 0.06);
    }
    fc.face("u", 19.6, 1, -1.3, 1.3, 0, 3.6, K.woodDark, 0.06); // door under the tower
    fc.face("u", 19.6, 1, -1.1, 1.1, 0, 3.4, K.wood, 0.09);
    pyramid(fc, 15, -2.4, 19.6, 2.4, 19, 23, [0.74, 0.28, 0.2]);
    const cross = [0.95, 0.95, 0.93];
    fc.box(17.05, -0.25, 17.55, 0.25, 22.6, 26.6, cross, cross, 0);
    fc.box(17.05, -1.3, 17.55, 1.3, 24.9, 25.4, cross, cross, 0);
    fence([fc.xy(-19, -14), fc.xy(25, -14), fc.xy(25, 14)], 1.6, K.iron, { gap: 3, gates: [fc.xy(25, 0)], gateHalf: 2.2 });
    noTrees.push(worldRing(fc, -16, -9.5, 21, 9.5));
    for (const [u, v] of [[-17, 11], [-17, -11], [22, 10], [22, -10], [9, -12], [-6, -12], [0, 12]]) {
      const [x, y] = fc.xy(u, v);
      trees.push([x, y, 3]);
    }

    // Laguna Sur: a one-storey strip of shops under a canopy, facing its parking on Av. La Laguna Sur, all fenced.
    const fm = frame(-9.4, -2536.3, -11.2);
    drape(worldRing(fm, -26, -18, 26, 8.6), asphalt, 0.4);
    fm.box(-24.5, -5.5, 24.5, 8.4, 0, 4.2, [0.9, 0.87, 0.8], roofLight);
    fm.box(-24.8, -8, 24.8, -5.5, 3.0, 3.25, K.white, K.whiteShade, 0); // canopy
    for (let k = 0; k < 4; k += 1) fm.box(-23.5 + k * 15.6 - 0.15, -7.8, -23.5 + k * 15.6 + 0.15, -7.5, 0, 3.0, K.grayDark, K.grayDark, 0.4);
    const shops = [[0.74, 0.16, 0.14], [0.2, 0.55, 0.3], [0.5, 0.3, 0.6], [0.16, 0.4, 0.7], [0.88, 0.55, 0.15], [0.74, 0.16, 0.14], [0.3, 0.6, 0.6]];
    const sw = 49 / shops.length;
    shops.forEach((color, k) => {
      const u0 = -24.5 + k * sw;
      fm.face("v", -5.5, -1, u0 + 0.4, u0 + sw - 0.4, 0.2, 2.7, K.glass2, 0.06);
      fm.face("v", -5.5, -1, u0 + sw / 2 - 0.6, u0 + sw / 2 + 0.6, 0, 2.5, K.glass, 0.09);
      fm.face("v", -8, -1, u0 + 0.3, u0 + sw - 0.3, 3.25, 4.1, color, 0.06); // sign on the canopy
    });
    for (let k = 0; k < 8; k += 1) {
      const [x, y] = fm.xy(-21 + k * 5.6, -11.5);
      if (k !== 4) car(x, y, -11.2 + 90, CAR[(k * 5 + 1) % CAR.length]);
    }
    for (let k = 0; k < 9; k += 1) drape(worldRing(fm, -22.6 + k * 5.6, -14.2, -22.3 + k * 5.6, -8.8), K.white, 0.44);
    fence([fm.xy(-26, 8.6), fm.xy(-26, -18), fm.xy(26, -18), fm.xy(26, 8.6)], 2.0, [0.2, 0.3, 0.24], { gap: 2.8, gates: [fm.xy(-12, -18), fm.xy(12, -18)], gateHalf: 3 });
    noTrees.push(worldRing(fm, -26.5, -18.5, 26.5, 9));
    // The plaza between the mall and the fire station (the author: a plaza with grass and a playground): lawns around
    // a cross of paths, the playground on rubber floor, benches and trees. Guessed: the layout.
    drape(worldRing(fm, 26.5, -18, 57, 6), grass, 0.4);
    drape(worldRing(fm, 26.5, -7.6, 57, -4.4), dirt, 0.44);
    drape(worldRing(fm, 40.2, -18, 43.4, 6), dirt, 0.44);
    drape(worldRing(fm, 44.5, -3.4, 56, 5), [0.75, 0.42, 0.33], 0.45); // playground floor
    const ppc = [[0.93, 0.7, 0.14], [0.36, 0.62, 0.3], [0.8, 0.24, 0.2], [0.2, 0.45, 0.75]];
    fm.box(46, -1.5, 49.5, 2, 0, 2.4, ppc[3], ppc[2]); // tower with its roof
    fm.box(49.5, -0.1, 53, 0.9, 0.9, 1.2, ppc[0], ppc[0], 0); // slide
    fm.box(53.5, 1.5, 54, 2, 0, 2.2, ppc[1], ppc[1]); // swing frame
    fm.box(53.5, 4, 54, 4.5, 0, 2.2, ppc[1], ppc[1]);
    fm.box(53.5, 1.5, 54, 4.5, 2.0, 2.2, ppc[1], ppc[1], 0);
    fm.box(47, -3, 48, -2, 0, 0.8, ppc[2], ppc[2]); // spring rider
    for (const u of [30, 35, 47, 52]) fm.box(u, -9.2, u + 1.8, -8.6, 0.4, 0.75, K.wood, K.wood, 0.4); // benches
    noTrees.push(worldRing(fm, 44, -3.9, 56.5, 5.5));
    for (const [u, v] of [[30, 2], [36, 3], [31, -14], [37, -12], [47, -13], [53, -15], [55, -10], [29, -9.5]]) {
      const [x, y] = fm.xy(u, v);
      trees.push([x, y, 3]);
    }

    // Octava Compañía de Bomberos: a red two-storey hall with two black gates on Laguna Sur, a lower red block behind.
    const fb = frame(54.25, -2551.95, -13.85);
    fb.box(-7.3, -12.6, 7.3, 2.5, 0, 8, red, [0.6, 0.62, 0.63]);
    fb.box(-7.3, 2.5, 7.3, 12.6, 0, 4.6, red, [0.68, 0.69, 0.69]);
    fb.box(-7.5, -12.8, 7.5, 2.7, 7.4, 8, K.white, null, 0);
    for (const [u0, u1] of [[-6.4, -0.8], [0.8, 6.4]]) {
      fb.face("v", -12.6, -1, u0 - 0.25, u1 + 0.25, 0, 5.05, K.white, 0.06);
      fb.face("v", -12.6, -1, u0, u1, 0, 4.8, [0.1, 0.1, 0.11], 0.09); // black gates
      for (let h = 0.9; h < 4.6; h += 0.9) fb.face("v", -12.6, -1, u0, u1, h, h + 0.12, [0.22, 0.22, 0.23], 0.12);
    }
    windows(fb, "v", -12.6, -1, -7.3, 7.3, [[5.6, 6.9]], { pitch: 3.0, w: 1.6 });
    windows(fb, "u", -7.3, -1, -12.6, 2.5, [[5.6, 6.9]], { pitch: 3.0, w: 1.6 });
    drape(worldRing(fb, -7.3, -17, 7.3, -12.6), K.concrete, 0.46);
    noTrees.push(worldRing(fb, -8, -17.5, 8, 13.5));

    // The old Ekono: a black two-storey Smart Fit glazed towards Laguna Sur, the bakery at its east end.
    const fs = frame(-19.7, -2594.9, -10.9);
    const black = [0.13, 0.13, 0.14];
    fs.box(-17.7, -9.9, 17.7, 9.9, 0, 8, black, [0.3, 0.31, 0.32]);
    fs.face("v", 9.9, 1, -16.5, 10, 0.3, 3.2, K.glass2, 0.06);
    fs.face("v", 9.9, 1, -16.5, 10, 4.4, 6.8, K.glass, 0.06);
    for (let u = -16.5; u <= 10; u += 2.9) fs.face("v", 9.9, 1, u - 0.15, u + 0.15, 0.3, 6.8, black, 0.09);
    fs.face("v", 9.9, 1, -17.7, 17.7, 7.1, 7.7, [0.98, 0.8, 0.1], 0.09); // yellow band
    fs.face("v", 9.9, 1, -6, 2, 7.0, 7.95, [0.98, 0.8, 0.1], 0.12);
    fs.face("v", 9.9, 1, -2.2, 0.8, 0, 2.8, [0.98, 0.8, 0.1], 0.09); // entrance
    fs.face("v", 9.9, 1, 11, 17, 0.3, 2.8, K.glass2, 0.06); // bakery
    fs.face("v", 9.9, 1, 11, 17, 3.2, 4.2, [0.9, 0.82, 0.62], 0.06);
    fs.box(10.6, 9.9, 17.4, 11.6, 2.9, 3.15, [0.62, 0.36, 0.22], [0.62, 0.36, 0.22], 0); // awning
    drape(worldRing(fs, -17.7, 9.9, 17.7, 12.5), K.concrete, 0.46);
    noTrees.push(worldRing(fs, -18.5, -10.5, 18.5, 13));

    // The plaza across La Estrella: dirt paths between lawns, trees, a playground on rubber floor and exercise machines.
    const fp = frame(33.75, -2446, -12.6);
    drape(worldRing(fp, -52.5, -14.6, 52.5, 14.6), dirt, 0.42);
    const lawns = [[-50, -27], [-23, -9], [-5, 23], [27, 50]];
    for (const [u0, u1] of lawns) {
      drape(worldRing(fp, u0, -12.5, u1, -2), grass, 0.45);
      if (u0 !== -23) drape(worldRing(fp, u0, 2, u1, 12.5), grass, 0.45);
    }
    drape(worldRing(fp, -22, 2.5, -10, 12.5), [0.75, 0.42, 0.33], 0.45); // playground floor
    const pc = [[0.93, 0.7, 0.14], [0.36, 0.62, 0.3], [0.8, 0.24, 0.2], [0.2, 0.45, 0.75]];
    fp.box(-20, 5, -16.5, 8.5, 0, 2.4, pc[3], pc[2]);
    fp.box(-16.5, 6.2, -13, 7.3, 0.9, 1.2, pc[0], pc[0], 0);
    fp.box(-13, 4, -12, 10, 0, 2.2, pc[1], pc[1]);
    for (let k = 0; k < 4; k += 1) {
      const u = 30 + k * 4.5;
      fp.box(u, -0.5, u + 0.3, 0.5, 0, 1.6, [0.2, 0.42, 0.62], [0.2, 0.42, 0.62], 0.4);
      fp.box(u - 0.6, -0.15, u + 0.9, 0.15, 1.3, 1.5, [0.95, 0.75, 0.15], [0.95, 0.75, 0.15], 0);
    }
    edits.push({ clearTrees: worldRing(fp, -53, -15, 53, 15) });
    noTrees.push(worldRing(fp, -22.5, 2, -9.5, 13), worldRing(fp, 29, -1.2, 44, 1.2));
    for (const [u, v] of [[-44, 9], [-36, -6], [-31, 6], [-44, -9], [-25, -8], [-18, -11], [-6, 11], [-3, -6], [4, 8], [9, -10],
      [14, 4], [19, -4], [24, 11], [32, -11], [38, 7], [44, -5], [48, 10], [-12, -4]]) {
      const [x, y] = fp.xy(u, v);
      trees.push([x, y, 3]);
    }

    // The two synthetic-grass pitches to the east, behind a tall fence, with floodlights.
    const pitch = (cx, cy, hu, hv) => {
      const f = frame(cx, cy, -12.5);
      drape(worldRing(f, -hu, -hv, hu, hv), [0.3, 0.56, 0.3], 0.44);
      const L = 0.5;
      const t = 0.3;
      for (const [u0, v0, u1, v1] of [[-hu + 1, -hv + 1, hu - 1, -hv + 1 + t], [-hu + 1, hv - 1 - t, hu - 1, hv - 1],
        [-hu + 1, -hv + 1, -hu + 1 + t, hv - 1], [hu - 1 - t, -hv + 1, hu - 1, hv - 1], [-t / 2, -hv + 1, t / 2, hv - 1]]) {
        drape(worldRing(f, u0, v0, u1, v1), K.white, L);
      }
      for (const s of [-1, 1]) {
        const u = s * (hu - 1.2);
        f.box(u - 0.08, -1.6, u + 0.08, -1.45, 0, 2, K.white, K.white, 0.3);
        f.box(u - 0.08, 1.45, u + 0.08, 1.6, 0, 2, K.white, K.white, 0.3);
        f.box(u - 0.08, -1.6, u + 0.08, 1.6, 1.85, 2, K.white, K.white, 0);
      }
      noTrees.push(worldRing(f, -hu - 1, -hv - 1, hu + 1, hv + 1));
      return f;
    };
    const f1 = pitch(183.6, -2433.5, 14.15, 7.35);
    pitch(183.7, -2453.8, 11.95, 7.9);
    const fenceRing = [f1.xy(-15.2, 8.3), f1.xy(17, 8.3), f1.xy(17, -28.4), f1.xy(-15.2, -28.4)];
    fence([...fenceRing, fenceRing[0]], 4, [0.2, 0.3, 0.24], { gap: 3.5, gates: [f1.xy(-15.2, -9.5)], gateHalf: 1.6 });
    for (const [u, v] of [[-15.2, 8.3], [17, 8.3], [17, -28.4], [-15.2, -28.4]]) {
      const [x, y] = f1.xy(u, v);
      const q = frame(x, y, -12.5);
      q.box(-0.2, -0.2, 0.2, 0.2, 0, 10, K.gray, K.gray, 0.6);
      q.box(-0.8, -0.4, 0.8, 0.4, 10, 10.6, K.grayDark, K.white, 0);
    }

    edits.push({ ring: school, remove: true });
    edits.push({ ring: lawnRing, remove: true });
    edits.push({ ring: worldRing(fc, -20, -15, 25, 15), remove: true });
    edits.push({ ring: [[-39, -2517], [-45, -2547], [-41, -2553], [60, -2574], [68, -2541]], remove: true });
    edits.push({ ring: worldRing(fs, -19, -11, 19, 12), remove: true });
  }

  bomberos();
  capilla();
  plazaFence();
  escuela();
  gantz();
  santaBeatriz();
  madreAna();
  sar();
  lagunaSur();
  estrellaLagunaSur();
  return { edits, noTrees, trees };
}
