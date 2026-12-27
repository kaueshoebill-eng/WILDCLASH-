/**
 * WILDCLASH — versão jogável standalone
 */
import * as THREE from './three.module.js';

function createNoise2D(seed = 42) {
  const perm = new Uint8Array(512);
  const p = new Uint8Array(256);
  let s = seed;
  for (let i = 0; i < 256; i++) { s = (s * 16807 + 7) % 2147483647; p[i] = i; }
  for (let i = 255; i > 0; i--) {
    s = (s * 16807 + 7) % 2147483647;
    const j = s % (i + 1);
    const t = p[i]; p[i] = p[j]; p[j] = t;
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const grad2 = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;
  return function noise2D(x, y) {
    const X = Math.floor(x) & 255, Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x), yf = y - Math.floor(y);
    const u = fade(xf), v = fade(yf);
    const aa = perm[X + perm[Y]] % 8, ab = perm[X + perm[Y + 1]] % 8;
    const ba = perm[X + 1 + perm[Y]] % 8, bb = perm[X + 1 + perm[Y + 1]] % 8;
    const x1 = lerp(grad2[aa][0]*xf + grad2[aa][1]*yf, grad2[ba][0]*(xf-1)+grad2[ba][1]*yf, u);
    const x2 = lerp(grad2[ab][0]*xf + grad2[ab][1]*(yf-1), grad2[bb][0]*(xf-1)+grad2[bb][1]*(yf-1), u);
    return lerp(x1, x2, v);
  };
}

