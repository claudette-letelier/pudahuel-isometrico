import { buildHitos } from "./hitos.js?v=60";
import { buildPareadas } from "./pareadas.js?v=2";
const EL = Math.PI / 6;
function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}
const BASEH = 3200;
const DIST = 8000;
const HOME_ZOOM = matchMedia("(max-width: 760px)").matches ? 5 : 6;

// Palettes from Talca (src/js/35-palettes.js): flat roofs of the big OSM buildings in warm greys, walls in pale
// washed tones. The scene is a warm, slightly faded summer: no saturated orange slabs.
const ROOF = [
  hexRgb("#9D9A93"),
  hexRgb("#B3AFA6"),
  hexRgb("#8C8A86"),
  hexRgb("#C4BFB3"),
];
const WALL = ["#EFE7D6", "#E8D4B8", "#DFC6A8", "#F1EBE0", "#D9CFC0", "#E7C9B0", "#CFD6C8", "#E3D7A8"].map(hexRgb);
const WIDTHS = [18, 15, 13, 11, 8.5, 7, 5.5, 5];

// Plaza de Armas (OSM way 205164386). The walks and the amphitheater sit inside this ring.
const PLAZA = [
  [-30.5, 46.4],
  [-38.4, 40.9],
  [-60.4, -40.9],
  [-1.5, -49.7],
  [-6.2, -72.4],
  [-11.9, -97.4],
  [-14.4, -128.6],
  [97.1, -126],
  [102.5, -92.2],
  [97.2, -81.9],
  [72.2, -82.9],
  [66.2, -78.5],
  [57.3, -78.9],
  [44.5, 49.7],
];
const PLAZA_WALK = [12, -18];
const PLAZA_BOWL = [36, -102];

// Persa Teniente Cruz (OSM way 301583937, landuse=retail). A long yard of stalls along the avenue.
const PERSA = [
  [982.5, 52.7],
  [982.1, 63.8],
  [935.4, 63.9],
  [935.2, -228.7],
  [947.4, -228.7],
  [947.4, -358.4],
  [962.5, -359.1],
  [962.6, -486.9],
  [966.6, -487.3],
  [987.5, -487.3],
  [987.5, -522.5],
  [1007.5, -522.6],
  [1005.7, -468.4],
  [1009.9, -468.5],
  [1008.5, -450.2],
  [1003.1, -451.4],
  [999.2, -377.7],
  [1003.8, -377.3],
  [1002.9, -356.7],
  [994.8, -357.1],
  [989.3, -244.2],
  [995.6, -244.3],
  [994.6, -220.5],
  [989.4, -220.7],
  [984.4, -106],
  [989.6, -105.7],
  [987.3, -78.7],
  [981.4, -78.9],
  [976.6, 52.5],
];
const STALL = [
  [0.24, 0.43, 0.61],
  [0.91, 0.89, 0.85],
  [0.85, 0.47, 0.18],
  [0.31, 0.54, 0.3],
  [0.76, 0.23, 0.2],
];
const PERSA_PAVE = [0.47, 0.46, 0.44];
const PERSA_CURB = [0.78, 0.76, 0.7];
const WALL_HOUSE = [0.91, 0.87, 0.8];
const LAWN = [
  [0.62, 0.73, 0.42],
  [0.57, 0.69, 0.39],
];

function inCasco(x, y) {
  return x > -180 && x < 1400 && y > -1680 && y < 240;
}

// Barrios, as in Talca (METODOLOGIA §8): Voronoi cells from jittered seeds every BAR_G m. A whole block goes to
// the barrio of its centroid, so the style changes at a street and never in the middle of a block. Each barrio draws
// a recipe by its distance to the plaza: antiguo (tile roofs, lawns) near it, poblacion (zinc, bare yards) and villa
// (one roof colour for the whole barrio) further out.
const BAR_G = 280;

function hash2(a, b, s) {
  const v = Math.sin(a * 127.1 + b * 311.7 + s * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

function barrioStyle(i, j) {
  const sx = (i + 0.15 + hash2(i, j, 1) * 0.7) * BAR_G;
  const sy = (j + 0.15 + hash2(i, j, 2) * 0.7) * BAR_G;
  const d = Math.hypot(sx, sy);
  const r = hash2(i, j, 3);
  const kind = d < 1600 ? (r < 0.8 ? "antiguo" : "pob") : d < 3200 ? (r < 0.2 ? "antiguo" : r < 0.65 ? "pob" : "villa") : r < 0.15 ? "antiguo" : r < 0.55 ? "pob" : "villa";
  const villaFam = roofFamily(ROOF_MIX.villa, hash2(i, j, 4));
  const villaWall = WALL[Math.floor(hash2(i, j, 5) * WALL.length)];
  return { sx, sy, kind, villaFam, villaWall, lawn: kind !== "pob" };
}

function makeBarrios(blocks) {
  const cache = new Map();
  const seedAt = (x, y) => {
    const ci = Math.floor(x / BAR_G);
    const cj = Math.floor(y / BAR_G);
    let best = null;
    let bestD = Infinity;
    for (let i = ci - 1; i <= ci + 1; i += 1) {
      for (let j = cj - 1; j <= cj + 1; j += 1) {
        const key = `${i},${j}`;
        let style = cache.get(key);
        if (!style) {
          style = barrioStyle(i, j);
          cache.set(key, style);
        }
        const d = (style.sx - x) ** 2 + (style.sy - y) ** 2;
        if (d < bestD) {
          bestD = d;
          best = style;
        }
      }
    }
    return best;
  };
  const CELL = 200;
  const grid = new Map();
  const items = blocks.map((block) => {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of block.p) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const [cx, cy] = centroid(block.p);
    const item = { ring: block.p, minX, minY, maxX, maxY, style: seedAt(cx, cy) };
    for (let gx = Math.floor(minX / CELL); gx <= Math.floor(maxX / CELL); gx += 1) {
      for (let gy = Math.floor(minY / CELL); gy <= Math.floor(maxY / CELL); gy += 1) {
        const key = `${gx},${gy}`;
        const list = grid.get(key);
        if (list) list.push(item);
        else grid.set(key, [item]);
      }
    }
    return item;
  });
  const styleAt = (x, y) => {
    const list = grid.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`);
    if (list) {
      for (const item of list) {
        if (x < item.minX || x > item.maxX || y < item.minY || y > item.maxY) continue;
        if (pointInRing(x, y, item.ring)) return item.style;
      }
    }
    return seedAt(x, y);
  };
  return { styleAt, blockStyles: items.map((item) => item.style) };
}

// Roof families in two tones, and the mix each barrio draws from (Talca 50-city.js, CP.roof and MIX, read from the
// satellite image): the old barrios are dark weathered tile, rust and old zinc; the poblaciones a field of zinc with a
// few painted sheets; a villa takes one family for all its houses and alternates its two tones house by house.
const ROOF_FAM = {
  zinc: ["#CFD2CF", "#C0C4C4"],
  zincOld: ["#A7AFB1", "#98A2A6"],
  rust: ["#8F5C42", "#7D503B"],
  red: ["#A9493A", "#954134"],
  green: ["#62806A", "#557461"],
  blue: ["#5B7592", "#4D6782"],
  tile: ["#B5563B", "#A54C36"],
  tileOld: ["#8F5644", "#7D4B3C"],
};
for (const key in ROOF_FAM) ROOF_FAM[key] = ROOF_FAM[key].map(hexRgb);
const ROOF_MIX = {
  core: [["tileOld", 45], ["tile", 15], ["rust", 20], ["zincOld", 20]],
  old: [["tileOld", 30], ["rust", 25], ["zincOld", 25], ["zinc", 15], ["tile", 5]],
  pob: [["zinc", 35], ["zincOld", 30], ["rust", 15], ["red", 10], ["green", 5], ["blue", 5]],
  villa: [["zinc", 30], ["zincOld", 15], ["red", 30], ["tile", 15], ["green", 10]],
};
function roofFamily(mix, r) {
  let total = 0;
  for (const [, w] of mix) total += w;
  let x = r * total;
  for (const [fam, w] of mix) {
    x -= w;
    if (x < 0) return fam;
  }
  return mix[0][0];
}

function houseRoof(style, x, y, tall) {
  if (tall) return null;
  const tone = hash2(x, y, 6) < 0.5 ? 0 : 1;
  if (style.kind === "villa") return ROOF_FAM[style.villaFam][tone];
  const mix = style.kind === "antiguo" ? (Math.hypot(x, y) < 700 ? ROOF_MIX.core : ROOF_MIX.old) : ROOF_MIX.pob;
  return ROOF_FAM[roofFamily(mix, hash2(x, y, 7))][tone];
}

function houseWall(style, x, y) {
  return style.kind === "villa" ? style.villaWall : style.kind === "antiguo" ? WALL_HOUSE : WALL[Math.floor(hash2(x, y, 10) * WALL.length)];
}

// Layer colours in Talca's register (src/style.css, --c-*): deep inks that read on the pale map, with a light ring.
export const PIN_COLORS = {
  tribunales: "#7A1F3D",
  notarial: "#8A6D12",
  seguridad: "#2E5E8C",
  gobierno: "#5E4B8B",
  cultura: "#B4532A",
  colegios: "#4F7A3A",
  historia: "#1F2A44",
  hitos: "#2F6F62",
};
// Pin priority (lower first, Talca's p): which pins and labels win a collision and from what zoom they show a name.
const PIN_RANK = { gobierno: 0, tribunales: 0, hitos: 1, notarial: 1, seguridad: 2, cultura: 2, historia: 2, colegios: 3 };
const LABEL_ZOOM = [2.2, 3.6, 5.5, 9];

function relief(delta) {
  const sign = Math.sign(delta);
  return sign * 3 * 50 * Math.log1p(Math.abs(delta) / 50);
}

class Bucket {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.col = [];
  }

  tri(a, b, c, color) {
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const az = b[2] - a[2];
    const bx = c[0] - a[0];
    const by = c[1] - a[1];
    const bz = c[2] - a[2];
    let nx = ay * bz - az * by;
    let ny = az * bx - ax * bz;
    let nz = ax * by - ay * bx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    for (const p of [a, b, c]) {
      this.pos.push(p[0], p[1], p[2]);
      this.nrm.push(nx, ny, nz);
      this.col.push(color[0], color[1], color[2]);
    }
  }

  up(a, b, c, color) {
    const ny = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
    if (ny >= 0) this.tri(a, b, c, color);
    else this.tri(a, c, b, color);
  }

  mesh(material) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    geometry.computeBoundingSphere();
    return new THREE.Mesh(geometry, material);
  }
}

function windowMaterial(uniforms) {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uNight = uniforms.uNight;
    shader.uniforms.uWin = uniforms.uWin;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;")
      .replace(
        "#include <project_vertex>",
        "#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.0)).xyz;\nvWN=normalize(mat3(modelMatrix)*objectNormal);",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nvarying vec3 vWP;\nvarying vec3 vWN;\nuniform float uNight;\nuniform float uWin;",
      )
      .replace(
        "#include <tonemapping_fragment>",
        `if (abs(vWN.y) < 0.25 && vWP.y > 1.4) {
          vec2 t = normalize(vec2(-vWN.z, vWN.x));
          float u = fract(dot(vWP.xz, t) / 3.2);
          float v = fract(vWP.y / 3.1);
          float win = step(0.22, u) * step(u, 0.78) * step(0.24, v) * step(v, 0.74);
          float lamp = fract(sin(dot(floor(vWP.xz * 0.2) + floor(vWP.y), vec2(12.9898, 78.233))) * 43758.5453);
          gl_FragColor.rgb = mix(gl_FragColor.rgb, gl_FragColor.rgb * 0.72, win * uWin * (1.0 - uNight));
          gl_FragColor.rgb += win * step(0.62, lamp) * uNight * vec3(1.0, 0.76, 0.38) * 0.9;
        }
        #include <tonemapping_fragment>`,
      );
  };
  return material;
}