const noiseH = createNoise2D(2026);
const noiseM = createNoise2D(2027);
const noiseT = createNoise2D(2028);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function hash2(x, y) {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

const BIOMES = {
  plains:   { label: 'Planicies', color: 0x6b9b4a, color2: 0x8bc34a, hScale: 0.25 },
  forest:   { label: 'Floresta', color: 0x2e7d32, color2: 0x1b5e20, hScale: 0.4 },
  mountain: { label: 'Montanhas', color: 0x6d4c41, color2: 0x5d4037, hScale: 1.0 },
  desert:   { label: 'Deserto', color: 0xd4a574, color2: 0xc9a06a, hScale: 0.3 },
  snow:     { label: 'Congelado', color: 0xe8eaf6, color2: 0xc5cae9, hScale: 0.7 },
  volcanic: { label: 'Vulcanico', color: 0x3e2723, color2: 0xbf360c, hScale: 0.85 },
  swamp:    { label: 'Pantano', color: 0x4a6350, color2: 0x33691e, hScale: 0.15 },
  lake:     { label: 'Lago', color: 0x1565c0, color2: 0x0277bd, hScale: 0.05 },
};
function pickBiome(temp, moist, h) {
  if (h > 0.72) { if (temp < 0.25) return 'snow'; if (temp > 0.85 && moist < 0.2) return 'volcanic'; return 'mountain'; }
  if (h < 0.18 && moist > 0.7) return 'lake';
  if (moist > 0.85 && temp > 0.4) return 'swamp';
  if (temp > 0.8 && moist < 0.25) return 'desert';
  if (temp < 0.2) return 'snow';
  if (moist > 0.55 && h < 0.55) return 'forest';
  return 'plains';
}
const WORLD_SIZE = 400, RES = 128, MAX_H = 70;
function sampleTerrain(x, z) {
  const nx = (x / WORLD_SIZE) * 2, nz = (z / WORLD_SIZE) * 2;
  let h = 0, amp = 1, freq = 1, maxA = 0;
  for (let i = 0; i < 5; i++) { h += noiseH(nx * freq * 1.2, nz * freq * 1.2) * amp; maxA += amp; amp *= 0.5; freq *= 2.1; }
  h = (h / maxA + 1) * 0.5;
  const moist = (noiseM(nx * 0.6, nz * 0.6) + 1) * 0.5;
  let temp = (noiseT(nx * 0.4, nz * 0.4) + 1) * 0.5;
  temp = clamp(temp - h * 0.45, 0, 1);
  const biome = pickBiome(temp, moist, h);
  const height = h * MAX_H * BIOMES[biome].hScale;
  const b = BIOMES[biome];
  const t = (noiseH(nx * 3 + 10, nz * 3 + 10) + 1) * 0.5;
  const c1 = b.color, c2 = b.color2;
  const r = Math.round(((c1 >> 16) & 255) + ((((c2 >> 16) & 255) - ((c1 >> 16) & 255)) * t * 0.6));
  const g = Math.round(((c1 >> 8) & 255) + ((((c2 >> 8) & 255) - ((c1 >> 8) & 255)) * t * 0.6));
  const bl = Math.round((c1 & 255) + (((c2 & 255) - (c1 & 255)) * t * 0.6));
  return { height, biome, color: (r << 16) | (g << 8) | bl };
}
function getHeight(x, z) { return sampleTerrain(x, z).height; }
function getBiome(x, z) { return sampleTerrain(x, z).biome; }

const TOOLS = {
  wood: { rank: 1, power: 1, label: 'Madeira' },
  stone: { rank: 2, power: 2, label: 'Pedra' },
  copper: { rank: 3, power: 3, label: 'Cobre' },
  iron: { rank: 4, power: 4, label: 'Ferro' },
};
const ITEMS = {
  wood: { label: 'Madeira', stack: 64, color: '#8d6e63', cat: 'resource' },
  stick: { label: 'Graveto', stack: 64, color: '#a1887f', cat: 'resource' },
  stone: { label: 'Pedra', stack: 64, color: '#9e9e9e', cat: 'resource' },
  coal: { label: 'Carvao', stack: 64, color: '#212121', cat: 'resource' },
  copper_ore: { label: 'Cobre', stack: 64, color: '#cb6d3a', cat: 'resource' },
  iron_ore: { label: 'Ferro', stack: 64, color: '#90a4ae', cat: 'resource' },
  gold_ore: { label: 'Ouro', stack: 64, color: '#ffd54f', cat: 'resource' },
  berry: { label: 'Fruta', stack: 32, color: '#e53935', cat: 'consumable', hunger: 12, heal: 2 },
  herb: { label: 'Erva', stack: 32, color: '#7cb342', cat: 'consumable', heal: 8 },
  raw_meat: { label: 'Carne Crua', stack: 16, color: '#c62828', cat: 'consumable', hunger: 8 },
  axe_wood: { label: 'Machado Madeira', stack: 1, color: '#8d6e63', cat: 'tool', tier: 'wood' },
  pickaxe_wood: { label: 'Picareta Madeira', stack: 1, color: '#8d6e63', cat: 'tool', tier: 'wood' },
  axe_stone: { label: 'Machado Pedra', stack: 1, color: '#78909c', cat: 'tool', tier: 'stone' },
  pickaxe_stone: { label: 'Picareta Pedra', stack: 1, color: '#78909c', cat: 'tool', tier: 'stone' },
  wall_wood: { label: 'Muro Madeira', stack: 32, color: '#6d4c41', cat: 'building' },
  foundation: { label: 'Fundacao', stack: 32, color: '#5d4037', cat: 'building' },
};
const RECIPES = [
  { id: 'sticks', label: 'Gravetos', out: 'stick', n: 4, cost: [['wood', 1]] },
  { id: 'axe_w', label: 'Machado Madeira', out: 'axe_wood', n: 1, cost: [['wood', 3], ['stick', 2]] },
  { id: 'pick_w', label: 'Picareta Madeira', out: 'pickaxe_wood', n: 1, cost: [['wood', 3], ['stick', 2]] },
  { id: 'axe_s', label: 'Machado Pedra', out: 'axe_stone', n: 1, cost: [['stone', 3], ['stick', 2]] },
  { id: 'pick_s', label: 'Picareta Pedra', out: 'pickaxe_stone', n: 1, cost: [['stone', 3], ['stick', 2]] },
  { id: 'wall', label: 'Muro Madeira', out: 'wall_wood', n: 2, cost: [['wood', 6]] },
  { id: 'found', label: 'Fundacao', out: 'foundation', n: 1, cost: [['wood', 4], ['stone', 2]] },
];
const RESOURCE_DEFS = {
  tree: { label: 'Arvore', req: 1, hp: 40, drops: [['wood', 3, 6], ['stick', 1, 3]], color: 0x2e7d32 },
  rock: { label: 'Pedra', req: 1, hp: 50, drops: [['stone', 2, 5]], color: 0x757575 },
  coal: { label: 'Carvao', req: 2, hp: 55, drops: [['coal', 2, 5]], color: 0x212121 },
  copper: { label: 'Cobre', req: 2, hp: 65, drops: [['copper_ore', 1, 4]], color: 0xcb6d3a },
  iron: { label: 'Ferro', req: 3, hp: 80, drops: [['iron_ore', 1, 3]], color: 0x90a4ae },
  gold: { label: 'Ouro', req: 4, hp: 90, drops: [['gold_ore', 1, 3]], color: 0xffd54f },
  bush: { label: 'Arbusto', req: 1, hp: 15, drops: [['berry', 1, 4]], color: 0xc62828 },
};
const BUILD_SPECS = {
  foundation: { label: 'Fundacao', cost: [['wood', 4], ['stone', 2]], size: [2, 0.3, 2], color: 0x5d4037 },
  wall_wood: { label: 'Muro', cost: [['wood', 6]], size: [2, 2.2, 0.25], color: 0x6d4c41 },
  tower: { label: 'Torre', cost: [['wood', 12], ['stone', 6]], size: [2, 4.5, 2], color: 0x4e342e },
};
const ANIMALS_SP = {
  rabbit: { label: 'Coelho', behavior: 'flee', hp: 15, speed: 7, flee: 10, aggro: 0, dmg: 0, loot: [['raw_meat', 1, 2]], color: 0xbcaaa4, scale: 0.45 },
  deer: { label: 'Cervo', behavior: 'flee', hp: 40, speed: 9, flee: 14, aggro: 0, dmg: 0, loot: [['raw_meat', 2, 5]], color: 0x8d6e63, scale: 1.0 },
  boar: { label: 'Javali', behavior: 'territorial', hp: 55, speed: 6.5, flee: 4, aggro: 9, dmg: 8, loot: [['raw_meat', 3, 6]], color: 0x4e342e, scale: 0.95 },
  wolf: { label: 'Lobo', behavior: 'territorial', hp: 45, speed: 8, flee: 3, aggro: 12, dmg: 12, loot: [['raw_meat', 2, 4]], color: 0x607d8b, scale: 0.9 },
};

function flash(text, ms = 2000) {
  const el = document.getElementById('msg');
  el.textContent = text; el.classList.add('show');
  clearTimeout(flash._t);
  flash._t = setTimeout(() => el.classList.remove('show'), ms);
}

const INV_SIZE = 24, HOTBAR = 8;
const inv = Array.from({ length: INV_SIZE }, () => ({ id: null, count: 0 }));
let hotIdx = 0, invOpen = false, toolTier = 'wood';
function countItem(id) { return inv.reduce((n, s) => (s.id === id ? n + s.count : n), 0); }
function addItem(id, count) {
  const def = ITEMS[id]; if (!def) return count;
  let left = count;
  if (def.stack > 1) {
    for (const s of inv) {
      if (s.id === id && s.count < def.stack) {
        const a = Math.min(def.stack - s.count, left); s.count += a; left -= a; if (left <= 0) break;
      }
    }
  }
  while (left > 0) {
    const empty = inv.find((s) => !s.id); if (!empty) break;
    const a = Math.min(def.stack, left); empty.id = id; empty.count = a; left -= a;
  }
  renderHotbar(); if (invOpen) renderInv(); equipHotbar(); return left;
}
function removeItem(id, count) {
  let need = count;
  for (let i = inv.length - 1; i >= 0 && need > 0; i--) {
    if (inv[i].id !== id) continue;
    const t = Math.min(inv[i].count, need); inv[i].count -= t; need -= t;
    if (inv[i].count <= 0) { inv[i].id = null; inv[i].count = 0; }
  }
  renderHotbar(); if (invOpen) renderInv(); equipHotbar(); return need === 0;
}
function equipHotbar() {
  const s = inv[hotIdx];
  if (s?.id && ITEMS[s.id]?.tier) toolTier = ITEMS[s.id].tier; else toolTier = 'wood';
}
function canCraft(r) { return r.cost.every(([id, n]) => countItem(id) >= n); }
function craft(r) {
  if (!canCraft(r)) { flash('Ingredientes insuficientes'); return; }
  for (const [id, n] of r.cost) removeItem(id, n);
  addItem(r.out, r.n); flash('Fabricou: ' + r.label);
}
function useSelected() {
  const s = inv[hotIdx]; if (!s?.id) return;
  const def = ITEMS[s.id]; if (def.cat !== 'consumable') return;
  if (def.heal) stats.hp = Math.min(stats.maxHp, stats.hp + def.heal);
  if (def.hunger) stats.hunger = Math.min(stats.maxHunger, stats.hunger + def.hunger);
  s.count--; if (s.count <= 0) { s.id = null; s.count = 0; }
  flash('Usou ' + def.label); renderHotbar(); updateBars();
}
function renderHotbar() {
  const el = document.getElementById('hotbar'); el.innerHTML = '';
  for (let i = 0; i < HOTBAR; i++) {
    const s = inv[i];
    const d = document.createElement('div');
    d.className = 'slot' + (i === hotIdx ? ' sel' : '');
    if (s.id) {
      const ico = document.createElement('div'); ico.className = 'ico'; ico.style.background = ITEMS[s.id]?.color || '#666'; d.appendChild(ico);
      if (s.count > 1) { const c = document.createElement('span'); c.className = 'cnt'; c.textContent = s.count; d.appendChild(c); }
      d.title = ITEMS[s.id]?.label || s.id;
    }
    d.onclick = () => { hotIdx = i; equipHotbar(); renderHotbar(); };
    el.appendChild(d);
  }
}
function renderInv() {
  const grid = document.getElementById('inv-grid'); grid.innerHTML = '';
  for (let i = 0; i < INV_SIZE; i++) {
    const s = inv[i]; const d = document.createElement('div'); d.className = 'slot';
    if (s.id) {
      const ico = document.createElement('div'); ico.className = 'ico'; ico.style.background = ITEMS[s.id]?.color || '#666'; d.appendChild(ico);
      if (s.count > 1) { const c = document.createElement('span'); c.className = 'cnt'; c.textContent = s.count; d.appendChild(c); }
    }
    grid.appendChild(d);
  }
  const list = document.getElementById('craft-list'); list.innerHTML = '';
  for (const r of RECIPES) {
    const row = document.createElement('div'); row.className = 'craft-row';
    const ings = r.cost.map(([id, n]) => n + ' ' + (ITEMS[id]?.label || id)).join(', ');
    row.innerHTML = '<span>' + r.label + ' <small style="opacity:.7">(' + ings + ')</small></span>';
    const btn = document.createElement('button'); btn.textContent = 'Criar'; btn.onclick = () => craft(r);
    row.appendChild(btn); list.appendChild(row);
  }
}

const stats = { hp: 100, maxHp: 100, hunger: 100, maxHunger: 100, stamina: 100, maxStamina: 100 };
const player = { pos: new THREE.Vector3(0, 30, 40), vel: new THREE.Vector3(), euler: new THREE.Euler(0, 0, 0, 'YXZ'), grounded: true, crouch: false, sprint: false };
const input = { f: 0, r: 0, jump: false, sprint: false, crouch: false, interact: false };
const keys = new Set();
function updateBars() {
  document.getElementById('bar-hp').style.width = (stats.hp / stats.maxHp * 100) + '%';
  document.getElementById('bar-hunger').style.width = (stats.hunger / stats.maxHunger * 100) + '%';
  document.getElementById('bar-sta').style.width = (stats.stamina / stats.maxStamina * 100) + '%';
}

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x87ceeb);
scene.fog = new THREE.FogExp2(0x87b0d0, 0.003);
const camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.15, 700);

const geo = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, RES - 1, RES - 1);
geo.rotateX(-Math.PI / 2);
const posAttr = geo.attributes.position;
const colors = new Float32Array(posAttr.count * 3);
for (let i = 0; i < posAttr.count; i++) {
  const x = posAttr.getX(i), z = posAttr.getZ(i);
  const s = sampleTerrain(x, z);
  posAttr.setY(i, s.height);
  colors[i * 3] = ((s.color >> 16) & 255) / 255;
  colors[i * 3 + 1] = ((s.color >> 8) & 255) / 255;
  colors[i * 3 + 2] = (s.color & 255) / 255;
}
geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
geo.computeVertexNormals();
const terrain = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
terrain.receiveShadow = true; scene.add(terrain);

const water = new THREE.Mesh(
  new THREE.PlaneGeometry(WORLD_SIZE * 1.1, WORLD_SIZE * 1.1),
  new THREE.MeshStandardMaterial({ color: 0x1565c0, transparent: true, opacity: 0.72, roughness: 0.15, metalness: 0.3 })
);
water.rotation.x = -Math.PI / 2; water.position.y = 4.2; scene.add(water);

const sun = new THREE.DirectionalLight(0xfff4e0, 1.4);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
sun.shadow.camera.near = 1; sun.shadow.camera.far = 400;
sun.shadow.camera.left = -120; sun.shadow.camera.right = 120;
sun.shadow.camera.top = 120; sun.shadow.camera.bottom = -120;
scene.add(sun); scene.add(sun.target);
const moon = new THREE.DirectionalLight(0xa0b8ff, 0.25); scene.add(moon);
scene.add(new THREE.AmbientLight(0x404860, 0.4));
scene.add(new THREE.HemisphereLight(0x87ceeb, 0x3d2b1f, 0.3));
let timeOfDay = 0.28; const DAY_LEN = 480;