export class IsoMap {
  constructor(canvas) {
    this.canvas = canvas;
    this.city = null;
    this.places = [];
    this.visible = new Set();
    this.selected = null;
    this.night = false;
    this.labels = true;
    this.cam = { x: 0, y: 0, zoom: HOME_ZOOM, rot: 0 };
    this.dragging = false;
    this.dirty = true;
    this.onSelect = () => {};
    this.W = 1;
    this.H = 1;
    this._paintedNight = null;
    this._shadowStale = true;
    this.ready = false;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setClearColor(0x1c2430, 1);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -30000, 30000);
    this.hemi = new THREE.HemisphereLight(0xf4f1e6, 0x8e8a70, 0.5);
    this.sun = new THREE.DirectionalLight(0xfff3dd, 0.82);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.sund = new THREE.Vector3(0.36, 0.707, -0.61).normalize();
    this.slx = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sund).normalize();
    this.sly = new THREE.Vector3().crossVectors(this.sund, this.slx);
    this.uni = { uNight: { value: 0 }, uWin: { value: 0 } };
    this.raycaster = new THREE.Raycaster();
    this._pv = new THREE.Vector3();
    this._plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._hit = new THREE.Vector3();

    this.overlay = document.createElement("canvas");
    this.overlay.id = "pins";
    canvas.parentElement.appendChild(this.overlay);
    this.octx = this.overlay.getContext("2d");
    this._bind();
  }

  setCity(city) {
    this.city = city;
    this._streetLabelCache = null;
    this._decodeElevation(city.elevation);
    this._build(city);
    this.ready = true;
    this.focus(0, 0, HOME_ZOOM);
  }

  // Dashed outline of a sector box [x0, y0, x1, y1] in grid metres, drawn over everything (null removes it). Only the
  // dashes inside the commune are kept, so the box stops at the edge of the diorama. Line width and dashes follow the
  // zoom (about 3.5 screen pixels) and are rebuilt when it changes enough, so the line reads at any scale.
  setOutline(box) {
    this._outlineBox = box || null;
    this._outlineKey = null;
    this._buildOutline();
  }

  _outlineWidth() {
    const mPerPx = BASEH / this.cam.zoom / (this.H || 900);
    return Math.min(18, Math.max(3, 3.5 * mPerPx));
  }

  _buildOutline() {
    if (this.outline) {
      this.scene.remove(this.outline);
      this.outline.geometry.dispose();
      this.outline.material.dispose();
      this.outline = null;
    }
    this.dirty = true;
    if (!this._outlineBox || !this.elev) return;
    const width = this._outlineWidth();
    this._outlineKey = Math.round(width * 2);
    const [x0, y0, x1, y1] = this._outlineBox;
    const bucket = new Bucket();
    // Cyan over a dark casing: the terracotta roofs swallowed an orange line.
    const dash = width * 6;
    const gap = width * 3.5;
    const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
    for (let e = 0; e < 4; e += 1) {
      const [ax, ay] = corners[e];
      const [bx, by] = corners[(e + 1) % 4];
      const len = Math.hypot(bx - ax, by - ay);
      const dx = (bx - ax) / len;
      const dy = (by - ay) / len;
      for (let s = 0; s < len; s += dash + gap) {
        const e0 = Math.min(s + dash, len);
        const p0 = [ax + dx * s, ay + dy * s];
        const p1 = [ax + dx * e0, ay + dy * e0];
        if (!this._inRing((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2)) continue;
        const v = (x, y) => [x, this._height(x, y) + 1.2, -y];
        for (const [w, color] of [[width * 1.8, [0.06, 0.09, 0.15]], [width, [0.1, 0.86, 0.96]]]) {
          const nx = -dy * w * 0.5;
          const ny = dx * w * 0.5;
          const q = [v(p0[0] + nx, p0[1] + ny), v(p1[0] + nx, p1[1] + ny), v(p1[0] - nx, p1[1] - ny), v(p0[0] - nx, p0[1] - ny)];
          bucket.up(q[0], q[1], q[2], color);
          bucket.up(q[0], q[2], q[3], color);
        }
      }
    }
    this.outline = bucket.mesh(new THREE.MeshBasicMaterial({ vertexColors: true, depthTest: false, transparent: true, opacity: 0.95 }));
    this.outline.renderOrder = 10;
    this.scene.add(this.outline);
  }

  setPlaces(places, visible) {
    if (this.city?.origin) {
      const [lon0, lat0] = this.city.origin;
      const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
      const ky = 110950;
      for (const place of places) {
        place.x = (place.lon - lon0) * kx;
        place.y = (place.lat - lat0) * ky;
      }
    }
    this.places = places;
    this.visible = visible;
    this.dirty = true;
  }

  setVisible(visible) {
    this.visible = visible;
    this.dirty = true;
  }

  select(id) {
    this.selected = id;
    this.dirty = true;
  }

  focus(x, y, zoom = HOME_ZOOM) {
    const az = this._az();
    const lifted = this._height(x, y) / Math.tan(EL);
    this.cam.x = x - Math.sin(az) * lifted;
    this.cam.y = y + Math.cos(az) * lifted;
    this.cam.zoom = Math.max(0.12, Math.min(26, zoom));
    const panel = document.querySelector("#panel");
    const ox = panel && this.W > 760 ? panel.getBoundingClientRect().width / 2 : 0;
    const k = BASEH / this.cam.zoom / this.H;
    this.cam.x -= ox * k * Math.cos(az);
    this.cam.y -= ox * k * Math.sin(az);
    this._placeCam(true);
  }

  fit() {
    const ring = this.city?.boundary || [];
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const span = Math.max(maxX - minX, maxY - minY, 1);
    const zoom = BASEH / (span * 1.15 * Math.sin(EL));
    this.focus((minX + maxX) / 2, (minY + maxY) / 2, zoom);
  }

  zoomBy(factor, sx, sy) {
    const before = sx == null ? null : this._planeAt(sx, sy);
    this.cam.zoom = Math.max(0.12, Math.min(26, this.cam.zoom * factor));
    this._placeCam(false);
    if (!before) {
      this._shadowStale = true;
      return;
    }
    const after = this._planeAt(sx, sy);
    if (after) {
      this.cam.x += before[0] - after[0];
      this.cam.y += before[1] - after[1];
      this._placeCam(false);
    }
    this._shadowStale = true;
  }

  rotate(step) {
    this.cam.rot = (this.cam.rot + step + 4) & 3;
    this._placeCam(true);
  }

  resetNorth() {
    this.cam.rot = 0;
    this._placeCam(true);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.W = Math.max(1, rect.width);
    this.H = Math.max(1, rect.height);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.W, this.H, false);
    this.overlay.width = Math.max(1, Math.floor(this.W * dpr));
    this.overlay.height = Math.max(1, Math.floor(this.H * dpr));
    this.overlay.style.width = `${this.W}px`;
    this.overlay.style.height = `${this.H}px`;
    this.octx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this._placeCam(true);
  }

  draw() {
    if (!this.ready) return;
    if (this._paintedNight !== this.night) this._applyNight();
    if (this._shadowStale && !this.dragging) {
      this._fitShadow();
      this._shadowStale = false;
    }
    const cast = this.cam.zoom >= 0.9;
    if (this.buildings) this.buildings.castShadow = cast;
    if (this.hitos) this.hitos.castShadow = cast;
    this._renderPixel();
    this._drawOverlay();
    this.dirty = false;
  }

  _setupPixel() {
    if (this._pixelTarget) return;
    const target = new THREE.WebGLRenderTarget(2, 2);
    target.depthBuffer = true;
    target.depthTexture = new THREE.DepthTexture();
    target.depthTexture.type = THREE.UnsignedShortType;
    target.texture.minFilter = THREE.NearestFilter;
    target.texture.magFilter = THREE.NearestFilter;
    target.texture.generateMipmaps = false;
    const material = new THREE.ShaderMaterial({
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        step: { value: new THREE.Vector2(1, 1) },
        silhouette: { value: 0.0016 },
        useOutline: { value: 1 },
      },
      vertexShader: "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `
        uniform sampler2D tColor;
        uniform sampler2D tDepth;
        uniform vec2 step;
        uniform float silhouette;
        uniform float useOutline;
        varying vec2 vUv;
        float depthAt(vec2 uv) { return texture2D(tDepth, uv).r; }
        void main() {
          vec4 color = texture2D(tColor, vUv);
          if (useOutline > 0.5 && color.a > 0.01) {
            float here = depthAt(vUv);
            float farther = max(
              max(depthAt(vUv + vec2(step.x, 0.0)), depthAt(vUv - vec2(step.x, 0.0))),
              max(depthAt(vUv + vec2(0.0, step.y)), depthAt(vUv - vec2(0.0, step.y)))
            ) - here;
            float crease = abs(depthAt(vUv + vec2(step.x, 0.0)) + depthAt(vUv - vec2(step.x, 0.0)) - 2.0 * here);
            if (farther > silhouette) color.rgb *= 0.58;
            else if (crease > silhouette * 0.45) color.rgb *= 0.8;
          }
          gl_FragColor = color;
        }
      `,
    });
    this._pixelTarget = target;
    this._pixelMat = material;
    this._pixelScene = new THREE.Scene();
    this._pixelScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    this._pixelCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }

  _renderPixel() {
    this._setupPixel();
    const metres = this.metersPerPixel();
    const block = Math.max(1, Math.min(4, Math.round(0.55 / Math.max(metres, 0.08))));
    const outline = metres <= 2.2 ? 1 : 0;
    if (block === 1 && outline === 0) {
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }
    const width = Math.max(1, Math.floor(this.canvas.width / block));
    const height = Math.max(1, Math.floor(this.canvas.height / block));
    if (this._pixelTarget.width !== width || this._pixelTarget.height !== height) {
      this._pixelTarget.setSize(width, height);
    }
    this.renderer.setRenderTarget(this._pixelTarget);
    this.renderer.clear();
    this.renderer.render(this.scene, this.camera);
    this.renderer.setRenderTarget(null);
    this._pixelMat.uniforms.tColor.value = this._pixelTarget.texture;
    this._pixelMat.uniforms.tDepth.value = this._pixelTarget.depthTexture;
    this._pixelMat.uniforms.step.value.set(1 / width, 1 / height);
    this._pixelMat.uniforms.useOutline.value = outline;
    this.renderer.render(this._pixelScene, this._pixelCam);
  }

  metersPerPixel() {
    return BASEH / this.cam.zoom / this.H;
  }

  scaleLabel() {
    const a = this._planeAt(this.W / 2, this.H / 2);
    const b = this._planeAt(this.W / 2 + 110, this.H / 2);
    if (!a || !b) return "";
    const meters = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const steps = [20, 50, 100, 200, 500, 1000, 2000, 5000, 10000];
    let best = steps[0];
    for (const step of steps) {
      if (Math.abs(step - meters) < Math.abs(best - meters)) best = step;
    }
    return best >= 1000 ? `${best / 1000} km` : `${best} m`;
  }

  _az() {
    return Math.PI / 4 + this.cam.rot * (Math.PI / 2);
  }

  _decodeElevation(elev) {
    const [nx, ny] = elev.n;
    const z = new Float32Array(nx * ny);
    const real = new Float32Array(nx * ny);
    let acc = 0;
    for (let i = 0; i < elev.h.length; i += 1) {
      acc += elev.h[i];
      real[i] = acc / 10;
      z[i] = relief(acc / 10);
    }
    let zmin = Infinity;
    let zmax = -Infinity;
    for (let i = 0; i < z.length; i += 1) {
      if (z[i] < zmin) zmin = z[i];
      if (z[i] > zmax) zmax = z[i];
    }
    this.elev = { o: elev.o, s: elev.s, nx, ny, z, real, zmin, zmax };
  }

  _inRing(x, y) {
    const ring = this.city?.boundary;
    if (!ring?.length) return true;
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
      const yi = ring[i][1];
      const yj = ring[j][1];
      if ((yi > y) !== (yj > y)) {
        const xCross = ((ring[j][0] - ring[i][0]) * (y - yi)) / (yj - yi || 1e-9) + ring[i][0];
        if (x < xCross) inside = !inside;
      }
    }
    return inside;
  }

  _height(x, y) {
    const elev = this.elev;
    if (!elev) return 0;
    const fx = (x - elev.o[0]) / elev.s;
    const fy = (y - elev.o[1]) / elev.s;
    if (fx < 0 || fy < 0 || fx > elev.nx - 1 || fy > elev.ny - 1) return 0;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const x1 = Math.min(x0 + 1, elev.nx - 1);
    const y1 = Math.min(y0 + 1, elev.ny - 1);
    const tx = fx - x0;
    const ty = fy - y0;
    const g = (ix, iy) => elev.z[iy * elev.nx + ix];
    // Same triangles as _terrainMesh (diagonal from (i,j) to (i+1,j+1)). A bilinear sample differs from the mesh on
    // warped cells, and flat layers just above the ground were cut by the terrain in diagonal stripes.
    const z00 = g(x0, y0);
    const z11 = g(x1, y1);
    if (tx >= ty) return z00 + (g(x1, y0) - z00) * tx + (z11 - g(x1, y0)) * ty;
    return z00 + (z11 - g(x0, y1)) * tx + (g(x0, y1) - z00) * ty;
  }

  _build(city) {
    for (const mesh of [this.terrain, this.edge, this.ground, this.waterMesh, this.buildings, this.hitos, this.cars, this.trees]) {
      if (!mesh) continue;
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this._groundColors(city.cover);
    const ground = new Bucket();
    const water = new Bucket();
    const built = new Bucket();
    const hitosBucket = new Bucket();
    const yard = [0.74, 0.68, 0.56];
    const park = [0.5, 0.62, 0.36];
    // Asphalt like Talca's (#65615D): the old cream road was indistinguishable from the pale sidewalks.
    const road = [0.4, 0.39, 0.37];
    const highway = [0.34, 0.33, 0.32];
    const walkway = [0.88, 0.84, 0.75];
    const apron = [0.8, 0.77, 0.7];
    const rail = [0.42, 0.38, 0.35];
    const blue = [0.45, 0.62, 0.7];

    const coverColor = {
      farm: [[0.78, 0.76, 0.46], [0.62, 0.7, 0.36], [0.7, 0.64, 0.38]],
      meadow: [[0.7, 0.62, 0.42]],
      forest: [[0.4, 0.42, 0.26]],
      scrub: [[0.55, 0.44, 0.32]],
      orchard: [[0.36, 0.55, 0.28], [0.7, 0.6, 0.4], [0.6, 0.44, 0.4], [0.76, 0.68, 0.46]],
      yard: [[0.66, 0.64, 0.58], [0.58, 0.56, 0.52]],
      pit: [[0.82, 0.8, 0.72]],
    };
    const plots = [
      [0.32, 0.55, 0.26],
      [0.74, 0.64, 0.42],
      [0.56, 0.66, 0.32],
      [0.64, 0.44, 0.4],
      [0.8, 0.72, 0.5],
    ];
    for (let index = 0; index < (city.cover || []).length; index += 1) {
      const item = city.cover[index];
      if (item.k === "farm" || item.k === "orchard") this._plots(ground, item.p, plots, 0.08);
      // forest, scrub, meadow and pits are painted on the terrain's nodes (_groundColors); yards stay as patches
      else if (item.k === "yard") this._drapeFine(ground, item.p, coverColor.yard[index % coverColor.yard.length], 0.08);
    }
    // One ground layer per block: two layers 4 cm apart (dirt under lawn) z-fight in diagonal stripes at this distance.
    const barrios = makeBarrios(city.blocks || []);
    const blocks = city.blocks || [];
    for (let bi = 0; bi < blocks.length; bi += 1) {
      const block = blocks[bi];
      let color = block.k === "empty" ? park : yard;
      if (block.k === "data") {
        const style = barrios.blockStyles[bi];
        const [bx, by] = centroid(block.p);
        // Big blocks in the casco are parks and the school grounds (kept green); outside it they are rural land.
        const lawn = inCasco(bx, by) ? true : style.lawn && ringArea(block.p) <= 80000;
        if (lawn) color = LAWN[bi % LAWN.length];
      }
      this._drapeFine(ground, block.p, color, 0.2);
    }
    // Parks over 100 ha are nature reserves, not lawns (the Laguna Carén park, 999 ha of hills, scrub and a lagoon):
    // their ground is CONAF's cover on the terrain (_groundColors). Before, it was one flat green plane over the relief.
    for (const ring of city.parks || []) if (ringArea(ring) <= 1e6) this._drapeFine(ground, ring, park, 0.28, 6e6);
    this._plaza(ground);
    // The persa is an asphalt esplanade with pale curbs (Esri imagery): streets and sidewalks (0.5+) go over it.
    // In 8 m cells: _drape only lifts the ring's vertices, and a 570 m lot would cut through the relief and bury the stalls.
    for (let x = 930; x < 1012; x += 8) {
      for (let y = -526; y < 68; y += 8) {
        const piece = clipToRect(PERSA, x, y, x + 8, y + 8);
        if (piece.length >= 3) this._drape(ground, piece, PERSA_PAVE, 0.42);
      }
    }
    const curb = [];
    for (let i = 0; i < PERSA.length; i += 1) {
      const [ax, ay] = PERSA[i];
      const [bx, by] = PERSA[(i + 1) % PERSA.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 8));
      for (let k = 0; k < steps; k += 1) curb.push([ax + ((bx - ax) * k) / steps, ay + ((by - ay) * k) / steps]);
    }
    curb.push(curb[0]);
    this._ribbon(ground, curb, 1.2, PERSA_CURB, 0.46);
    for (const ring of city.airport || []) this._drapeFine(ground, ring, apron, 0.16, 2e7);
    for (const street of city.streets || []) {
      const width = WIDTHS[street.k] || 5;
      const pale = street.k <= 1 ? highway : road;
      this._ribbon(ground, street.p, width + 4.4, walkway, 0.5);
      this._ribbon(ground, street.p, width, pale, 0.66);
      if (street.k <= 1) this._ribbon(ground, street.p, 1.7, [0.42, 0.52, 0.3], 0.74);
    }
    for (const line of city.rails || []) this._ribbon(ground, line, 4.2, rail, 0.82);
    for (const line of city.runways || []) this._ribbon(ground, line, 14, [0.93, 0.91, 0.86], 0.4);
    for (const ring of city.water || []) this._drape(water, ring, blue, 0.22);
    for (const line of city.waterways || []) {
      this._ribbon(ground, line, 42, [0.3, 0.42, 0.24], 0.12);
      this._ribbon(ground, line, 16, [0.72, 0.66, 0.52], 0.2);
      this._ribbon(water, line, 5, blue, 0.3);
    }
    this.edge = this._edgeWall(city.boundary);

    // Hand-modelled landmarks (js/hitos.js) replace or trim the generic footprint under them.
    const hitos = buildHitos({
      S: hitosBucket,
      height: (x, y) => this._height(x, y),
      drape: (ring, color, lift) => this._drapeFine(ground, ring, color, lift),
      plaza: PLAZA,
    });
    this._hitoEdits = hitos.edits;
    // A landmark clears the generic buildings and generated houses whose centre falls in its rect or its ring (a whole
    // block, when the block's edges are not square to the grid).
    const removed = (x, y) =>
      hitos.edits.some((e) => e.remove && (e.ring ? pointInRing(x, y, e.ring) : x >= e.rect[0] && x <= e.rect[2] && y >= e.rect[1] && y <= e.rect[3]));
    this._hitoNoTrees = hitos.noTrees;
    this._hitoTrees = hitos.trees || [];
    this._hitoClear = hitos.edits.filter((e) => e.clearTrees).map((e) => e.clearTrees);
    // Pudahuel Sur: rows of twin houses on lots along the residential blocks (js/pareadas.js) replace the generic ones.
    const pareadas = buildPareadas({ S: hitosBucket, ground, height: (x, y) => this._height(x, y), city, removed });
    this._pareadas = pareadas;
    for (const building of city.buildings || []) {
      let ring = building.p;
      let [cx, cy] = centroid(ring);
      if (pointInRing(cx, cy, PERSA)) continue;
      if (removed(cx, cy) || pareadas.skip.has(building)) continue;
      const trim = hitos.edits.find((e) => e.keep && pointInRing(e.at[0], e.at[1], ring));
      if (trim) {
        ring = clipToRect(ring, ...trim.keep);
        if (ring.length < 3) continue;
        [cx, cy] = centroid(ring);
      }
      const base = this._height(cx, cy) - 1.2;
      const style = barrios.styleAt(cx, cy);
      const houseScale = !building.g && building.h <= 8;
      const paint = hitos.edits.find((e) => e.paint && cx >= e.paint[0] && cx <= e.paint[2] && cy >= e.paint[1] && cy <= e.paint[3]);
      const roof = paint ? paint.roof : building.g ? [0.86, 0.87, 0.85] : houseScale ? houseRoof(style, cx, cy, false) : ROOF[building.r % ROOF.length];
      const wall = paint ? paint.wall : building.g ? [0.86, 0.88, 0.84] : houseScale ? houseWall(style, cx, cy) : WALL[building.r % WALL.length];
      this._prism(built, ring, base, building.h + 1.2, roof, wall);
      const rect = houseScale ? rectOf(ring) : null;
      if (rect) this._hip(built, rect.cx, rect.cy, rect.angle, rect.w, rect.d, base + building.h + 1.2, 0.2, style.kind === "pob" ? 0.18 : 0.27, roof);
    }
    const patios = [[0.74, 0.67, 0.52], [0.68, 0.7, 0.48], [0.78, 0.72, 0.58]];
    for (const house of city.houses || []) {
      if (pointInRing(house.c[0], house.c[1], PERSA) || removed(house.c[0], house.c[1]) || pareadas.skip.has(house)) continue;
      const groundY = this._height(house.c[0], house.c[1]);
      const style = barrios.styleAt(house.c[0], house.c[1]);
      const patio = style.lawn ? LAWN[house.r % LAWN.length] : patios[house.r % patios.length];
      const roof = houseRoof(style, house.c[0], house.c[1], false);
      const wall = houseWall(style, house.c[0], house.c[1]);
      this._box(ground, house.c[0], house.c[1], house.a, house.w + 1.2, house.d + 8, groundY, 0.16, patio, patio);
      this._box(built, house.c[0], house.c[1], house.a, house.w, house.d, groundY - 0.8, house.h + 0.8, roof, wall);
      this._hip(built, house.c[0], house.c[1], house.a, house.w, house.d, groundY + house.h, 0.45, style.kind === "pob" ? 0.18 : 0.27, roof);
    }
    const carBucket = new Bucket();
    this._streetFurniture(ground, carBucket, city, barrios);
    this._yards(ground, city, barrios);
    this._usos(ground, city);
    this._casco(ground, built, city);

    const flat = new THREE.MeshLambertMaterial({ vertexColors: true });
    const wet = new THREE.MeshLambertMaterial({
      vertexColors: true,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    });
    this.terrain = this._terrainMesh(city.boundary, ground);
    this.terrain.receiveShadow = true;
    this.ground = ground.mesh(flat);
    this.ground.receiveShadow = true;
    this.waterMesh = water.mesh(wet);
    this.waterMesh.receiveShadow = true;
    this.buildings = built.mesh(windowMaterial(this.uni));
    this.buildings.castShadow = true;
    this.buildings.receiveShadow = true;
    this.hitos = hitosBucket.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.cars = carBucket.mesh(new THREE.MeshLambertMaterial({ vertexColors: true }));
    this.cars.castShadow = true;
    this.cars.receiveShadow = true;
    this.hitos.castShadow = true;
    this.hitos.receiveShadow = true;
    const trees = (city.trees || []).filter(([x, y]) => !pointInRing(x, y, PLAZA) && !pointInRing(x, y, PERSA) && !(this._noTrees || []).some((ring) => pointInRing(x, y, ring)));
    const blocked = this._hitoNoTrees || [];
    // clearTrees rings drop the generic trees (data and street rows) but keep the hand-placed ones of the hitos.
    const cleared = this._hitoClear || [];
    const onLot = this._pareadas ? this._pareadas.onLot : () => false;
    const generic = trees.concat(this._plazaTrees(), this._streetTrees || []).filter(([x, y]) => !onLot(x, y) && !cleared.some((ring) => pointInRing(x, y, ring)));
    this.trees = this._treeField(generic.concat(this._hitoTrees || []).filter(([x, y]) => !blocked.some((ring) => pointInRing(x, y, ring))));
    this.scene.add(this.terrain, this.edge, this.ground, this.waterMesh, this.buildings, this.hitos, this.cars);
    if (this.trees) this.scene.add(this.trees);
  }

  // Crosswalks and parked cars, as Talca does them (src/js/60-streets.js). Only in the built-up area: 100 m cells with
  // at least four buildings or generated houses.
  // Crosswalks: where a street of class 2-5 ends on another street that crosses it at more than ~37 degrees, zebra bars
  // across its carriageway, 0.6 m wide every 1.2 m, in line with the sidewalks of the crossing street.
  // Parked cars: along streets of class 3-6, on the carriageway against the curb, in slots of 6 m filled by a two-state
  // chain (rows of 2-4 with gaps), more in the old barrios; none within 14 m of a junction, on the plaza, the persa or
  // in front of a landmark; on carriageways under 7 m, one side only. Seeded by position, so the city stays the same.
  _streetFurniture(ground, cars, city, barrios) {
    const streets = city.streets || [];
    const urban = new Map();
    const mark = (x, y) => {
      const key = `${Math.floor(x / 100)},${Math.floor(y / 100)}`;
      urban.set(key, (urban.get(key) || 0) + 1);
    };
    for (const house of city.houses || []) mark(house.c[0], house.c[1]);
    for (const building of city.buildings || []) mark(building.p[0][0], building.p[0][1]);
    const isUrban = (x, y) => (urban.get(`${Math.floor(x / 100)},${Math.floor(y / 100)}`) || 0) >= 4;

    // Segments by 50 m cell, to find what a street end touches.
    const CELL = 50;
    const segs = new Map();
    streets.forEach((street, si) => {
      for (let i = 0; i < street.p.length - 1; i += 1) {
        const [ax, ay] = street.p[i];
        const [bx, by] = street.p[i + 1];
        for (let gx = Math.floor(Math.min(ax, bx) / CELL); gx <= Math.floor(Math.max(ax, bx) / CELL); gx += 1) {
          for (let gy = Math.floor(Math.min(ay, by) / CELL); gy <= Math.floor(Math.max(ay, by) / CELL); gy += 1) {
            const key = `${gx},${gy}`;
            if (!segs.has(key)) segs.set(key, []);
            segs.get(key).push(si, i);
          }
        }
      }
    });
    const junctions = [];
    const zebra = [0.9, 0.88, 0.82];
    for (let si = 0; si < streets.length; si += 1) {
      const street = streets[si];
      const p = street.p;
      if (p.length < 2) continue;
      for (const end of [0, 1]) {
        const [x, y] = end ? p[p.length - 1] : p[0];
        const [nx, ny] = end ? p[p.length - 2] : p[1];
        let tx = nx - x;
        let ty = ny - y;
        const tl = Math.hypot(tx, ty) || 1;
        tx /= tl;
        ty /= tl;
        // The widest other street through this point, and its direction there.
        let other = null;
        let ox = 0;
        let oy = 0;
        const list = segs.get(`${Math.floor(x / CELL)},${Math.floor(y / CELL)}`) || [];
        for (let k = 0; k < list.length; k += 2) {
          const oi = list[k];
          if (oi === si) continue;
          const [ax, ay] = streets[oi].p[list[k + 1]];
          const [bx, by] = streets[oi].p[list[k + 1] + 1];
          const dx = bx - ax;
          const dy = by - ay;
          const l2 = dx * dx + dy * dy || 1;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
          if (Math.hypot(ax + dx * t - x, ay + dy * t - y) > 1.5) continue;
          const l = Math.sqrt(l2);
          const sin = Math.abs((dx / l) * ty - (dy / l) * tx);
          if (sin < 0.6) continue;
          if (!other || (WIDTHS[streets[oi].k] || 5) > (WIDTHS[other.k] || 5)) {
            other = streets[oi];
            ox = dx / l;
            oy = dy / l;
          }
        }
        if (!other) continue;
        junctions.push([x, y]);
        if (street.k < 2 || street.k > 5 || other.k > 6 || !isUrban(x, y)) continue;
        if (pointInRing(x, y, PLAZA) || pointInRing(x, y, PERSA)) continue;
        const w = WIDTHS[street.k] || 5;
        const wo = WIDTHS[other.k] || 5;
        // Distance along the street to the zebra's centre: past the crossing street's carriageway and sidewalk.
        const sin = Math.abs(ox * ty - oy * tx) || 1;
        const along = (wo / 2 + 2.2) / sin + 1.6;
        if (along + 2 > tl && p.length === 2) continue;
        const zx = x + tx * along;
        const zy = y + ty * along;
        const half = w / 2 - 0.6;
        for (let c = -half + 0.3; c <= half - 0.3 + 1e-6; c += 1.2) {
          const bx = zx - ty * c;
          const by = zy + tx * c;
          this._roadQuad(ground, bx - tx * 1.4, by - ty * 1.4, bx + tx * 1.4, by + ty * 1.4, 0.6, zebra, 0.72);
        }
      }
    }

    // Junction points by 50 m cell, to keep cars off the corners.
    const jgrid = new Map();
    for (const [x, y] of junctions) {
      const key = `${Math.floor(x / CELL)},${Math.floor(y / CELL)}`;
      if (!jgrid.has(key)) jgrid.set(key, []);
      jgrid.get(key).push(x, y);
    }
    const nearJunction = (x, y, r) => {
      const gx = Math.floor(x / CELL);
      const gy = Math.floor(y / CELL);
      for (let i = gx - 1; i <= gx + 1; i += 1) {
        for (let j = gy - 1; j <= gy + 1; j += 1) {
          const list = jgrid.get(`${i},${j}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k += 2) if ((list[k] - x) ** 2 + (list[k + 1] - y) ** 2 < r * r) return true;
        }
      }
      return false;
    };
    const CAR_COLS = [[[0.93, 0.93, 0.91], 30], [[0.72, 0.74, 0.76], 22], [[0.45, 0.47, 0.49], 18], [[0.13, 0.13, 0.14], 14], [[0.68, 0.13, 0.11], 8], [[0.16, 0.23, 0.43], 8]];
    const glass = [0.23, 0.27, 0.32];
    const pickColor = (r) => {
      let x = r * 100;
      for (const [color, weight] of CAR_COLS) {
        x -= weight;
        if (x < 0) return color;
      }
      return CAR_COLS[0][0];
    };
    const blocked = this._hitoNoTrees || [];
    let count = 0;
    for (const street of streets) {
      if (street.k < 3 || street.k > 6) continue;
      const w = WIDTHS[street.k] || 5;
      const sides = w < 7 ? [1] : [1, -1];
      const off = w / 2 - 1.15;
      for (let i = 0; i < street.p.length - 1; i += 1) {
        const [ax, ay] = street.p[i];
        const [bx, by] = street.p[i + 1];
        const len = Math.hypot(bx - ax, by - ay);
        if (len < 20) continue;
        const tx = (bx - ax) / len;
        const ty = (by - ay) / len;
        const angle = Math.atan2(ty, tx);
        for (const side of sides) {
          let on = false;
          for (let d = 8; d < len - 8; d += 6) {
            const x = ax + tx * d - ty * off * side;
            const y = ay + ty * d + tx * off * side;
            const r = hash2(x, y, 21);
            const style = barrios.styleAt(x, y);
            const density = style.kind === "antiguo" ? 0.4 : style.kind === "villa" ? 0.28 : 0.2;
            on = on ? r < 0.68 : r < density * 0.45;
            if (!on) continue;
            if (!isUrban(x, y) || nearJunction(x, y, 14) || !this._inRing(x, y)) continue;
            if (pointInRing(x, y, PLAZA) || pointInRing(x, y, PERSA) || blocked.some((ring) => pointInRing(x, y, ring))) continue;
            const base = this._height(x, y) + 0.66;
            const color = pickColor(hash2(x, y, 22));
            const van = hash2(x, y, 23) < 0.12;
            const length = van ? 5 : 4.3;
            this._box(cars, x, y, angle, length, 1.8, base, van ? 1.5 : 0.78, color, color);
            if (!van) this._box(cars, x - tx * 0.25 * side, y - ty * 0.25 * side, angle, 2.3, 1.6, base + 0.78, 0.6, color, glass);
            count += 1;
          }
        }
      }
    }
    this.carCount = count;
  }

  // The ground of the commune painted on the terrain's nodes, as Talca does (25-terrain.js, 82-terrain-mesh.js,
  // 26-cobertura.js): pale field on the plain; on real slopes above ~4 % (wildness, smoothed over 3×3 nodes), the
  // scrub of the hills in two greens, drying to straw on the high ground; CONAF's forest, scrub, meadow and pits as
  // weights on the same nodes. Before, the cover was draped as polygons over the relief: on the hills their few big
  // triangles cut through the slopes in green shards. Painting the nodes follows the relief exactly.
  _groundColors(cover) {
    const { o, s, nx, ny, real } = this.elev;
    const at = (i, j) => real[Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i))];
    const slope = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) slope[j * nx + i] = Math.hypot(at(i + 1, j) - at(i - 1, j), at(i, j + 1) - at(i, j - 1)) / (2 * s);
    }
    const wild = new Float32Array(nx * ny);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        let m = 0;
        for (let dj = -1; dj <= 1; dj += 1) {
          for (let di = -1; di <= 1; di += 1) m += slope[Math.min(ny - 1, Math.max(0, j + dj)) * nx + Math.min(nx - 1, Math.max(0, i + di))];
        }
        const t = Math.max(0, Math.min(1, (m / 9 - 0.04) / 0.07));
        wild[j * nx + i] = t * t * (3 - 2 * t);
      }
    }
    // CONAF classes on the nodes (scanline per node row): 1 forest, 2 scrub, 3 meadow, 4 pit.
    const kind = new Uint8Array(nx * ny);
    const code = { forest: 1, scrub: 2, meadow: 3, pit: 4 };
    for (const item of cover || []) {
      const c = code[item.k];
      if (!c) continue;
      const ring = item.p;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const [, y] of ring) {
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
      for (let j = Math.max(0, Math.ceil((y0 - o[1]) / s)); j <= Math.min(ny - 1, Math.floor((y1 - o[1]) / s)); j += 1) {
        const y = o[1] + j * s;
        const xs = [];
        for (let a = 0, b = ring.length - 1; a < ring.length; b = a, a += 1) {
          if ((ring[a][1] > y) !== (ring[b][1] > y)) xs.push(ring[a][0] + ((y - ring[a][1]) * (ring[b][0] - ring[a][0])) / (ring[b][1] - ring[a][1]));
        }
        xs.sort((p, q) => p - q);
        for (let m = 0; m + 1 < xs.length; m += 2) {
          for (let i = Math.max(0, Math.ceil((xs[m] - o[0]) / s)); i <= Math.min(nx - 1, Math.floor((xs[m + 1] - o[0]) / s)); i += 1) kind[j * nx + i] = c;
        }
      }
    }
    // Each class as a weight, blurred twice over 3×3 nodes: a hard 0/1 per node drew the edges of the classes as a
    // 40 m staircase (worst on the pits, pale against the hills).
    const blur = (src) => {
      let a = src;
      for (let pass = 0; pass < 2; pass += 1) {
        const out = new Float32Array(nx * ny);
        for (let j = 0; j < ny; j += 1) {
          for (let i = 0; i < nx; i += 1) {
            let m = 0;
            for (let dj = -1; dj <= 1; dj += 1) {
              const jj = Math.min(ny - 1, Math.max(0, j + dj)) * nx;
              for (let di = -1; di <= 1; di += 1) m += a[jj + Math.min(nx - 1, Math.max(0, i + di))];
            }
            out[j * nx + i] = m / 9;
          }
        }
        a = out;
      }
      return a;
    };
    const weight = (c) => blur(Float32Array.from(kind, (v) => (v === c ? 1 : 0)));
    const wForest = weight(1);
    const wScrub = weight(2);
    const wMeadow = weight(3);
    const wPit = weight(4);
    const field = hexRgb("#BDB98A");
    const scrub = [hexRgb("#8FA05E"), hexRgb("#7E9153")];
    const forest = [hexRgb("#5F7A45"), hexRgb("#55703F")];
    const dry = hexRgb("#A9A26C");
    const meadow = hexRgb("#B7B884");
    // Quarries in an earth tone near the field's (Talca's gravel, darkened): they read as bare ground, not as a stain.
    const pit = hexRgb("#B9A983");
    const col = new Float32Array(nx * ny * 3);
    const mix = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const k = j * nx + i;
        const x = o[0] + i * s;
        const y = o[1] + j * s;
        const n = 0.5 + 0.5 * Math.sin(x * 0.013 + y * 0.021) * Math.cos(x * 0.007 - y * 0.011);
        const flat = mix(mix(field, meadow, wMeadow[k]), pit, wPit[k]);
        const hi = Math.max(0, Math.min(1, (real[k] - 120) / 380)) * 0.6;
        const green = mix(scrub[n > 0.5 ? 0 : 1], forest[n > 0.5 ? 0 : 1], Math.min(1, wForest[k] * 1.4));
        const wildTone = mix(green, dry, hi);
        let w = Math.max(wild[k], wForest[k] * 0.95, wScrub[k] * 0.8);
        w *= 1 - 0.8 * wPit[k];
        const f = 0.94 + 0.12 * n;
        for (let c = 0; c < 3; c += 1) col[k * 3 + c] = (flat[c] * (1 - w) + wildTone[c] * w) * f;
      }
    }
    this.elev.col = col;
  }

  _groundColor(x, y) {
    const { o, s, nx, ny, col } = this.elev;
    const u = Math.max(0, Math.min(nx - 1.0001, (x - o[0]) / s));
    const v = Math.max(0, Math.min(ny - 1.0001, (y - o[1]) / s));
    const i = Math.floor(u);
    const j = Math.floor(v);
    const tu = u - i;
    const tv = v - j;
    const k = (j * nx + i) * 3;
    const k2 = k + nx * 3;
    return [0, 1, 2].map((c) => (col[k + c] * (1 - tu) + col[k + 3 + c] * tu) * (1 - tv) + (col[k2 + c] * (1 - tu) + col[k2 + 3 + c] * tu) * tv);
  }

  _terrainMesh(ring, rim) {
    const { o, s, nx, ny, z } = this.elev;
    const wide = nx - 1;
    const high = ny - 1;
    const mask = new Uint8Array(wide * high);
    for (let j = 0; j < high; j += 1) {
      const y = o[1] + (j + 0.5) * s;
      const cuts = [];
      for (let i = 0, k = ring.length - 1; i < ring.length; k = i, i += 1) {
        const a = ring[i];
        const b = ring[k];
        if ((a[1] > y) !== (b[1] > y)) cuts.push(a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]));
      }
      cuts.sort((p, q) => p - q);
      for (let m = 0; m + 1 < cuts.length; m += 2) {
        const i0 = Math.max(0, Math.ceil((cuts[m] - o[0]) / s - 0.5));
        const i1 = Math.min(wide - 1, Math.floor((cuts[m + 1] - o[0]) / s - 0.5));
        for (let i = i0; i <= i1; i += 1) mask[j * wide + i] = 1;
      }
    }
    for (let e = 0; e < ring.length; e += 1) {
      const a = ring[e];
      const b = ring[(e + 1) % ring.length];
      const steps = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (s * 0.5)));
      for (let step = 0; step <= steps; step += 1) {
        const x = a[0] + ((b[0] - a[0]) * step) / steps;
        const y = a[1] + ((b[1] - a[1]) * step) / steps;
        const i = Math.floor((x - o[0]) / s);
        const j = Math.floor((y - o[1]) / s);
        if (i >= 0 && j >= 0 && i < wide && j < high) mask[j * wide + i] = 2;
      }
    }
    const pos = new Float32Array(nx * ny * 3);
    const col = new Float32Array(nx * ny * 3);
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const k = (j * nx + i) * 3;
        pos[k] = o[0] + i * s;
        pos[k + 1] = z[j * nx + i];
        pos[k + 2] = -(o[1] + j * s);
        col[k] = this.elev.col[k];
        col[k + 1] = this.elev.col[k + 1];
        col[k + 2] = this.elev.col[k + 2];
      }
    }
    const idx = [];
    for (let j = 0; j < high; j += 1) {
      for (let i = 0; i < wide; i += 1) {
        const flag = mask[j * wide + i];
        if (flag === 1) {
          const a = j * nx + i;
          idx.push(a, a + 1, a + nx + 1, a, a + nx + 1, a + nx);
        } else if (flag === 2) {
          const x0 = o[0] + i * s;
          const y0 = o[1] + j * s;
          const parts = 4;
          const step = s / parts;
          for (let v = 0; v < parts; v += 1) {
            for (let u = 0; u < parts; u += 1) {
              const cx = x0 + (u + 0.5) * step;
              const cy = y0 + (v + 0.5) * step;
              if (!this._inRing(cx, cy)) continue;
              const quad = [
                [x0 + u * step, y0 + v * step],
                [x0 + (u + 1) * step, y0 + v * step],
                [x0 + (u + 1) * step, y0 + (v + 1) * step],
                [x0 + u * step, y0 + (v + 1) * step],
              ].map(([x, y]) => [x, this._height(x, y), -y]);
              const tone = this._groundColor(cx, cy);
              rim.up(quad[0], quad[1], quad[2], tone);
              rim.up(quad[0], quad[2], quad[3], tone);
            }
          }
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(col, 3));
    geometry.setIndex(idx);
    geometry.computeVertexNormals();
    return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  }

  _edgeWall(ring) {
    const { o, s } = this.elev;
    const cutsOf = (a, b) => {
      const ts = [0, 1];
      for (const axis of [0, 1]) {
        const u = (a[axis] - o[axis]) / s;
        const v = (b[axis] - o[axis]) / s;
        const span = v - u;
        if (Math.abs(span) < 1e-9) continue;
        const lo = Math.min(u, v);
        const hi = Math.max(u, v);
        for (let k = Math.floor(lo) + 1; k < hi; k += 1) ts.push((k - u) / span);
      }
      ts.sort((p, q) => p - q);
      const unique = [];
      for (const t of ts) {
        if (!unique.length || t - unique[unique.length - 1] > 1e-4) unique.push(Math.min(1, Math.max(0, t)));
      }
      return unique.map((t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
    };
    let floor = Infinity;
    for (const [x, y] of ring) floor = Math.min(floor, this._height(x, y));
    const base = floor - 48;
    const wall = new Bucket();
    const topsoil = [0.37, 0.27, 0.18];
    const soil = [0.54, 0.42, 0.3];
    const stratum = [0.4, 0.3, 0.2];
    for (let i = 0; i < ring.length; i += 1) {
      const start = ring[i];
      const end = ring[(i + 1) % ring.length];
      const points = cutsOf(start, end);
      for (let m = 0; m < points.length - 1; m += 1) {
        const a = points[m];
        const b = points[m + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        if (Math.hypot(dx, dy) < 0.4) continue;
        const ha = this._height(a[0], a[1]);
        const hb = this._height(b[0], b[1]);
        const band = (lowA, lowB, highA, highB, color) => {
          this._wall(
            wall,
            [a[0], lowA, -a[1]],
            [b[0], lowB, -b[1]],
            [b[0], highB, -b[1]],
            [a[0], highA, -a[1]],
            color,
            dy,
            dx,
          );
        };
        band(ha - 3.5, hb - 3.5, ha, hb, topsoil);
        band(base + 16, base + 16, ha - 3.5, hb - 3.5, soil);
        band(base + 7, base + 7, base + 16, base + 16, stratum);
        band(base, base, base + 7, base + 7, soil);
        const len = Math.hypot(dx, dy) || 1;
        const ix = (-dy / len) * 36;
        const iy = (dx / len) * 36;
        const cap = this._groundColor((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        const c0 = [a[0], ha + 0.25, -a[1]];
        const c1 = [b[0], hb + 0.25, -b[1]];
        const c2 = [b[0] + ix, this._height(b[0] + ix, b[1] + iy) + 0.25, -(b[1] + iy)];
        const c3 = [a[0] + ix, this._height(a[0] + ix, a[1] + iy) + 0.25, -(a[1] + iy)];
        wall.up(c0, c1, c2, cap);
        wall.up(c0, c2, c3, cap);
      }
    }
    const mesh = wall.mesh(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    mesh.receiveShadow = true;
    return mesh;
  }

  _casco(ground, built, city) {
    const cell = 22;
    const occ = new Map();
    const addOcc = (x, y) => {
      const key = `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
      const list = occ.get(key);
      if (list) list.push(x, y);
      else occ.set(key, [x, y]);
    };
    const busy = (x, y, radius) => {
      const ix = Math.floor(x / cell);
      const iy = Math.floor(y / cell);
      const reach = Math.ceil(radius / cell);
      const r2 = radius * radius;
      for (let dx = -reach; dx <= reach; dx += 1) {
        for (let dy = -reach; dy <= reach; dy += 1) {
          const list = occ.get(`${ix + dx},${iy + dy}`);
          if (!list) continue;
          for (let i = 0; i < list.length; i += 2) {
            const ox = list[i] - x;
            const oy = list[i + 1] - y;
            if (ox * ox + oy * oy < r2) return true;
          }
        }
      }
      return false;
    };
    for (const building of city.buildings || []) {
      const [x, y] = centroid(building.p);
      if (inCasco(x, y) && !pointInRing(x, y, PERSA)) addOcc(x, y);
    }
    const parks = [];
    for (const ring of city.parks || []) {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of ring) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      if (maxX < -180 || minX > 1400 || maxY < -1680 || minY > 240) continue;
      parks.push({ ring, minX, minY, maxX, maxY });
    }
    const inPark = (x, y) => {
      for (const park of parks) {
        if (x < park.minX || x > park.maxX || y < park.minY || y > park.maxY) continue;
        if (pointInRing(x, y, park.ring)) return true;
      }
      return false;
    };

    // Teniente Cruz runs on the east edge of the persa; its street trees form the row seen in the imagery.
    const avenue = (city.streets || []).filter((street) => /Teniente Cruz/.test(street.n || street.name || ""));
    const nearAvenue = (x, y) => {
      for (const street of avenue) {
        const pts = street.p;
        for (let i = 0; i < pts.length - 1; i += 1) {
          const [ax, ay] = pts[i];
          const [bx, by] = pts[i + 1];
          const dx = bx - ax;
          const dy = by - ay;
          const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
          if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < 12) return true;
        }
      }
      return false;
    };
    const trees = [];
    for (const street of city.streets || []) {
      if (street.k < 2 || street.k > 6) continue;
      const pts = street.p;
      const back = street.k <= 3 ? 9.5 : 6.8;
      const gap = street.k <= 3 ? 16 : 20;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const a = pts[i];
        const b = pts[i + 1];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < gap) continue;
        const midX = (a[0] + b[0]) / 2;
        const midY = (a[1] + b[1]) / 2;
        if (!inCasco(midX, midY)) continue;
        const steps = Math.max(1, Math.floor(len / gap));
        const nx = -dy / len;
        const ny = dx / len;
        for (let step = 1; step < steps; step += 1) {
          const t = step / steps;
          const x = a[0] + dx * t;
          const y = a[1] + dy * t;
          for (const side of [-1, 1]) {
            const px = x + nx * side * back;
            const py = y + ny * side * back;
            if (!inCasco(px, py) || !this._inRing(px, py)) continue;
            if (pointInRing(px, py, PLAZA) || inPark(px, py)) continue;
            if (pointInRing(px, py, PERSA) && !nearAvenue(px, py)) continue;
            if (busy(px, py, 4.5)) continue;
            trees.push([Math.round(px), Math.round(py), 3]);
            addOcc(px, py);
          }
        }
      }
    }
    this._streetTrees = trees;

    // Persa Teniente Cruz, drawn like Talca's feria: an asphalt esplanade with double rows of 3 m stalls, back to
    // back, and 4 m aisles, running along the avenue. Stalls keep clear of the cross streets and their sidewalks.
    const roads = [];
    for (const street of city.streets || []) {
      const reach = ((WIDTHS[street.k] || 5) + 4.4) / 2 + 1.5;
      const pts = street.p;
      for (let i = 0; i < pts.length - 1; i += 1) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        if (Math.max(ax, bx) < 900 || Math.min(ax, bx) > 1040 || Math.max(ay, by) < -560 || Math.min(ay, by) > 100) continue;
        roads.push([ax, ay, bx, by, reach]);
      }
    }
    const onRoad = (x, y, pad) => {
      for (const [ax, ay, bx, by, reach] of roads) {
        const dx = bx - ax;
        const dy = by - ay;
        const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        if (Math.hypot(x - ax - dx * t, y - ay - dy * t) < reach + pad) return true;
      }
      return false;
    };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of PERSA) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const inside = (x, y, m) =>
      pointInRing(x, y, PERSA) &&
      pointInRing(x - m, y - m, PERSA) &&
      pointInRing(x + m, y - m, PERSA) &&
      pointInRing(x + m, y + m, PERSA) &&
      pointInRing(x - m, y + m, PERSA) &&
      this._inRing(x, y);
    const hash = (x, y) => {
      const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return v - Math.floor(v);
    };
    const STALL_W = 3;
    const STALL_STEP = 3.2;
    const PAIR = 10;
    let stalls = 0;
    for (let col = minX + 3.5; col + STALL_W * 2 < maxX; col += PAIR) {
      for (const side of [0, 1]) {
        const x = col + STALL_W / 2 + side * STALL_W;
        for (let y = minY + 3; y < maxY - 3; y += STALL_STEP) {
          if (!inside(x, y, STALL_W / 2 + 1.2)) continue;
          if (onRoad(x, y, STALL_W / 2)) continue;
          if (busy(x, y, 3)) continue;
          const roll = hash(Math.round(x * 10), Math.round(y * 10));
          if (roll < 0.14) continue;
          const lane = Math.round((col - minX) / PAIR);
          const accent = Math.floor(roll * 997) % 5 === 0;
          const tone = STALL[accent ? 2 + (Math.floor(roll * 7919) % 3) : lane % 2];
          const wall = [tone[0] * 0.8, tone[1] * 0.8, tone[2] * 0.8];
          this._box(built, x, y, 0, STALL_W, STALL_W, this._height(x, y) + 0.4, 2.4, tone, wall);
          stalls += 1;
        }
      }
    }
    this._persaStalls = stalls;
  }

  _plaza(bucket) {
    const lawn = [0.34, 0.55, 0.24];
    const lawn2 = [0.45, 0.66, 0.3];
    const walk = [0.84, 0.8, 0.73];
    const floor = [0.55, 0.52, 0.47];
    const seat = [0.73, 0.71, 0.66];
    const seatWall = [0.6, 0.58, 0.54];
    const stage = [0.8, 0.76, 0.69];
    this._drapeFine(bucket, PLAZA, lawn, 0.4);
    this._annulus(bucket, PLAZA_WALK[0], PLAZA_WALK[1], 23.4, 27.2, 0.48, walk, 36);
    this._annulus(bucket, PLAZA_WALK[0], PLAZA_WALK[1], 12.2, 15.2, 0.48, walk, 28);
    this._disc(bucket, PLAZA_WALK[0], PLAZA_WALK[1], 12.2, 0.44, lawn2, 24);
    const [bx, by] = PLAZA_BOWL;
    const base = this._height(bx, by);
    this._prism(bucket, semiDisc(bx, by, 7.5, Math.PI, Math.PI * 2, 16), base + 0.5, 0.2, floor, floor);
    for (let step = 0; step < 5; step += 1) {
      const inner = 7.5 + step * 2.7;
      const ring = semiRing(bx, by, inner, inner + 2.55, Math.PI, Math.PI * 2, 18);
      const tone = step % 2 ? seat : [0.82, 0.8, 0.75];
      this._prism(bucket, ring, base + 0.5, 0.55 + step * 0.42, tone, seatWall);
    }
    this._box(bucket, bx, by + 8.2, 0, 16, 6.5, base + 0.5, 1.15, stage, seatWall);
  }

  _plazaTrees() {
    const trees = [];
    const [wx, wy] = PLAZA_WALK;
    const [bx, by] = PLAZA_BOWL;
    for (let x = -58; x <= 100; x += 8) {
      for (let y = -124; y <= 44; y += 8) {
        const spin = Math.abs(Math.sin(x * 0.17 + y * 0.13));
        const px = x + (spin - 0.5) * 2.4;
        const py = y + (Math.abs(Math.sin(x * 0.09 - y * 0.21)) - 0.5) * 2.4;
        if (!pointInRing(px, py, PLAZA)) continue;
        if (!pointInRing(px + 3.5, py, PLAZA) || !pointInRing(px - 3.5, py, PLAZA)) continue;
        if (!pointInRing(px, py + 3.5, PLAZA) || !pointInRing(px, py - 3.5, PLAZA)) continue;
        const loop = Math.hypot(px - wx, py - wy);
        if (Math.abs(loop - 25.3) < 2.4 || Math.abs(loop - 13.7) < 2) continue;
        if (loop < 8) continue;
        if (Math.hypot(px - bx, py - by) < 22) continue;
        if (Math.hypot(px - 22.5, py - 25.8) < 8 || Math.hypot(px + 34, py + 22) < 8) continue;
        trees.push([Math.round(px), Math.round(py), 3]);
      }
    }
    return trees;
  }

  _annulus(bucket, x, y, r0, r1, lift, color, n) {
    const outer = ngon(x, y, r1, n, 0);
    const hole = ngon(x, y, r0, n, Math.PI / n).reverse();
    let faces = [];
    try {
      faces = THREE.ShapeUtils.triangulateShape(
        outer.map(([px, py]) => new THREE.Vector2(px, py)),
        [hole.map(([px, py]) => new THREE.Vector2(px, py))],
      );
    } catch {
      return;
    }
    const verts = [...outer, ...hole].map(([px, py]) => [px, this._height(px, py) + lift, -py]);
    for (const [i, j, k] of faces) bucket.up(verts[i], verts[j], verts[k], color);
  }

  _disc(bucket, x, y, radius, lift, color, n) {
    this._drape(bucket, ngon(x, y, radius, n, Math.PI / n), color, lift);
  }

  _treeField(trees) {
    if (!trees.length) return null;
    const geometry = roundTreeGeometry();
    const material = new THREE.MeshLambertMaterial({ vertexColors: true });
    const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < trees.length; i += 1) {
      const [x, y, kind] = trees[i];
      const spin = ((Math.abs(x * 12.9898 + y * 78.233) % 1) + 1) % 1;
      const scale = (kind === 1 ? 0.55 : kind === 2 ? 0.78 : 1) * (0.82 + spin * 0.36);
      dummy.position.set(x, this._height(x, y), -y);
      dummy.rotation.set(0, spin * Math.PI * 2, 0);
      dummy.scale.set(scale, scale * (kind === 0 ? 1.45 : 0.92 + spin * 0.2), scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
    return mesh;
  }

  _onRoad(point) {
    if (this._inRing(point[0], point[1])) return true;
    return (
      this._inRing(point[0] + 20, point[1]) ||
      this._inRing(point[0] - 20, point[1]) ||
      this._inRing(point[0], point[1] + 20) ||
      this._inRing(point[0], point[1] - 20)
    );
  }

  _roadSpan(a, b) {
    const left = this._onRoad(a);
    const right = this._onRoad(b);
    if (left && right) return [a, b];
    if (!left && !right) return null;
    let inside = left ? a : b;
    let outside = left ? b : a;
    for (let step = 0; step < 10; step += 1) {
      const middle = [(inside[0] + outside[0]) / 2, (inside[1] + outside[1]) / 2];
      if (this._onRoad(middle)) inside = middle;
      else outside = middle;
    }
    return left ? [a, inside] : [inside, b];
  }

  _plots(bucket, ring, colors, lift) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const step = 68;
    for (let x = minX; x < maxX; x += step) {
      for (let y = minY; y < maxY; y += step) {
        const cx = x + step / 2;
        const cy = y + step / 2;
        if (!this._inRing(cx, cy) || this._height(cx, cy) > 42) continue;
        const piece = clipToRect(ring, x, y, x + step, y + step);
        if (piece.length < 3) continue;
        const tone = colors[Math.abs(Math.floor(cx / 55) * 13 + Math.floor(cy / 47)) % colors.length];
        this._drape(bucket, piece, tone, lift);
      }
    }
  }

  // _drape only lifts the ring's own vertices, so a flat triangle that crosses an edge of the terrain mesh leaves the
  // relief poking through in diagonal stripes. The ring is cut along the terrain's own cells (every elev.s m, from
  // elev.o) and each cell along its diagonal, so every piece lies in one terrain triangle and _height is exact on it
  // (Talca's drape() does the same). Rings over `limit` m² (300 ha) fall back to the plain drape, which on a hill
  // bridges the hollows with one big plane and buries what lies beneath: parks pass a much larger limit.
  _drapeFine(bucket, ring, color, lift, limit = 3e6) {
    if (!ring || ring.length < 3) return;
    const elev = this.elev;
    if (!elev || ringArea(ring) > limit) {
      this._drape(bucket, ring, color, lift);
      return;
    }
    const s = elev.s;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const [x, y] of ring) {
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
    const i0 = Math.floor((minX - elev.o[0]) / s);
    const i1 = Math.floor((maxX - elev.o[0]) / s);
    const j0 = Math.floor((minY - elev.o[1]) / s);
    const j1 = Math.floor((maxY - elev.o[1]) / s);
    for (let i = i0; i <= i1; i += 1) {
      for (let j = j0; j <= j1; j += 1) {
        const x0 = elev.o[0] + i * s;
        const y0 = elev.o[1] + j * s;
        const cell = clipToRect(ring, x0, y0, x0 + s, y0 + s);
        if (cell.length < 3) continue;
        for (const sign of [1, -1]) {
          const piece = clipDiagonal(cell, x0, y0, sign);
          if (piece.length >= 3) this._drape(bucket, piece, color, lift);
        }
      }
    }
  }

  _drape(bucket, ring, color, lift) {
    if (!ring || ring.length < 3) return;
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
    let faces = [];
    try {
      faces = THREE.ShapeUtils.triangulateShape(contour, []);
    } catch {
      return;
    }
    const verts = ring.map(([x, y]) => [x, this._height(x, y) + lift, -y]);
    for (const [i, j, k] of faces) bucket.up(verts[i], verts[j], verts[k], color);
  }

  _roadQuad(bucket, ax, ay, bx, by, width, color, lift) {
    let dx = bx - ax;
    let dy = by - ay;
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    const ha = this._height(ax, ay) + lift;
    const hb = this._height(bx, by) + lift;
    const leftA = [ax - dy * width * 0.5, ha, -(ay + dx * width * 0.5)];
    const rightA = [ax + dy * width * 0.5, ha, -(ay - dx * width * 0.5)];
    const leftB = [bx - dy * width * 0.5, hb, -(by + dx * width * 0.5)];
    const rightB = [bx + dy * width * 0.5, hb, -(by - dx * width * 0.5)];
    bucket.up(leftA, rightA, rightB, color);
    bucket.up(leftA, rightB, leftB, color);
  }

  _ribbon(bucket, pts, width, color, lift) {
    if (!pts || pts.length < 2) return;
    const pad = Math.min(14, Math.max(5, width * 0.65));
    for (let i = 0; i < pts.length - 1; i += 1) {
      const span = this._roadSpan(pts[i], pts[i + 1]);
      if (!span) continue;
      const [a, b] = span;
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (len < 0.3) continue;
      const pieces = Math.max(1, Math.ceil(len / 16));
      for (let piece = 0; piece < pieces; piece += 1) {
        const t0 = piece / pieces;
        const t1 = (piece + 1) / pieces;
        let ax = a[0] + (b[0] - a[0]) * t0;
        let ay = a[1] + (b[1] - a[1]) * t0;
        let bx = a[0] + (b[0] - a[0]) * t1;
        let by = a[1] + (b[1] - a[1]) * t1;
        const dx = bx - ax;
        const dy = by - ay;
        const step = Math.hypot(dx, dy) || 1;
        if (piece === 0) {
          ax -= (dx / step) * pad;
          ay -= (dy / step) * pad;
        }
        if (piece === pieces - 1) {
          bx += (dx / step) * pad;
          by += (dy / step) * pad;
        }
        this._roadQuad(bucket, ax, ay, bx, by, width, color, lift);
      }
    }
  }

  _prism(bucket, ring, base, height, roof, wall) {
    const n = ring.length;
    if (n < 3) return;
    const top = [];
    const bot = [];
    for (const [x, y] of ring) {
      top.push([x, base + height, -y]);
      bot.push([x, base, -y]);
    }
    for (let i = 0; i < n; i += 1) {
      const j = (i + 1) % n;
      const dx = ring[j][0] - ring[i][0];
      const dy = ring[j][1] - ring[i][1];
      this._wall(bucket, bot[i], bot[j], top[j], top[i], wall, dy, dx);
    }
    const contour = ring.map(([x, y]) => new THREE.Vector2(x, y));
    let faces = [];
    try {
      faces = THREE.ShapeUtils.triangulateShape(contour, []);
    } catch {
      faces = [];
    }
    for (const [i, j, k] of faces) bucket.up(top[i], top[j], top[k], roof);
  }

  _wall(bucket, a, b, c, d, color, outX, outZ) {
    const ax = b[0] - a[0];
    const ay = b[1] - a[1];
    const az = b[2] - a[2];
    const bx = c[0] - a[0];
    const by = c[1] - a[1];
    const bz = c[2] - a[2];
    const nx = ay * bz - az * by;
    const nz = ax * by - ay * bx;
    if (nx * outX + nz * outZ >= 0) {
      bucket.tri(a, b, c, color);
      bucket.tri(a, c, d, color);
    } else {
      bucket.tri(a, c, b, color);
      bucket.tri(a, d, c, color);
    }
  }

  // Land uses of the casco from OpenStreetMap (data/usos.json, scripts/build_usos.py), drawn with Talca's recipe for
  // each use (METODOLOGIA §13, ESTETICA §3): pitches with two-tone mowing bands and wide white lines, the stadium
  // with its track, the skatepark in concrete, and parks and plazas with paths and a paved centre. Every layer sits
  // on the flat park green (0.28), at least 5 cm apart: track 0.33, paths 0.36, centre and bands 0.38, lines 0.46.
  _usos(bucket, city) {
    this._noTrees = [];
    const usos = city.usos || [];
    const white = [0.93, 0.92, 0.88];
    const grass = [[0.45, 0.65, 0.31], [0.51, 0.71, 0.35]];
    const track = [0.74, 0.44, 0.34];
    const path = [0.86, 0.82, 0.74];
    const pitchCenters = usos.filter((u) => u.t === "pitch" || u.t === "stadium").map((u) => centroid(u.p));
    for (const item of usos) {
      const f = obbOf(item.p);
      const F = (u, v) => [f.cx + u * f.c - v * f.s, f.cy + u * f.s + v * f.c];
      const rect = (u0, v0, u1, v1) => [F(u0, v0), F(u1, v0), F(u1, v1), F(u0, v1)];
      if (item.t === "stadium") {
        this._drapeFine(bucket, item.p, track, 0.33);
        this._noTrees.push(item.p);
      } else if (item.t === "skate") {
        this._drapeFine(bucket, item.p, [0.74, 0.72, 0.68], 0.35);
        const [cx, cy] = centroid(item.p);
        for (let k = 0; k < 7; k += 1) {
          const u = (hash2(cx, cy, 30 + k) - 0.5) * f.L * 0.6;
          const v = (hash2(cx, cy, 20 + k) - 0.5) * f.W * 0.6;
          const [x, y] = F(u, v);
          if (pointInRing(x, y, item.p)) this._box(bucket, x, y, Math.atan2(f.s, f.c), 4, 2.4, this._height(x, y) + 0.36, 0.7, [0.82, 0.8, 0.76], [0.62, 0.6, 0.57]);
        }
        this._noTrees.push(item.p);
      } else if (item.t === "pitch") {
        this._noTrees.push(item.p);
        if (item.s === "athletics") {
          this._drapeFine(bucket, item.p, track, 0.38);
          continue;
        }
        const bands = Math.max(4, Math.round(f.L / 7));
        const bw = f.L / bands;
        for (let b = 0; b < bands; b += 1) this._drapeFine(bucket, rect(-f.L / 2 + b * bw, -f.W / 2, -f.L / 2 + (b + 1) * bw, f.W / 2), grass[b % 2], 0.38);
        if (!(item.s === "soccer" || item.a > 3000)) continue;
        const t = 0.7;
        const a = f.L / 2 - 1.5;
        const b = f.W / 2 - 1.5;
        const hl = (u0, u1, v) => this._drapeFine(bucket, rect(u0, v - t / 2, u1, v + t / 2), white, 0.46);
        const vl = (u, v0, v1) => this._drapeFine(bucket, rect(u - t / 2, v0, u + t / 2, v1), white, 0.46);
        hl(-a, a, -b);
        hl(-a, a, b);
        vl(-a, -b, b);
        vl(a, -b, b);
        vl(0, -b, b);
        const [mx, my] = F(0, 0);
        const rc = Math.min(8.6, b * 0.4);
        this._annulus(bucket, mx, my, rc, rc + t, 0.46, white, 24);
        const pw = Math.min(20.1, b * 0.62);
        const pd = Math.min(16.5, a * 0.32);
        const gw = pw * 0.45;
        const gd = pd * 0.33;
        for (const side of [-1, 1]) {
          const base = side * a;
          for (const depth of [pd, gd]) {
            const w = depth === pd ? pw : gw;
            const inner = base - side * depth;
            vl(inner, -w, w);
            hl(Math.min(base, inner), Math.max(base, inner), -w);
            hl(Math.min(base, inner), Math.max(base, inner), w);
          }
        }
      } else if (item.t === "park") {
        if (pitchCenters.some(([px, py]) => pointInRing(px, py, item.p))) continue;
        const [cx, cy] = centroid(item.p);
        const ring = item.p;
        const big = item.a >= 20000;
        const inset = big ? 12 : 3;
        const width = big ? 3 : 2;
        const r = ring.reduce((sum, [x, y]) => sum + Math.hypot(x - cx, y - cy), 0) / ring.length;
        if (convexity(ring) >= 0.8 && r > inset * 2.5) {
          const k = 1 - inset / r;
          const loop = ring.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
          if (loop.every(([x, y]) => pointInRing(x, y, ring))) this._ribbon(bucket, loop.concat([loop[0]]), width, path, 0.36);
        }
        if (item.a >= 1500) {
          const cuts = [[F(-f.L / 2 + 2, 0), F(f.L / 2 - 2, 0)], [F(0, -f.W / 2 + 2), F(0, f.W / 2 - 2)]];
          for (const [p0, p1] of cuts) {
            if (pointInRing(p0[0], p0[1], ring) && pointInRing(p1[0], p1[1], ring)) this._ribbon(bucket, [p0, p1], width, path, 0.36);
          }
          if (pointInRing(f.cx, f.cy, ring)) this._disc(bucket, f.cx, f.cy, Math.min(big ? 7 : 4.5, f.W * 0.12), 0.38, [0.84, 0.8, 0.73], 20);
        }
      }
    }
  }


  // Yard per lot, as in Talca (METODOLOGIA §8 point 4 and §14): inside each census block, every free cell within
  // YARD_REACH steps of a building takes that building's yard colour (breadth-first from the footprints), so the
  // block reads as built up to its property lines instead of houses on bare ground.
  _yards(bucket, city, barrios) {
    const CELL = 3;
    const REACH = 5;
    const RUN = 5;
    const items = [];
    const grid = new Map();
    const add = (ring, cx, cy) => {
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of ring) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      const item = { ring, cx, cy, minX, minY, maxX, maxY, tone: hash2(cx, cy, 11) };
      const key = `${Math.floor(cx / 100)},${Math.floor(cy / 100)}`;
      const list = grid.get(key);
      if (list) list.push(item);
      else grid.set(key, [item]);
      items.push(item);
    };
    const gone = (this._hitoEdits || []).filter((e) => e.remove);
    const replaced = this._pareadas ? this._pareadas.skip : new Set();
    for (const building of city.buildings || []) {
      if (building.g || replaced.has(building)) continue;
      const [cx, cy] = centroid(building.p);
      if (gone.some((e) => (e.ring ? pointInRing(cx, cy, e.ring) : cx >= e.rect[0] && cx <= e.rect[2] && cy >= e.rect[1] && cy <= e.rect[3]))) continue;
      add(building.p, cx, cy);
    }
    for (const house of city.houses || []) {
      if (replaced.has(house)) continue;
      const c = Math.cos(house.a);
      const s = Math.sin(house.a);
      const ring = [
        [-house.w / 2, -house.d / 2],
        [house.w / 2, -house.d / 2],
        [house.w / 2, house.d / 2],
        [-house.w / 2, house.d / 2],
      ].map(([lx, ly]) => [house.c[0] + lx * c - ly * s, house.c[1] + lx * s + ly * c]);
      add(ring, house.c[0], house.c[1]);
    }
    const palettes = {
      antiguo: [[0.8, 0.73, 0.6], [0.76, 0.71, 0.6], [0.74, 0.72, 0.67], [0.64, 0.69, 0.41], [0.71, 0.59, 0.49]],
      pob: [[0.78, 0.68, 0.52], [0.73, 0.71, 0.66], [0.71, 0.59, 0.49], [0.62, 0.69, 0.39], [0.78, 0.68, 0.52]],
      villa: [[0.62, 0.69, 0.39], [0.66, 0.71, 0.43], [0.58, 0.66, 0.36], [0.73, 0.71, 0.66], [0.64, 0.69, 0.41]],
    };
    const blocks = city.blocks || [];
    let painted = 0;
    for (let bi = 0; bi < blocks.length; bi += 1) {
      const block = blocks[bi];
      if (block.k !== "data") continue;
      const ring = block.p;
      const area = ringArea(ring);
      if (area > 60000 || area < 400) continue;
      const [bx, by] = centroid(ring);
      if (pointInRing(bx, by, PLAZA) || pointInRing(bx, by, PERSA)) continue;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;
      for (const [x, y] of ring) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
      const w = Math.ceil((maxX - minX) / CELL);
      const h = Math.ceil((maxY - minY) / CELL);
      const mine = [];
      for (let gx = Math.floor(minX / 100); gx <= Math.floor(maxX / 100); gx += 1) {
        for (let gy = Math.floor(minY / 100); gy <= Math.floor(maxY / 100); gy += 1) {
          for (const item of grid.get(`${gx},${gy}`) || []) {
            if (item.cx < minX || item.cx > maxX || item.cy < minY || item.cy > maxY) continue;
            if (pointInRing(item.cx, item.cy, ring)) mine.push(item);
          }
        }
      }
      if (!mine.length) continue;
      const cells = new Int32Array(w * h).fill(-2);
      for (let iy = 0; iy < h; iy += 1) {
        const y = minY + (iy + 0.5) * CELL;
        for (let ix = 0; ix < w; ix += 1) {
          if (pointInRing(minX + (ix + 0.5) * CELL, y, ring)) cells[iy * w + ix] = -1;
        }
      }
      const dist = new Uint8Array(w * h);
      let queue = [];
      for (let k = 0; k < mine.length; k += 1) {
        const item = mine[k];
        const x0 = Math.max(0, Math.floor((item.minX - minX) / CELL));
        const x1 = Math.min(w - 1, Math.floor((item.maxX - minX) / CELL));
        const y0 = Math.max(0, Math.floor((item.minY - minY) / CELL));
        const y1 = Math.min(h - 1, Math.floor((item.maxY - minY) / CELL));
        for (let iy = y0; iy <= y1; iy += 1) {
          for (let ix = x0; ix <= x1; ix += 1) {
            const idx = iy * w + ix;
            if (cells[idx] === -2) continue;
            if (pointInRing(minX + (ix + 0.5) * CELL, minY + (iy + 0.5) * CELL, item.ring)) {
              cells[idx] = k;
              queue.push(idx);
            }
          }
        }
      }
      for (let step = 1; step <= REACH && queue.length; step += 1) {
        const next = [];
        for (const idx of queue) {
          const owner = cells[idx];
          const ix = idx % w;
          const iy = (idx - ix) / w;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const jx = ix + dx;
            const jy = iy + dy;
            if (jx < 0 || jy < 0 || jx >= w || jy >= h) continue;
            const j = jy * w + jx;
            if (cells[j] !== -1) continue;
            cells[j] = owner;
            dist[j] = step;
            next.push(j);
          }
        }
        queue = next;
      }
      const palette = palettes[barrios.blockStyles[bi].kind] || palettes.pob;
      const colorOf = (owner) => palette[Math.floor(mine[owner].tone * palette.length) % palette.length];
      const rects = [];
      let open = new Map();
      for (let iy = 0; iy < h; iy += 1) {
        const row = new Map();
        let ix = 0;
        while (ix < w) {
          const idx = iy * w + ix;
          if (dist[idx] === 0 || cells[idx] < 0) {
            ix += 1;
            continue;
          }
          const color = colorOf(cells[idx]);
          let end = ix + 1;
          while (end < w && end - ix < RUN && dist[iy * w + end] > 0 && cells[iy * w + end] >= 0 && colorOf(cells[iy * w + end]) === color) end += 1;
          const key = `${ix},${end}`;
          const above = open.get(key);
          if (above && above.color === color && above.iy1 === iy - 1 && above.iy1 - above.iy0 + 1 < RUN) {
            above.iy1 = iy;
            row.set(key, above);
          } else {
            const rect = { ix, end, iy0: iy, iy1: iy, color };
            rects.push(rect);
            row.set(key, rect);
          }
          ix = end;
        }
        open = row;
      }
      for (const { ix, end, iy0, iy1, color } of rects) {
        const xa = minX + ix * CELL;
        const xb = minX + end * CELL;
        const ya = minY + iy0 * CELL;
        const yb = minY + (iy1 + 1) * CELL;
        const lift = 0.36;
        const q = [
          [xa, this._height(xa, ya) + lift, -ya],
          [xb, this._height(xb, ya) + lift, -ya],
          [xb, this._height(xb, yb) + lift, -yb],
          [xa, this._height(xa, yb) + lift, -yb],
        ];
        bucket.up(q[0], q[1], q[2], color);
        bucket.up(q[0], q[2], q[3], color);
        painted += 1;
      }
    }
    this._yardRuns = painted;
  }

  // Hip roof (techo a cuatro aguas) over a w x d rectangle whose walls end at y0: eave of ov m, ridge along the long
  // side, rise = pitch x short side. The two hip ends are a touch darker, like Talca's two-tone panels.
  _hip(bucket, cx, cy, angle, w, d, y0, ov, pitch, roof) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const hx = w / 2 + ov;
    const hd = d / 2 + ov;
    const rise = Math.min(Math.min(hx, hd) * 2 * pitch, 2.8);
    const P = (lx, ly, y) => [cx + lx * c - ly * s, y, -(cy + lx * s + ly * c)];
    const top = y0 + rise;
    const end = [roof[0] * 0.88, roof[1] * 0.88, roof[2] * 0.88];
    const sw = P(-hx, -hd, y0);
    const se = P(hx, -hd, y0);
    const ne = P(hx, hd, y0);
    const nw = P(-hx, hd, y0);
    if (hx >= hd) {
      const r1 = P(-(hx - hd), 0, top);
      const r2 = P(hx - hd, 0, top);
      bucket.up(sw, se, r2, roof);
      bucket.up(sw, r2, r1, roof);
      bucket.up(ne, nw, r1, roof);
      bucket.up(ne, r1, r2, roof);
      bucket.up(nw, sw, r1, end);
      bucket.up(se, ne, r2, end);
    } else {
      const r1 = P(0, -(hd - hx), top);
      const r2 = P(0, hd - hx, top);
      bucket.up(se, ne, r2, roof);
      bucket.up(se, r2, r1, roof);
      bucket.up(nw, sw, r1, roof);
      bucket.up(nw, r1, r2, roof);
      bucket.up(sw, se, r1, end);
      bucket.up(ne, nw, r2, end);
    }
  }

  _box(bucket, cx, cy, angle, w, d, base, height, roof, wall) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const hx = w / 2;
    const hd = d / 2;
    const ring = [
      [-hx, -hd],
      [hx, -hd],
      [hx, hd],
      [-hx, hd],
    ].map(([lx, ly]) => [cx + lx * c - ly * s, cy + lx * s + ly * c]);
    this._prism(bucket, ring, base, height, roof, wall);
  }

  _trees(bucket, parks) {
    let count = 0;
    const leaf = [0.33, 0.46, 0.26];
    const trunk = [0.4, 0.3, 0.2];
    for (const ring of parks) {
      if (count > 1600 || ring.length < 3) continue;
      let area = 0;
      for (let i = 0; i < ring.length; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        area += a[0] * b[1] - b[0] * a[1];
      }
      if (Math.abs(area) > 160000) continue;
      for (let i = 0; i < ring.length && count < 1600; i += 1) {
        const a = ring[i];
        const b = ring[(i + 1) % ring.length];
        const dx = b[0] - a[0];
        const dy = b[1] - a[1];
        const len = Math.hypot(dx, dy);
        if (len < 18) continue;
        const steps = Math.min(6, Math.floor(len / 16));
        for (let s = 1; s <= steps && count < 1600; s += 1) {
          const t = s / (steps + 1);
          const x = a[0] + dx * t - dy * (4 / len);
          const y = a[1] + dy * t + dx * (4 / len);
          const h = this._height(x, y);
          this._box(bucket, x, y, 0, 0.6, 0.6, h, 2.2, trunk, trunk);
          this._box(bucket, x, y, 0.4, 3.2, 3.2, h + 2.2, 3.4, leaf, leaf);
          count += 1;
        }
      }
    }
  }

  _placeCam(shadow) {
    const h = BASEH / this.cam.zoom;
    const aspect = this.W / this.H;
    const cam = this.camera;
    cam.left = (-h * aspect) / 2;
    cam.right = (h * aspect) / 2;
    cam.top = h / 2;
    cam.bottom = -h / 2;
    const az = this._az();
    const tx = this.cam.x;
    const ty = this.cam.y;
    cam.position.set(
      tx + Math.sin(az) * Math.cos(EL) * DIST,
      Math.sin(EL) * DIST,
      -ty + Math.cos(az) * Math.cos(EL) * DIST,
    );
    cam.up.set(0, 1, 0);
    cam.lookAt(tx, 0, -ty);
    // Depth planes fitted to what the screen can show instead of +-30000: the ground spans h / tan(EL) of depth, plus
    // the relief and the diorama base. A 16-bit depth buffer over 60 km separated layers only 0.9 m apart, so flat
    // layers a few cm above the terrain z-fought in diagonal bands; 24-bit GPUs just hide it.
    const zlo = (this.elev ? this.elev.zmin : 0) - 70;
    const zhi = (this.elev ? this.elev.zmax : 0) + 160;
    const half = (h * 0.5) / Math.tan(EL) + (h * aspect * 0.5) * 0.3;
    cam.near = Math.max(1, DIST - half - zhi * Math.sin(EL) - 200);
    cam.far = DIST + half - zlo * Math.sin(EL) + 200;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    if (this._outlineBox && Math.round(this._outlineWidth() * 2) !== this._outlineKey) this._buildOutline();
    const ppm = this.H / h;
    this.uni.uWin.value = Math.max(0, Math.min(1, (ppm - 1.2) / 1.6));
    if (shadow) this._fitShadow();
    else this._shadowStale = true;
    this.dirty = true;
  }

  _fitShadow() {
    const cam = this.camera;
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    let z0 = 1e9;
    let z1 = -1e9;
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const origin = new THREE.Vector3(sx, sy, -1).unproject(cam);
        const far = new THREE.Vector3(sx, sy, 1).unproject(cam);
        const dir = far.sub(origin);
        if (Math.abs(dir.y) < 1e-4) continue;
        dir.normalize();
        for (const height of [-30, 90]) {
          const t = (height - origin.y) / dir.y;
          const v = origin.clone().addScaledVector(dir, t);
          const px = v.dot(this.slx);
          const py = v.dot(this.sly);
          const pz = v.dot(this.sund);
          x0 = Math.min(x0, px);
          x1 = Math.max(x1, px);
          y0 = Math.min(y0, py);
          y1 = Math.max(y1, py);
          z0 = Math.min(z0, pz);
          z1 = Math.max(z1, pz);
        }
      }
    }
    if (x0 > x1) return;
    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const hx = Math.max(8, ((x1 - x0) / 2) * 1.25);
    const hy = Math.max(8, ((y1 - y0) / 2) * 1.25);
    this.sun.target.position
      .copy(this.slx)
      .multiplyScalar(cx)
      .addScaledVector(this.sly, cy)
      .addScaledVector(this.sund, z0);
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sund, z1 - z0 + 400);
    this.sun.target.updateMatrixWorld();
    const shadow = this.sun.shadow.camera;
    shadow.left = -hx;
    shadow.right = hx;
    shadow.bottom = -hy;
    shadow.top = hy;
    shadow.near = 1;
    shadow.far = z1 - z0 + 420;
    shadow.updateProjectionMatrix();
    this.sun.shadow.normalBias = 1.5;
    this.sun.shadow.bias = -0.0004;
    this.renderer.shadowMap.needsUpdate = true;
  }

  _applyNight() {
    this._paintedNight = this.night;
    this.renderer.setClearColor(this.night ? 0x101820 : 0x1c2430, 1);
    this.hemi.color.set(this.night ? 0x243044 : 0xf4f1e6);
    this.hemi.groundColor.set(this.night ? 0x141810 : 0x8e8a70);
    this.hemi.intensity = this.night ? 0.22 : 0.5;
    this.sun.color.set(this.night ? 0x9eb4d4 : 0xfff3dd);
    this.sun.intensity = this.night ? 0.16 : 0.82;
    this.uni.uNight.value = this.night ? 1 : 0;
    this.renderer.shadowMap.needsUpdate = true;
  }

  _planeAt(px, py) {
    const ndc = new THREE.Vector2((px / this.W) * 2 - 1, -(py / this.H) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    return this.raycaster.ray.intersectPlane(this._plane, this._hit) ? [this._hit.x, -this._hit.z] : null;
  }

  _project(x, y, extra) {
    const v = this._pv.set(x, this._height(x, y) + extra, -y).project(this.camera);
    return {
      sx: (v.x + 1) * 0.5 * this.W,
      sy: (1 - v.y) * 0.5 * this.H,
      ok: v.z >= -1 && v.z <= 1 && Math.abs(v.x) < 1.2 && Math.abs(v.y) < 1.2,
    };
  }

  _drawOverlay() {
    const ctx = this.octx;
    ctx.clearRect(0, 0, this.W, this.H);
    // Everything drawn reserves its screen box; later items that would overlap are skipped (Talca 90-overlay.js).
    const rects = [];
    const hit = (r) => rects.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]);
    this._drawPins(ctx, rects, hit);
    if (this.labels && this.cam.zoom > 2.4) this._drawLabels(ctx, rects, hit);
  }

  // A label every ~650 m of each named street, on the middle of a segment of 30 m or more, with its direction.
  _streetLabels() {
    if (this._streetLabelCache) return this._streetLabelCache;
    const byName = new Map();
    for (const street of this.city.streets || []) {
      if (!street.n || street.k > 6) continue;
      if (!byName.has(street.n)) byName.set(street.n, []);
      byName.get(street.n).push(street);
    }
    const out = [];
    for (const [name, list] of byName) {
      const every = list[0].k <= 1 ? 1100 : 650;
      let acc = 0;
      for (const street of list) {
        for (let i = 0; i < street.p.length - 1; i += 1) {
          const [ax, ay] = street.p[i];
          const [bx, by] = street.p[i + 1];
          const len = Math.hypot(bx - ax, by - ay);
          if (len < 30 || (acc > 0 && acc < every)) {
            acc += len;
            continue;
          }
          out.push({ t: name, x: (ax + bx) / 2, y: (ay + by) / 2, dx: bx - ax, dy: by - ay, k: street.k });
          acc = 1;
        }
      }
    }
    out.sort((a, b) => a.k - b.k);
    this._streetLabelCache = out;
    return out;
  }

  _drawLabels(ctx, rects, hit) {
    ctx.font = "500 12px Outfit, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    const ink = this.night ? "#dfe5ec" : "#2e3640";
    const halo = this.night ? "rgba(16, 24, 32, 0.85)" : "rgba(246, 242, 234, 0.88)";
    let drawn = 0;
    const small = this.cam.zoom >= 6;
    for (const label of this._streetLabels()) {
      if (label.k >= 5 && !small) continue;
      const a = this._project(label.x, label.y, 0.6);
      if (!a.ok || a.sx < 0 || a.sy < 0 || a.sx > this.W || a.sy > this.H) continue;
      const b = this._project(label.x + label.dx, label.y + label.dy, 0.6);
      let ang = Math.atan2(b.sy - a.sy, b.sx - a.sx);
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      const w = ctx.measureText(label.t).width + 6;
      const h = 15;
      const c = Math.abs(Math.cos(ang));
      const sn = Math.abs(Math.sin(ang));
      const bw = w * c + h * sn;
      const bh = w * sn + h * c;
      const r = [a.sx - bw / 2, a.sy - bh / 2, a.sx + bw / 2, a.sy + bh / 2];
      if (hit(r)) continue;
      rects.push(r);
      ctx.save();
      ctx.translate(a.sx, a.sy);
      ctx.rotate(ang);
      ctx.strokeStyle = halo;
      ctx.lineWidth = 3.5;
      ctx.strokeText(label.t, 0, 0);
      ctx.fillStyle = ink;
      ctx.fillText(label.t, 0, 0);
      ctx.restore();
      drawn += 1;
      if (drawn > 90) break;
    }
  }

  _drawPins(ctx, rects, hit) {
    const zoom = this.cam.zoom;
    const list = this.places
      .filter((place) => this.visible.has(place.layer) || place.id === this.selected)
      .sort((a, b) => (b.id === this.selected) - (a.id === this.selected) || (PIN_RANK[a.layer] ?? 2) - (PIN_RANK[b.layer] ?? 2));
    this._pinHits = [];
    const drawn = [];
    for (const place of list) {
      const point = this._project(place.x, place.y, 4);
      if (!point.ok) continue;
      const on = place.id === this.selected;
      const rank = PIN_RANK[place.layer] ?? 2;
      const small = rank >= 3 && !on;
      const radius = on ? 11 : small ? 7 : 9;
      const stem = small ? 9 : 13;
      const cx = point.sx;
      const cy = point.sy - stem - radius;
      const coin = [cx - radius, cy - radius, cx + radius, cy + radius];
      if (!on && rank >= 1 && hit(coin)) continue;
      rects.push(coin);
      const item = { place, cx, cy, radius, stem, on, sx: point.sx, sy: point.sy, label: null };
      const wantLabel = on || zoom >= LABEL_ZOOM[rank];
      if (wantLabel) {
        ctx.font = "640 12.5px Outfit, sans-serif";
        const lw = Math.min(260, ctx.measureText(place.name).width + 14);
        const lr = [cx + radius + 4, cy - 10, cx + radius + 4 + lw, cy + 10];
        if (on || !hit(lr)) {
          rects.push(lr);
          item.label = lr;
        }
      }
      drawn.push(item);
      this._pinHits.push(item);
    }
    // Paint the lowest-priority ones first, so the selected pin and its label stay on top.
    for (let i = drawn.length - 1; i >= 0; i -= 1) {
      const { place, cx, cy, radius, stem, on, sx, sy, label } = drawn[i];
      const color = PIN_COLORS[place.layer] || "#2F6F62";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx, sy - stem);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.32)";
      ctx.shadowBlur = 6;
      ctx.shadowOffsetY = 2;
      ctx.beginPath();
      ctx.arc(cx, cy, radius + 2, 0, Math.PI * 2);
      ctx.fillStyle = on ? "#fffaf3" : "#f7f8f4";
      ctx.fill();
      ctx.restore();
      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy, radius * 0.32, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
      ctx.fill();
      if (!label) continue;
      const [x0, y0, x1, y1] = label;
      ctx.save();
      ctx.shadowColor = "rgba(0, 0, 0, 0.18)";
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = this.night ? "rgba(27, 36, 48, 0.92)" : "rgba(247, 244, 238, 0.94)";
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(x0, y0, x1 - x0, y1 - y0, 3) : ctx.rect(x0, y0, x1 - x0, y1 - y0);
      ctx.fill();
      ctx.restore();
      if (on) {
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
      ctx.font = "640 12.5px Outfit, sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = this.night ? "#eef1f4" : "#1f2a44";
      let text = place.name;
      while (text.length > 4 && ctx.measureText(text).width > x1 - x0 - 14) text = text.slice(0, -2);
      if (text !== place.name) text = `${text.trimEnd()}…`;
      ctx.fillText(text, x0 + 7, (y0 + y1) / 2 + 0.5);
    }
  }

  _bind() {
    const canvas = this.canvas;
    let last = null;
    const pointers = new Map();
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      pointers.set(event.pointerId, event);
      last = event;
      this.dragging = false;
      canvas.style.cursor = "grabbing";
    });
    canvas.addEventListener("pointermove", (event) => {
      pointers.set(event.pointerId, event);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const dist = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        if (this._pinch) this.zoomBy(dist / this._pinch);
        this._pinch = dist;
        return;
      }
      if (!last || !pointers.has(event.pointerId) || (event.buttons === 0 && event.pointerType === "mouse")) return;
      const dx = event.clientX - last.clientX;
      const dy = event.clientY - last.clientY;
      if (Math.hypot(dx, dy) > 2) this.dragging = true;
      this._pan(dx, dy);
      last = event;
    });
    const end = (event) => {
      pointers.delete(event.pointerId);
      this._pinch = null;
      canvas.style.cursor = "grab";
      if (!this.dragging && event.type === "pointerup") {
        const rect = canvas.getBoundingClientRect();
        this._pick(event.clientX - rect.left, event.clientY - rect.top);
      }
      last = pointers.size ? [...pointers.values()].at(-1) : null;
      this.dragging = false;
      this._shadowStale = true;
      this.dirty = true;
    };
    canvas.addEventListener("pointerup", end);
    canvas.addEventListener("pointercancel", end);
    canvas.addEventListener(
      "wheel",
      (event) => {
        event.preventDefault();
        const rect = canvas.getBoundingClientRect();
        this.zoomBy(event.deltaY < 0 ? 1.12 : 0.89, event.clientX - rect.left, event.clientY - rect.top);
      },
      { passive: false },
    );
  }

  _pan(dx, dy) {
    const right = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 0);
    const up = new THREE.Vector3().setFromMatrixColumn(this.camera.matrixWorld, 1);
    up.y = 0;
    if (up.lengthSq() < 1e-6) return;
    up.normalize();
    const k = BASEH / this.cam.zoom / this.H;
    const mx = -right.x * dx * k + (up.x * dy * k) / Math.sin(EL);
    const mz = -right.z * dx * k + (up.z * dy * k) / Math.sin(EL);
    this.cam.x += mx;
    this.cam.y -= mz;
    this._placeCam(false);
  }

  _pick(sx, sy) {
    let best = null;
    let bestDist = 16;
    for (const item of this._pinHits || []) {
      const label = item.label;
      if (label && sx >= label[0] && sx <= label[2] && sy >= label[1] && sy <= label[3]) {
        best = item.place;
        break;
      }
      const dist = Math.hypot(item.cx - sx, item.cy - sy) - item.radius;
      if (dist < bestDist) {
        best = item.place;
        bestDist = dist;
      }
    }
    this.onSelect(best ? best.id : null);
  }
}

function clipBand(poly, axis, start, end) {
  const inside = (point, limit, keepBelow) => (keepBelow ? point[axis] <= limit : point[axis] >= limit);
  const cut = (a, b, limit) => {
    const span = b[axis] - a[axis] || 1e-9;
    const t = (limit - a[axis]) / span;
    return axis === 0 ? [limit, a[1] + (b[1] - a[1]) * t] : [a[0] + (b[0] - a[0]) * t, limit];
  };
  let out = poly;
  for (const [limit, keepBelow] of [[start, false], [end, true]]) {
    if (out.length < 3) return [];
    const next = [];
    for (let i = 0; i < out.length; i += 1) {
      const a = out[i];
      const b = out[(i + 1) % out.length];
      const ina = inside(a, limit, keepBelow);
      const inb = inside(b, limit, keepBelow);
      if (ina && inb) next.push(b);
      else if (ina && !inb) next.push(cut(a, b, limit));
      else if (!ina && inb) {
        next.push(cut(a, b, limit));
        next.push(b);
      }
    }
    out = next;
  }
  return out;
}

function roundTreeGeometry() {
  const crown = new THREE.IcosahedronGeometry(2.5, 0);
  crown.scale(1, 1.12, 1);
  crown.translate(0, 4.8, 0);
  const trunk = new THREE.CylinderGeometry(0.32, 0.45, 2.5, 5, 1);
  trunk.translate(0, 1.25, 0);
  const foliage = crown.toNonIndexed();
  const stem = trunk.toNonIndexed();
  foliage.computeVertexNormals();
  stem.computeVertexNormals();
  const leaves = foliage.attributes.position.count;
  const bark = stem.attributes.position.count;
  const position = new Float32Array((leaves + bark) * 3);
  const normal = new Float32Array((leaves + bark) * 3);
  const color = new Float32Array((leaves + bark) * 3);
  position.set(foliage.attributes.position.array);
  position.set(stem.attributes.position.array, leaves * 3);
  normal.set(foliage.attributes.normal.array);
  normal.set(stem.attributes.normal.array, leaves * 3);
  for (let i = 0; i < leaves; i += 1) color.set([0.4, 0.54, 0.27], i * 3);
  for (let i = 0; i < bark; i += 1) color.set([0.42, 0.33, 0.25], (leaves + i) * 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(color, 3));
  crown.dispose();
  trunk.dispose();
  foliage.dispose();
  stem.dispose();
  return geometry;
}

function clipToRect(poly, x0, y0, x1, y1) {
  const planes = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0] || 1e-9)]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0] || 1e-9)]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1] || 1e-9), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1] || 1e-9), y1]],
  ];
  let out = poly;
  for (const [inside, hit] of planes) {
    if (out.length < 3) return [];
    const next = [];
    for (let i = 0; i < out.length; i += 1) {
      const a = out[i];
      const b = out[(i + 1) % out.length];
      const ina = inside(a);
      const inb = inside(b);
      if (ina && inb) next.push(b);
      else if (ina && !inb) next.push(hit(a, b));
      else if (!ina && inb) {
        next.push(hit(a, b));
        next.push(b);
      }
    }
    out = next;
  }
  return out;
}

// Keeps the part of poly on the side where sign * ((x - x0) - (y - y0)) >= 0: one of the two triangles of a terrain cell.
function clipDiagonal(poly, x0, y0, sign) {
  const f = (p) => sign * (p[0] - x0 - (p[1] - y0));
  const out = [];
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0 && fb >= 0) out.push(b);
    else if (fa >= 0 || fb >= 0) {
      const k = fa / (fa - fb);
      out.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
      if (fb >= 0) out.push(b);
    }
  }
  return out;
}

function ngon(x, y, radius, n, a0) {
  const ring = [];
  for (let i = 0; i < n; i += 1) {
    const t = a0 + (i * Math.PI * 2) / n;
    ring.push([x + Math.cos(t) * radius, y + Math.sin(t) * radius]);
  }
  return ring;
}

function semiDisc(x, y, radius, a0, a1, n) {
  const ring = [[x, y]];
  for (let i = 0; i <= n; i += 1) {
    const t = a0 + ((a1 - a0) * i) / n;
    ring.push([x + Math.cos(t) * radius, y + Math.sin(t) * radius]);
  }
  return ring;
}

function semiRing(x, y, r0, r1, a0, a1, n) {
  const ring = [];
  for (let i = 0; i <= n; i += 1) {
    const t = a0 + ((a1 - a0) * i) / n;
    ring.push([x + Math.cos(t) * r1, y + Math.sin(t) * r1]);
  }
  for (let i = n; i >= 0; i -= 1) {
    const t = a0 + ((a1 - a0) * i) / n;
    ring.push([x + Math.cos(t) * r0, y + Math.sin(t) * r0]);
  }
  return ring;
}

function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const yi = ring[i][1];
    const yj = ring[j][1];
    if ((yi > y) !== (yj > y)) {
      const xCross = ((ring[j][0] - ring[i][0]) * (y - yi)) / (yj - yi || 1e-9) + ring[i][0];
      if (x < xCross) inside = !inside;
    }
  }
  return inside;
}

// A footprint that is a (nearly) right-angled quad of house size: centre, angle and sides; null otherwise.
function rectOf(ring) {
  const n = ring.length === 5 && ring[0][0] === ring[4][0] && ring[0][1] === ring[4][1] ? 4 : ring.length;
  if (n !== 4) return null;
  const e0 = [ring[1][0] - ring[0][0], ring[1][1] - ring[0][1]];
  const e1 = [ring[2][0] - ring[1][0], ring[2][1] - ring[1][1]];
  const e2 = [ring[3][0] - ring[2][0], ring[3][1] - ring[2][1]];
  const w = Math.hypot(e0[0], e0[1]);
  const d = Math.hypot(e1[0], e1[1]);
  if (w < 3 || d < 3 || w > 30 || d > 30) return null;
  if (Math.abs(e0[0] * e1[0] + e0[1] * e1[1]) / (w * d) > 0.15) return null;
  if (Math.abs(Math.hypot(e2[0], e2[1]) - w) > w * 0.25) return null;
  return {
    cx: (ring[0][0] + ring[1][0] + ring[2][0] + ring[3][0]) / 4,
    cy: (ring[0][1] + ring[1][1] + ring[2][1] + ring[3][1]) / 4,
    angle: Math.atan2(e0[1], e0[0]),
    w,
    d,
  };
}

// Oriented bounding box of a polygon, aligned with its longest edge: centre, axes (c, s) and sides (L >= W).
function obbOf(ring) {
  let best = 0;
  let ang = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    const len = Math.hypot(bx - ax, by - ay);
    if (len > best) {
      best = len;
      ang = Math.atan2(by - ay, bx - ax);
    }
  }
  const fit = (a) => {
    const c = Math.cos(a);
    const s = Math.sin(a);
    let u0 = Infinity;
    let u1 = -Infinity;
    let v0 = Infinity;
    let v1 = -Infinity;
    for (const [x, y] of ring) {
      const u = x * c + y * s;
      const v = -x * s + y * c;
      u0 = Math.min(u0, u);
      u1 = Math.max(u1, u);
      v0 = Math.min(v0, v);
      v1 = Math.max(v1, v);
    }
    const cu = (u0 + u1) / 2;
    const cv = (v0 + v1) / 2;
    return { cx: cu * c - cv * s, cy: cu * s + cv * c, c, s, L: u1 - u0, W: v1 - v0 };
  };
  const frame = fit(ang);
  return frame.L >= frame.W ? frame : fit(ang + Math.PI / 2);
}

// Area of the polygon over that of its convex hull: 1 for a convex shape, lower the more concave it is.
function convexity(ring) {
  const pts = ring.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const build = (list) => {
    const hull = [];
    for (const p of list) {
      while (hull.length >= 2 && cross(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
      hull.push(p);
    }
    hull.pop();
    return hull;
  };
  const hull = build(pts).concat(build(pts.slice().reverse()));
  return hull.length < 3 ? 1 : ringArea(ring) / (ringArea(hull) || 1);
}

function ringArea(ring) {
  let area = 0;
  for (let i = 0; i < ring.length; i += 1) {
    const [ax, ay] = ring[i];
    const [bx, by] = ring[(i + 1) % ring.length];
    area += ax * by - bx * ay;
  }
  return Math.abs(area) / 2;
}

function centroid(ring) {
  let x = 0;
  let y = 0;
  for (const p of ring) {
    x += p[0];
    y += p[1];
  }
  return [x / ring.length, y / ring.length];
}