const nodes = []; const nodeGroup = new THREE.Group(); scene.add(nodeGroup);
function makeTree(color) {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.28, 2.2, 6), new THREE.MeshStandardMaterial({ color: 0x5d4037 }));
  trunk.position.y = 1.1; trunk.castShadow = true; g.add(trunk);
  const leaves = new THREE.Mesh(new THREE.ConeGeometry(1.4, 2.8, 7), new THREE.MeshStandardMaterial({ color }));
  leaves.position.y = 3.2; leaves.castShadow = true; g.add(leaves); return g;
}
function makeRock(color, ore) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: ore ? 0.35 : 0.05 }));
  m.position.y = 0.4; m.castShadow = true; g.add(m); return g;
}
function makeBush(color) {
  const g = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.45, 6, 5), new THREE.MeshStandardMaterial({ color }));
  m.position.y = 0.35; m.castShadow = true; g.add(m); return g;
}
for (let i = 0; i < 70; i++) {
  const x = (hash2(i, 1) - 0.5) * WORLD_SIZE * 0.88, z = (hash2(i, 2) - 0.5) * WORLD_SIZE * 0.88;
  const b = getBiome(x, z); if (b === 'desert' || b === 'volcanic' || b === 'lake') continue;
  const y = getHeight(x, z); if (y < 5.5) continue;
  const mesh = makeTree(b === 'snow' ? 0x1b5e20 : 0x2e7d32);
  mesh.position.set(x, y, z); mesh.scale.setScalar(0.9 + hash2(x, z) * 0.4); nodeGroup.add(mesh);
  nodes.push({ def: 'tree', mesh, x, y, z, hp: 40, maxHp: 40, alive: true });
}
for (let i = 0; i < 40; i++) {
  const x = (hash2(i + 100, 3) - 0.5) * WORLD_SIZE * 0.85, z = (hash2(i + 100, 4) - 0.5) * WORLD_SIZE * 0.85;
  const y = getHeight(x, z); if (y < 5.5) continue;
  const mesh = makeRock(0x757575, false); mesh.position.set(x, y, z); nodeGroup.add(mesh);
  nodes.push({ def: 'rock', mesh, x, y, z, hp: 50, maxHp: 50, alive: true });
}
const ores = ['coal', 'copper', 'iron', 'gold'];
for (let i = 0; i < 50; i++) {
  const x = (hash2(i + 200, 5) - 0.5) * WORLD_SIZE * 0.8, z = (hash2(i + 200, 6) - 0.5) * WORLD_SIZE * 0.8;
  const y = getHeight(x, z); if (y < 8) continue;
  const oid = ores[Math.floor(hash2(i, 7) * ores.length)]; const def = RESOURCE_DEFS[oid];
  const mesh = makeRock(def.color, true); mesh.position.set(x, y, z); nodeGroup.add(mesh);
  nodes.push({ def: oid, mesh, x, y, z, hp: def.hp, maxHp: def.hp, alive: true });
}
for (let i = 0; i < 40; i++) {
  const x = (hash2(i + 300, 8) - 0.5) * WORLD_SIZE * 0.85, z = (hash2(i + 300, 9) - 0.5) * WORLD_SIZE * 0.85;
  const b = getBiome(x, z); if (b === 'desert' || b === 'snow' || b === 'volcanic') continue;
  const y = getHeight(x, z); if (y < 5.5) continue;
  const mesh = makeBush(0xc62828); mesh.position.set(x, y, z); nodeGroup.add(mesh);
  nodes.push({ def: 'bush', mesh, x, y, z, hp: 15, maxHp: 15, alive: true });
}

const animals = []; const animalGroup = new THREE.Group(); scene.add(animalGroup);
function makeAnimal(color, scale) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.35, 0.8), new THREE.MeshStandardMaterial({ color }));
  body.position.y = 0.35; body.castShadow = true; g.add(body);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), new THREE.MeshStandardMaterial({ color }));
  head.position.set(0, 0.5, 0.45); g.add(head); g.scale.setScalar(scale); return g;
}
(function () {
  const ids = Object.keys(ANIMALS_SP);
  for (let i = 0; i < 40; i++) {
    const x = (hash2(i, 30) - 0.5) * WORLD_SIZE * 0.85, z = (hash2(i, 31) - 0.5) * WORLD_SIZE * 0.85;
    const b = getBiome(x, z); if (b === 'lake' || b === 'volcanic') continue;
    let sid = ids[Math.floor(hash2(i, 32) * ids.length)];
    if (b === 'snow') sid = hash2(i, 33) > 0.5 ? 'wolf' : 'deer';
    if (b === 'forest') sid = hash2(i, 34) > 0.5 ? 'boar' : 'deer';
    const sp = ANIMALS_SP[sid]; const y = getHeight(x, z); if (y < 5.5) continue;
    const mesh = makeAnimal(sp.color, sp.scale); mesh.position.set(x, y, z); animalGroup.add(mesh);
    animals.push({ sid, mesh, x, y, z, hp: sp.hp, maxHp: sp.hp, state: 'idle', homeX: x, homeZ: z, cd: 0, alive: true });
  }
})();

const buildings = []; const buildGroup = new THREE.Group(); scene.add(buildGroup);
let buildMode = false, buildSpec = 'foundation', ghost = null, ghostRot = 0;
function makeBuildMesh(spec, isGhost) {
  const [sx, sy, sz] = BUILD_SPECS[spec].size;
  const mat = new THREE.MeshStandardMaterial({ color: BUILD_SPECS[spec].color, transparent: !!isGhost, opacity: isGhost ? 0.45 : 1, roughness: 0.8 });
  const m = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), mat); m.position.y = sy / 2; m.castShadow = !isGhost;
  const g = new THREE.Group(); g.add(m); return g;
}

const rainCount = 2500; const rainPos = new Float32Array(rainCount * 3);
for (let i = 0; i < rainCount; i++) {
  rainPos[i * 3] = (Math.random() - 0.5) * 120; rainPos[i * 3 + 1] = Math.random() * 60 + 5; rainPos[i * 3 + 2] = (Math.random() - 0.5) * 120;
}
const rainGeo = new THREE.BufferGeometry(); rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
const rain = new THREE.Points(rainGeo, new THREE.PointsMaterial({ color: 0xaaddff, size: 0.2, transparent: true, opacity: 0.5, depthWrite: false }));
rain.visible = false; rain.frustumCulled = false; scene.add(rain);
let weather = 'clear', weatherTimer = 0;

player.pos.y = getHeight(player.pos.x, player.pos.z) + 0.1;
camera.position.copy(player.pos); camera.position.y += 1.7;
addItem('wood', 16); addItem('stick', 8); addItem('berry', 6); addItem('stone', 8); addItem('axe_wood', 1); addItem('pickaxe_wood', 1);
renderHotbar();

let pointerLocked = false;
renderer.domElement.addEventListener('click', () => { if (!invOpen) renderer.domElement.requestPointerLock(); });
document.addEventListener('pointerlockchange', () => { pointerLocked = document.pointerLockElement === renderer.domElement; });
document.addEventListener('mousemove', (e) => {
  if (!pointerLocked) return;
  player.euler.y -= e.movementX * 0.002; player.euler.x -= e.movementY * 0.002;
  player.euler.x = clamp(player.euler.x, -1.4, 1.4);
});
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Tab' || e.code === 'KeyI') {
    e.preventDefault(); invOpen = !invOpen;
    document.getElementById('inv-panel').classList.toggle('open', invOpen);
    if (invOpen) { document.exitPointerLock(); renderInv(); }
  }
  if (e.code === 'KeyF') useSelected();
  if (e.code === 'KeyB') {
    buildMode = !buildMode;
    if (buildMode) {
      if (ghost) scene.remove(ghost); ghost = makeBuildMesh(buildSpec, true); scene.add(ghost);
      flash('Construcao ON — E coloca · R gira · Q remove · B sai');
    } else { if (ghost) { scene.remove(ghost); ghost = null; } flash('Construcao OFF'); }
  }
  if (e.code === 'KeyR' && buildMode) ghostRot += Math.PI / 2;
  if (e.code === 'KeyQ' && buildMode) tryRemoveBuild();
  if (e.code === 'KeyE') input.interact = true;
  const d = e.code.match(/^Digit([1-8])$/);
  if (d) { hotIdx = parseInt(d[1], 10) - 1; equipHotbar(); renderHotbar(); }
  if (e.code === 'F1') { renderer.setPixelRatio(1); renderer.shadowMap.enabled = false; flash('Graficos: Baixo'); }
  if (e.code === 'F2') { renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); renderer.shadowMap.enabled = true; flash('Graficos: Medio'); }
  if (e.code === 'F3') { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.shadowMap.enabled = true; flash('Graficos: Alto'); }
  if (e.code === 'Digit1' && buildMode) { buildSpec = 'foundation'; if (ghost) { scene.remove(ghost); ghost = makeBuildMesh(buildSpec, true); scene.add(ghost); } }
  if (e.code === 'Digit2' && buildMode) { buildSpec = 'wall_wood'; if (ghost) { scene.remove(ghost); ghost = makeBuildMesh(buildSpec, true); scene.add(ghost); } }
  if (e.code === 'Digit3' && buildMode) { buildSpec = 'tower'; if (ghost) { scene.remove(ghost); ghost = makeBuildMesh(buildSpec, true); scene.add(ghost); } }
});
window.addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'KeyE') input.interact = false; });
window.addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

(function setupMobile() {
  const joy = document.getElementById('joy'), knob = document.getElementById('knob');
  let tid = null, ox = 0, oy = 0, maxR = 48;
  joy.addEventListener('touchstart', (e) => {
    e.preventDefault(); const t = e.changedTouches[0]; tid = t.identifier;
    const r = joy.getBoundingClientRect(); ox = r.left + r.width / 2; oy = r.top + r.height / 2;
  }, { passive: false });
  joy.addEventListener('touchmove', (e) => {
    e.preventDefault();
    for (const t of e.changedTouches) {
      if (t.identifier !== tid) continue;
      let dx = t.clientX - ox, dy = t.clientY - oy; const len = Math.hypot(dx, dy);
      if (len > maxR) { dx = dx / len * maxR; dy = dy / len * maxR; }
      knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      input.f = -dy / maxR; input.r = dx / maxR;
    }
  }, { passive: false });
  const end = (e) => { for (const t of e.changedTouches) { if (t.identifier === tid) { tid = null; knob.style.transform = 'translate(0,0)'; input.f = 0; input.r = 0; } } };
  joy.addEventListener('touchend', end); joy.addEventListener('touchcancel', end);
  document.querySelectorAll('.abtn').forEach((btn) => {
    const a = btn.dataset.a;
    const down = (e) => { e.preventDefault(); btn.classList.add('on'); input[a] = true; };
    const up = (e) => { e.preventDefault(); btn.classList.remove('on'); input[a] = false; };
    btn.addEventListener('touchstart', down, { passive: false });
    btn.addEventListener('touchend', up); btn.addEventListener('touchcancel', up);
  });
})();

function tryInteract() {
  if (buildMode) { tryPlaceBuild(); return; }
  const yaw = player.euler.y; const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  let best = null, bestD = 4;
  for (const n of nodes) {
    if (!n.alive) continue;
    const dx = n.x - player.pos.x, dz = n.z - player.pos.z; const d = Math.hypot(dx, dz);
    if (d > bestD) continue; if ((dx * fx + dz * fz) / (d || 1) < 0.4) continue;
    best = n; bestD = d;
  }
  if (best) {
    const def = RESOURCE_DEFS[best.def]; const tier = TOOLS[toolTier] || TOOLS.wood;
    if (tier.rank < def.req) { flash('Precisa tier ' + def.req + '+ (tem ' + tier.label + ')'); return; }
    const dmg = 8 + tier.power * 4; best.hp -= dmg;
    flash(def.label + ' -' + dmg + ' HP (' + Math.max(0, best.hp | 0) + '/' + best.maxHp + ')', 900);
    best.mesh.scale.multiplyScalar(0.97);
    if (best.hp <= 0) {
      best.alive = false; best.mesh.visible = false;
      for (const [id, mn, mx] of def.drops) addItem(id, mn + Math.floor(Math.random() * (mx - mn + 1)));
      flash('Coletou de ' + def.label);
      setTimeout(() => { best.alive = true; best.hp = best.maxHp; best.mesh.visible = true; best.mesh.scale.setScalar(1); }, 60000);
    }
    return;
  }
  let ab = null; bestD = 3.5;
  for (const a of animals) {
    if (!a.alive) continue;
    const dx = a.x - player.pos.x, dz = a.z - player.pos.z; const d = Math.hypot(dx, dz);
    if (d > bestD) continue; if ((dx * fx + dz * fz) / (d || 1) < 0.4) continue;
    ab = a; bestD = d;
  }
  if (ab) {
    const sp = ANIMALS_SP[ab.sid]; ab.hp -= 12; flash(sp.label + ' -12 HP', 800);
    if (ab.hp <= 0) {
      ab.alive = false; ab.mesh.visible = false;
      for (const [id, mn, mx] of sp.loot) addItem(id, mn + Math.floor(Math.random() * (mx - mn + 1)));
      flash('Cacou ' + sp.label);
      setTimeout(() => {
        ab.alive = true; ab.hp = ab.maxHp; ab.state = 'idle';
        ab.x = ab.homeX; ab.z = ab.homeZ; ab.y = getHeight(ab.x, ab.z);
        ab.mesh.position.set(ab.x, ab.y, ab.z); ab.mesh.visible = true;
      }, 45000);
    } else ab.state = sp.behavior === 'territorial' ? 'aggro' : 'flee';
  }
}
function tryPlaceBuild() {
  if (!ghost) return; const spec = BUILD_SPECS[buildSpec];
  for (const [id, n] of spec.cost) { if (countItem(id) < n) { flash('Falta ' + (ITEMS[id]?.label || id)); return; } }
  for (const b of buildings) { if (Math.hypot(b.x - ghost.position.x, b.z - ghost.position.z) < 1.2) { flash('Espaco ocupado'); return; } }
  for (const [id, n] of spec.cost) removeItem(id, n);
  const mesh = makeBuildMesh(buildSpec, false); mesh.position.copy(ghost.position); mesh.rotation.y = ghostRot; buildGroup.add(mesh);
  buildings.push({ spec: buildSpec, mesh, x: mesh.position.x, y: mesh.position.y, z: mesh.position.z });
  flash('Construido: ' + spec.label);
}
function tryRemoveBuild() {
  const yaw = player.euler.y; const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
  const tx = player.pos.x + fx * 3.5, tz = player.pos.z + fz * 3.5;
  let best = null, bestD = 2.5;
  for (const b of buildings) { const d = Math.hypot(b.x - tx, b.z - tz); if (d < bestD) { best = b; bestD = d; } }
  if (!best) { flash('Nada proximo'); return; }
  const spec = BUILD_SPECS[best.spec];
  for (const [id, n] of spec.cost) addItem(id, Math.max(1, Math.floor(n * 0.5)));
  buildGroup.remove(best.mesh); buildings.splice(buildings.indexOf(best), 1);
  flash('Removido: ' + spec.label);
}

const clock = new THREE.Clock();
const GRAVITY = -28, JUMP = 11, WALK = 6.5, SPRINT = 11.5, CROUCH = 3.2;

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  timeOfDay = (timeOfDay + dt / DAY_LEN) % 1;
  const angle = timeOfDay * Math.PI * 2 - Math.PI / 2;
  sun.position.set(Math.cos(angle) * 250, Math.sin(angle) * 250, Math.sin(angle * 0.5) * 60);
  sun.target.position.set(0, 0, 0); moon.position.copy(sun.position).multiplyScalar(-0.5);
  const dayF = clamp(Math.sin(angle), 0, 1); sun.intensity = dayF * 1.5; moon.intensity = (1 - dayF) * 0.35 + 0.05;
  if (timeOfDay < 0.2 || timeOfDay > 0.8) { scene.background.setRGB(0.02, 0.03, 0.08); scene.fog.color.setRGB(0.03, 0.04, 0.09); }
  else if (timeOfDay < 0.3) { scene.background.setRGB(0.7, 0.4, 0.25); scene.fog.color.setRGB(0.8, 0.45, 0.3); }
  else if (timeOfDay < 0.7) { scene.background.setRGB(0.45, 0.7, 0.95); scene.fog.color.setRGB(0.55, 0.72, 0.88); }
  else { scene.background.setRGB(0.6, 0.3, 0.2); scene.fog.color.setRGB(0.7, 0.35, 0.25); }

  weatherTimer += dt;
  if (weatherTimer > 45) { weatherTimer = 0; const r = Math.random(); weather = r < 0.5 ? 'clear' : r < 0.75 ? 'cloudy' : r < 0.92 ? 'rain' : 'storm'; }
  rain.visible = weather === 'rain' || weather === 'storm';
  if (rain.visible) {
    rain.position.set(player.pos.x, 0, player.pos.z);
    const arr = rain.geometry.attributes.position.array;
    for (let i = 0; i < rainCount; i++) {
      arr[i * 3 + 1] -= (20 + (i % 10)) * dt;
      if (arr[i * 3 + 1] < 0) { arr[i * 3 + 1] = 50 + Math.random() * 30; arr[i * 3] = (Math.random() - 0.5) * 120; arr[i * 3 + 2] = (Math.random() - 0.5) * 120; }
    }
    rain.geometry.attributes.position.needsUpdate = true;
    scene.fog.density = weather === 'storm' ? 0.008 : 0.005;
  } else scene.fog.density = weather === 'cloudy' ? 0.004 : 0.003;
  water.position.y = 4.2 + Math.sin(performance.now() * 0.0003) * 0.12;

  let f = input.f, r = input.r;
  if (keys.has('KeyW') || keys.has('ArrowUp')) f += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) f -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) r += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) r -= 1;
  f = clamp(f, -1, 1); r = clamp(r, -1, 1);
  const jump = input.jump || keys.has('Space');
  const sprint = input.sprint || keys.has('ShiftLeft') || keys.has('ShiftRight');
  const crouch = input.crouch || keys.has('KeyC') || keys.has('ControlLeft');
  player.crouch = crouch && player.grounded;
  player.sprint = sprint && !player.crouch && stats.stamina > 5;
  if (player.sprint && (Math.abs(f) > 0.1 || Math.abs(r) > 0.1)) {
    stats.stamina = Math.max(0, stats.stamina - 18 * dt); if (stats.stamina <= 0) player.sprint = false;
  } else stats.stamina = Math.min(stats.maxStamina, stats.stamina + 12 * dt);
  stats.hunger = Math.max(0, stats.hunger - 0.3 * dt);
  if (stats.hunger <= 0) stats.hp = Math.max(0, stats.hp - 2 * dt);
  let speed = WALK; if (player.crouch) speed = CROUCH; else if (player.sprint) speed = SPRINT;
  const yaw = player.euler.y;
  const fxx = -Math.sin(yaw), fzz = -Math.cos(yaw), rxx = Math.cos(yaw), rzz = -Math.sin(yaw);
  const tx = (fxx * f + rxx * r) * speed, tz = (fzz * f + rzz * r) * speed;
  const accel = player.grounded ? 40 : 12;
  player.vel.x += clamp(tx - player.vel.x, -accel * dt, accel * dt);
  player.vel.z += clamp(tz - player.vel.z, -accel * dt, accel * dt);
  if (jump && player.grounded && !player.crouch) { player.vel.y = JUMP; player.grounded = false; }
  player.vel.y += GRAVITY * dt;
  player.pos.x += player.vel.x * dt; player.pos.z += player.vel.z * dt; player.pos.y += player.vel.y * dt;
  const ground = getHeight(player.pos.x, player.pos.z);
  if (player.pos.y <= ground) { player.pos.y = ground; player.vel.y = 0; player.grounded = true; } else player.grounded = false;
  const eye = player.crouch ? 1.1 : 1.7;
  camera.position.set(player.pos.x, player.pos.y + eye, player.pos.z);
  camera.quaternion.setFromEuler(player.euler);
  if (input.interact) { tryInteract(); input.interact = false; }
  if (buildMode && ghost) {
    const dist = 3.5; let gx = player.pos.x + fxx * dist, gz = player.pos.z + fzz * dist;
    gx = Math.round(gx / 2) * 2; gz = Math.round(gz / 2) * 2;
    ghost.position.set(gx, getHeight(gx, gz), gz); ghost.rotation.y = ghostRot;
  }
  for (const a of animals) {
    if (!a.alive) continue;
    const dx = a.x - player.pos.x, dz = a.z - player.pos.z; const dist = Math.hypot(dx, dz);
    if (dist > 80) continue;
    const sp = ANIMALS_SP[a.sid]; a.cd = Math.max(0, a.cd - dt);
    if (a.state === 'idle' || a.state === 'patrol') {
      if (sp.behavior === 'flee' && dist < sp.flee) a.state = 'flee';
      if (sp.behavior === 'territorial' && dist < sp.aggro) a.state = 'aggro';
      if (a.state === 'idle' && Math.random() < 0.008) a.state = 'patrol';
    }
    let vx = 0, vz = 0;
    if (a.state === 'flee') {
      const len = dist || 1; vx = (dx / len) * sp.speed; vz = (dz / len) * sp.speed;
      if (dist > sp.flee * 1.8) a.state = 'idle';
    } else if (a.state === 'aggro') {
      const len = dist || 1; vx = (-dx / len) * sp.speed * 0.9; vz = (-dz / len) * sp.speed * 0.9;
      if (dist < 2.2 && a.cd <= 0) { stats.hp = Math.max(0, stats.hp - sp.dmg); flash('Ataque de ' + sp.label + '! -' + sp.dmg, 1000); a.cd = 1.2; }
      if (dist > sp.aggro * 1.5) a.state = 'idle';
    } else if (a.state === 'patrol') {
      const ang = hash2(a.x + performance.now() * 0.0001, a.z) * Math.PI * 2;
      vx = Math.cos(ang) * sp.speed * 0.35; vz = Math.sin(ang) * sp.speed * 0.35;
      if (Math.random() < 0.004) a.state = 'idle';
    }
    if (vx || vz) {
      a.x += vx * dt; a.z += vz * dt; a.y = getHeight(a.x, a.z);
      a.mesh.position.set(a.x, a.y, a.z); a.mesh.rotation.y = Math.atan2(vx, vz);
    }
  }
  const biome = getBiome(player.pos.x, player.pos.z);
  document.getElementById('hud-info').innerHTML =
    '<strong>WILDCLASH</strong><br/>Bioma: <strong>' + BIOMES[biome].label + '</strong><br/>' +
    (timeOfDay * 24).toFixed(1) + 'h · ' + weather + '<br/>' +
    player.pos.x.toFixed(0) + ', ' + player.pos.y.toFixed(0) + ', ' + player.pos.z.toFixed(0) + ' · ' + (TOOLS[toolTier] || TOOLS.wood).label;
  updateBars();
  renderer.render(scene, camera);
}
document.getElementById('boot').classList.add('hidden');
animate();
console.log('%cWILDCLASH pronto!', 'color:#81c784;font-weight:bold;font-size:14px');
