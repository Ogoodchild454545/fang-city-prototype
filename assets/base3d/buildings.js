import * as THREE from 'three';
import { OBSTACLES, obstacleWorldCenter, buildStarterCamp } from './obstacles.js?v=salvage-20270101';
import { loadKitAsset } from '../kit/kit.js?v=salvage-20270101';
import { createImpactFX } from './building-fx.js?v=camp-fx-20261231';
import { createBuildingAudio } from './building-audio.js?v=trail-20261231';
import { createInventoryPanel, createSalvagePanel, ensureInventoryStyles, sanitizeInventory, formatCapacity } from './inventory.js?v=salvage-20270101';
import { createBuildingNeighbours } from './building-neighbours.js?v=trail-20261231';

// Data-driven buildings. Later HQ levels and a town centre slot into levels[].
export const BUILDINGS = {
  camp: {
    id: 'camp',
    name: 'Camp',
    role: 'hq',
    footprint: [4, 4],
    onComplete: {
      connections: [{ target: 'rook-arrival', type: 'path', width: 1.35 }],
      props: 2,
    },
    levels: [
      { level: 1, name: 'Camp (Level 1)', model: 'starter-camp', buildTime: 10, capacity: { cash: 1000, items: 20 } },
      { level: 2, name: 'Camp (Level 2)', model: null, buildTime: 30, comingSoon: true },
      { level: 3, name: 'Town Centre', model: null, buildTime: 60, comingSoon: true },
    ],
  },
  stash: {
    id: 'stash',
    name: 'Supply Stack',
    role: 'storage',
    // Cash and item slots only. Rep and Ice are not stored in the stash.
    stores: ['cash', 'raw', 'crafted'],
    footprint: [5, 2],
    levels: [
      { level: 1, name: 'Supply Stack (Level 1)', model: 'supply-stack', buildTime: 6, capacity: { cash: 5000, items: 100 } },
      { level: 2, name: 'Shipping Container', model: null, buildTime: 20, comingSoon: true, capacity: { cash: 25000, items: 300 } },
      { level: 3, name: 'Storage Building', model: null, buildTime: 40, comingSoon: true, capacity: { cash: 100000, items: 800 } },
    ],
  },
  // Salvage Bench line: level 1 is placeable from the Build menu.
  salvageBench: {
    id: 'salvageBench',
    name: 'Salvage Bench',
    role: 'crafting',
    footprint: [3, 3],
    levels: [
      { level: 1, name: 'Salvage Bench (Level 1)', model: 'salvage-bench', buildTime: 8 },
      { level: 2, name: 'Workshop', model: null, buildTime: 30, comingSoon: true },
      { level: 3, name: 'Factory', model: null, buildTime: 60, comingSoon: true },
    ],
  },
  washingLine: {
    id: 'washingLine',
    name: 'Washing Line',
    role: 'clothing',
    reserved: true,
    footprint: [3, 3],
    levels: [
      { level: 1, name: 'Washing Line (Level 1)', model: null, buildTime: 8, comingSoon: true },
      { level: 2, name: 'Tailor', model: null, buildTime: 30, comingSoon: true },
    ],
  },
  trainingDummy: {
    id: 'trainingDummy',
    name: 'Training Dummy',
    role: 'training',
    reserved: true,
    footprint: [3, 3],
    levels: [
      { level: 1, name: 'Training Dummy (Level 1)', model: null, buildTime: 8, comingSoon: true },
      { level: 2, name: 'Sparring Ring', model: null, buildTime: 30, comingSoon: true },
      { level: 3, name: 'Boxing Gym', model: null, buildTime: 60, comingSoon: true },
    ],
  },
};

// The camp provides basic storage until a stash has been completed.
export function activeStorageCapacity(campLevel, stashLevel) {
  if (stashLevel) return levelDef('stash', stashLevel).capacity;
  return levelDef('camp', campLevel).capacity || BUILDINGS.camp.levels[0].capacity;
}

// Footprint rule: every upgradeable building reserves its FINAL upgrade footprint
// from level 1 (camp/HQ 4x4 -> town centre, supply stack 5x2 -> shipping container
// -> storage building, salvage bench 3x3 -> workshop, washing line 3x3 -> tailor,
// training dummy 3x3 -> sparring ring -> boxing gym). The footprint belongs to the
// building line, never to a level, so it cannot change between levels. Level 1 art
// must fill and dress its whole reserved footprint (ground pallets, mud, markings).
for (const line of Object.values(BUILDINGS)) {
  if (!Array.isArray(line.footprint) || line.footprint.length !== 2) {
    throw new Error('Building line ' + line.id + ' must define a footprint');
  }
  for (const lv of line.levels) {
    if (Object.prototype.hasOwnProperty.call(lv, 'footprint')) {
      throw new Error('Building line ' + line.id + ' level ' + lv.level + ' must not override the line footprint');
    }
  }
}

const SAVE_KEY = 'fang-city-starting-map-buildings-v1';
const YARD = { minX: -19, maxX: 19, minZ: -19, maxZ: 15.5 };
const TILE = 1;

function levelDef(type, level) {
  const b = BUILDINGS[type];
  return b.levels.find((l) => l.level === level) || b.levels[0];
}

function obstacleRects() {
  const rects = [];
  for (let i = 0; i < OBSTACLES.length; i++) {
    const o = OBSTACLES[i];
    const c = obstacleWorldCenter(o);
    rects.push({
      minX: c.x - o.w * 0.5,
      maxX: c.x + o.w * 0.5,
      minZ: c.z - o.h * 0.5,
      maxZ: c.z + o.h * 0.5,
    });
  }
  return rects;
}

function overlaps(a, b) {
  return a.minX < b.maxX - 0.001 && a.maxX > b.minX + 0.001 && a.minZ < b.maxZ - 0.001 && a.maxZ > b.minZ + 0.001;
}

const TIMER_LABELS = Array.from({ length: 121 }, (_, i) => i + 's');

export async function createBuildingSystem(opts) {
  const { scene, camera, canvas, sharedUniforms, getTerrainHeight, waterY, renderer } = opts;
  const params = new URLSearchParams(location.search);
  if (params.get('reset') === '1') {
    try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
  }

  const camp = await buildStarterCamp({ sharedUniforms, getTerrainHeight, waterY });
  camp.root.visible = false;
  camp.root.traverse((o) => { o.matrixAutoUpdate = true; });
  scene.add(camp.root);

  const ghostTime = { value: 0 };
  const blockers = obstacleRects();
  const def = BUILDINGS.camp;
  const fw = def.footprint[0];
  const fh = def.footprint[1];
  // Stash line footprint comes from the building line (5x2, same as a shipping container).
  const sw = BUILDINGS.stash.footprint[0];
  const sh = BUILDINGS.stash.footprint[1];
  // Salvage bench line footprint (3x3, reserved for the Workshop and Factory).
  const bw = BUILDINGS.salvageBench.footprint[0];
  const bh = BUILDINGS.salvageBench.footprint[1];

  // Footprint overlay: one instanced mesh, 16 tiles.
  const tileGeo = new THREE.PlaneGeometry(0.98, 0.98);
  tileGeo.rotateX(-Math.PI * 0.5);
  const tileMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 1,
    depthWrite: false,
    toneMapped: false,
  });
  tileMat.onBeforeCompile = (shader) => {
    shader.uniforms.uGhostTime = ghostTime;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vTileUv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvTileUv = vec2(position.x, position.z) / 0.98 + 0.5;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vTileUv;\nuniform float uGhostTime;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' +
        'vec2 tileEdge = min(vTileUv, 1.0 - vTileUv);\n' +
        'float edgeDist = min(tileEdge.x, tileEdge.y);\n' +
        'float edgeAA = max(fwidth(edgeDist), 0.001);\n' +
        'float tileLine = 1.0 - smoothstep(0.055, 0.055 + edgeAA, edgeDist);\n' +
        'diffuseColor.rgb = mix(diffuseColor.rgb, min(diffuseColor.rgb * 1.65 + vec3(0.04), vec3(1.0)), tileLine);\n' +
        'diffuseColor.a = mix(0.20 + 0.035 * sin(uGhostTime * 3.2), 1.0, tileLine);');
  };
  tileMat.customProgramCacheKey = () => 'building-footprint-outline-v1';
  const overlay = new THREE.InstancedMesh(tileGeo, tileMat, fw * fh);
  overlay.name = 'build_footprint';
  overlay.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  overlay.frustumCulled = false;
  overlay.renderOrder = 4;
  overlay.visible = false;
  overlay.raycast = () => {};
  const green = new THREE.Color('#3fbf62');
  const red = new THREE.Color('#d6453d');
  overlay.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(fw * fh * 3), 3);
  scene.add(overlay);

  const dummy = new THREE.Object3D();
  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const hit = new THREE.Vector3();
  const proj = new THREE.Vector3();

  // Timber scaffold for construction.
  const scaffold = new THREE.Group();
  scaffold.name = 'camp_scaffold';
  scaffold.visible = false;
  const wood = new THREE.MeshStandardMaterial({ color: '#8a6840', roughness: 0.92, metalness: 0 });
  const postGeo = new THREE.BoxGeometry(0.09, 1.7, 0.09);
  const beamGeoX = new THREE.BoxGeometry(fw * 0.92, 0.08, 0.08);
  const beamGeoZ = new THREE.BoxGeometry(0.08, 0.08, fh * 0.92);
  const corners = [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]];
  for (let i = 0; i < corners.length; i++) {
    const p = new THREE.Mesh(postGeo, wood);
    p.position.set(corners[i][0], 0.85, corners[i][1]);
    p.castShadow = true;
    scaffold.add(p);
  }
  for (const y of [0.55, 1.45]) {
    const bx1 = new THREE.Mesh(beamGeoX, wood);
    bx1.position.set(0, y, -1.7);
    const bx2 = new THREE.Mesh(beamGeoX, wood);
    bx2.position.set(0, y, 1.7);
    const bz1 = new THREE.Mesh(beamGeoZ, wood);
    bz1.position.set(-1.7, y, 0);
    const bz2 = new THREE.Mesh(beamGeoZ, wood);
    bz2.position.set(1.7, y, 0);
    scaffold.add(bx1, bx2, bz1, bz2);
  }
  scene.add(scaffold);

  const impactFX = createImpactFX(scene);
  const groundImpact = sharedUniforms.uBuildImpact || null;

  const ghostColor = { value: new THREE.Color('#3fbf62') };
  const ghostMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    uniforms: { uGhostColor: ghostColor, uGhostTime: ghostTime },
    vertexShader: [
      'varying vec3 vGhostNormal;',
      'void main() {',
      '  vGhostNormal = normalize(mat3(modelMatrix) * normal);',
      '  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
      '}'
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 uGhostColor;',
      'uniform float uGhostTime;',
      'varying vec3 vGhostNormal;',
      'void main() {',
      '  vec3 n = normalize(vGhostNormal);',
      '  float shade = 0.86 + 0.14 * abs(n.y) + 0.10 * max(n.x, n.z);',
      '  float pulse = 0.5 + 0.5 * sin(uGhostTime * 3.2);',
      '  gl_FragColor = vec4(uGhostColor * shade * (0.96 + 0.08 * pulse), 0.66 + 0.08 * pulse);',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n')
  });

  const storedMats = [];
  const storedMeshes = [];
  camp.root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    storedMeshes.push({ mesh: o, material: o.material, castShadow: o.castShadow });
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) {
      storedMats.push({ mat, transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite });
    }
  });

  // -1 unset, 0 finished, 1 placement ghost, 2 construction.
  let look = -1;
  function setGhostLook(on, opacity, placement = false) {
    const next = !on ? 0 : placement ? 1 : 2;
    if (next === look) return;
    look = next;
    for (let i = 0; i < storedMeshes.length; i++) {
      const m = storedMeshes[i];
      m.mesh.material = placement && on ? ghostMat : m.material;
      m.mesh.castShadow = next === 0 ? m.castShadow : false;
    }
    for (let i = 0; i < storedMats.length; i++) {
      const st = storedMats[i];
      const construction = next === 2 && !st.mat.name.startsWith('FX_Smoke');
      if (construction) {
        st.mat.transparent = true;
        st.mat.opacity = opacity;
        st.mat.depthWrite = false;
      } else {
        st.mat.transparent = st.transparent;
        if (!st.mat.name.startsWith('FX_Smoke')) st.mat.opacity = st.opacity;
        st.mat.depthWrite = st.depthWrite;
      }
      st.mat.needsUpdate = true;
    }
  }

  const fx = [];
  camp.root.traverse((o) => {
    if (o.name && o.name.startsWith('fx_')) fx.push(o);
  });
  const glow = camp.root.getObjectByName('starter_camp_glow');
  if (glow) fx.push(glow);

  function setFireVisible(on) {
    for (let i = 0; i < fx.length; i++) fx[i].visible = on;
    camp.fireLight.visible = on;
  }

  // UI
  const ui = document.createElement('div');
  ui.id = 'buildUi';
  ui.innerHTML = [
    '<div id="buildPrompt" class="build-cream"><div class="build-prompt-text">Place your camp</div><button type="button" id="buildStart">Build</button></div>',
    '<div id="placeActions" class="place-actions" hidden>',
    '<button type="button" id="placeCancel" aria-label="Cancel">✕</button>',
    '<button type="button" id="placeConfirm" aria-label="Confirm">✓</button>',
    '</div>',
    '<div id="buildTimer" class="build-cream build-timer" hidden><div id="buildTimerText">10s</div><div class="build-bar"><div id="buildBarFill"></div></div></div>',
    '<div id="campCard" class="build-cream camp-card" hidden>',
    '<div id="campCardName">Camp (Level 1)</div>',
    '<div id="campCapacity" class="camp-capacity" hidden></div>',
    '<button type="button" id="campUpgrade" disabled>Upgrade · Coming soon</button>',
    '<button type="button" id="campMove">Move</button>',
    '</div>',
    '<button type="button" id="buildMute" class="build-cream">Sound: on</button>',
    '<button type="button" id="buildMenuBtn" class="build-cream" hidden>Build</button>',
    '<div id="buildMenu" class="build-cream" hidden>',
    '<div class="build-menu-title">Build</div>',
    '<button type="button" id="menuCamp" disabled>Camp · Built</button>',
    '<button type="button" id="menuStash">Supply stack</button>',
    '<button type="button" id="menuBench">Salvage Bench</button>',
    '</div>',
  ].join('');
  document.body.appendChild(ui);
  const audio = createBuildingAudio(document.getElementById('buildMute'));

  const promptEl = document.getElementById('buildPrompt');
  const actionsEl = document.getElementById('placeActions');
  const confirmBtn = document.getElementById('placeConfirm');
  const cancelBtn = document.getElementById('placeCancel');
  const timerEl = document.getElementById('buildTimer');
  const timerText = document.getElementById('buildTimerText');
  const barFill = document.getElementById('buildBarFill');
  const cardEl = document.getElementById('campCard');
  const cardName = document.getElementById('campCardName');
  const buildMenuBtn = document.getElementById('buildMenuBtn');
  const buildMenu = document.getElementById('buildMenu');
  const menuCamp = document.getElementById('menuCamp');
  const menuStash = document.getElementById('menuStash');
  const menuBench = document.getElementById('menuBench');
  let selectedType = 'camp';
  let hitsStashPending = false;
  let hitsBenchPending = false;

  let placingType = 'camp';
  const stash = {
    mode: 'none',
    ox: 6,
    oz: 11,
    valid: false,
    level: 1,
    finishAt: 0,
    moving: false,
    prevOx: 6,
    prevOz: 11,
    selected: false,
    dragging: false,
    dragId: -1,
    grabDX: 0,
    grabDZ: 0,
  };
  const bench = {
    mode: 'none',
    ox: 6,
    oz: 6,
    valid: false,
    level: 1,
    finishAt: 0,
    moving: false,
    prevOx: 6,
    prevOz: 6,
    selected: false,
    dragging: false,
    dragId: -1,
    grabDX: 0,
    grabDZ: 0,
  };
  function benchOccupies() {
    return bench.mode === 'building' || bench.mode === 'done' || (bench.mode === 'placing' && bench.moving);
  }
  function campOccupies() {
    return state.mode === 'building' || state.mode === 'done' || (state.mode === 'placing' && state.moving);
  }
  function stashOccupies() {
    return stash.mode === 'building' || stash.mode === 'done' || (stash.mode === 'placing' && stash.moving);
  }

  const state = {
    mode: 'idle', // idle, placing, building, done
    ox: 1,
    oz: 10,
    valid: false,
    level: 1,
    finishAt: 0,
    moving: false,
    prevOx: 1,
    prevOz: 10,
    selected: false,
    dragging: false,
    dragId: -1,
    grabDX: 0,
    grabDZ: 0,
    fireLit: 1,
  };

  function centerOf(ox, oz) {
    return { x: ox + fw * 0.5, z: oz + fh * 0.5 };
  }

  function tileBlocked(tx, tz) {
    if (tx < YARD.minX || tx + TILE > YARD.maxX || tz < YARD.minZ || tz + TILE > YARD.maxZ) return true;
    const rect = { minX: tx, maxX: tx + TILE, minZ: tz, maxZ: tz + TILE };
    for (let i = 0; i < blockers.length; i++) {
      if (overlaps(rect, blockers[i])) return true;
    }
    if (placingType !== 'camp' && campOccupies()) {
      const campRect = { minX: state.ox, maxX: state.ox + fw, minZ: state.oz, maxZ: state.oz + fh };
      if (overlaps(rect, campRect)) return true;
    }
    if (placingType !== 'stash' && stashOccupies()) {
      const stashRect = { minX: stash.ox, maxX: stash.ox + sw, minZ: stash.oz, maxZ: stash.oz + sh };
      if (overlaps(rect, stashRect)) return true;
    }
    if (placingType !== 'salvageBench' && benchOccupies()) {
      const benchRect = { minX: bench.ox, maxX: bench.ox + bw, minZ: bench.oz, maxZ: bench.oz + bh };
      if (overlaps(rect, benchRect)) return true;
    }
    return false;
  }

  function refreshOverlay() {
    const place = placingType === 'stash' ? stash : placingType === 'salvageBench' ? bench : state;
    const pw = placingType === 'stash' ? sw : placingType === 'salvageBench' ? bw : fw;
    const ph = placingType === 'stash' ? sh : placingType === 'salvageBench' ? bh : fh;
    overlay.count = pw * ph;
    let all = true;
    let i = 0;
    for (let z = 0; z < ph; z++) {
      for (let x = 0; x < pw; x++) {
        const tx = place.ox + x;
        const tz = place.oz + z;
        const blocked = tileBlocked(tx, tz);
        if (blocked) all = false;
        dummy.position.set(x + 0.5 - pw * 0.5, getTerrainHeight(tx + 0.5, tz + 0.5) + 0.045, z + 0.5 - ph * 0.5);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        overlay.setMatrixAt(i, dummy.matrix);
        overlay.setColorAt(i, green);
        i++;
      }
    }
    overlay.instanceMatrix.needsUpdate = true;
    overlay.instanceColor.needsUpdate = true;
    place.valid = all;
    ghostColor.value.copy(all ? green : red);
    if (!all) {
      for (let k = 0; k < pw * ph; k++) overlay.setColorAt(k, red);
    }
    confirmBtn.disabled = !all;
    confirmBtn.classList.toggle('bad', !all);
  }

  let baseX = 0, baseY = 0, baseZ = 0;
  let targetX = 0, targetZ = 0;
  let dropT = -1;
  let dropImpacted = false;
  let dropKind = 0; // 1 construction, 2 finished
  let groundRippleT = -1;
  const DROP_FALL = 0.14;
  const DROP_TIME = 0.46;

  function writeTransform(height = 0, sy = 1) {
    const sxz = 1 + (1 - sy) * 0.55;
    baseY = getTerrainHeight(baseX, baseZ);
    camp.root.position.set(baseX, baseY + height, baseZ);
    camp.root.rotation.y = 0.15;
    camp.root.scale.set(sxz, sy, sxz);
    scaffold.position.set(baseX, baseY + height, baseZ);
    scaffold.scale.set(sxz, sy, sxz);
    overlay.position.set(baseX, 0, baseZ);
  }

  function placeModel(ox, oz) {
    baseX = targetX = ox + fw * 0.5;
    baseZ = targetZ = oz + fh * 0.5;
    dropT = -1;
    writeTransform();
  }

  function startDrop(kind) {
    dropT = 0;
    dropKind = kind;
    dropImpacted = false;
    writeTransform(1.15, 1.04);
  }

  let inventory = null;
  function save() {
    const buildings = [];
    if (state.mode === 'building' || state.mode === 'done') {
      buildings.push({
        type: 'camp',
        level: state.level,
        ox: state.ox,
        oz: state.oz,
        state: state.mode === 'building' ? 'building' : 'done',
        finishAt: state.finishAt,
      });
    }
    if (stash.mode === 'building' || stash.mode === 'done') {
      buildings.push({
        type: 'stash',
        level: stash.level,
        ox: stash.ox,
        oz: stash.oz,
        state: stash.mode === 'building' ? 'building' : 'done',
        finishAt: stash.finishAt,
      });
    }
    if (bench.mode === 'building' || bench.mode === 'done') {
      buildings.push({
        type: 'salvageBench',
        level: bench.level,
        ox: bench.ox,
        oz: bench.oz,
        state: bench.mode === 'building' ? 'building' : 'done',
        finishAt: bench.finishAt,
      });
    }
    if (!buildings.length) {
      try {
        if (inventory) localStorage.setItem(SAVE_KEY, JSON.stringify({ buildings, inventory }));
        else localStorage.removeItem(SAVE_KEY);
      } catch (_) {}
      return;
    }
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(inventory ? { buildings, inventory } : { buildings }));
    } catch (_) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const list = data && data.buildings;
      if (!Array.isArray(list)) return null;
      const campSave = list.find((b) => b && b.type === 'camp') || null;
      const stashSave = list.find((b) => b && b.type === 'stash') || null;
      const benchSave = list.find((b) => b && b.type === 'salvageBench') || null;
      if (!campSave) return (stashSave || benchSave) ? { stash: stashSave, bench: benchSave } : null;
      campSave.stash = stashSave;
      campSave.bench = benchSave;
      return campSave;
    } catch (_) {
      return null;
    }
  }

  function showPrompt(on) {
    promptEl.hidden = !on;
  }

  function soundLevel() {
    const tx = opts.camState ? opts.camState.target.x : camera.position.x - 37;
    const tz = opts.camState ? opts.camState.target.z : camera.position.z - 37;
    const dx = tx - baseX, dz = tz - baseZ;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const zoom = camera.zoom || 1;
    const distanceFade = 1 / (1 + (dist * dist) / 100);
    const zoomFade = Math.max(0.18, Math.min(1, 0.25 + (zoom - 0.6) / 2.2));
    return distanceFade * zoomFade;
  }

  const neighbours = createBuildingNeighbours({
    scene, sharedUniforms, getTerrainHeight, blockers, renderer,
    onPropImpact(x, y, z) {
      impactFX.burst(x, y, z, 0.38, 0.38, 0.35);
      audio.play('wood-thunk', 0.28 * (0.35 + 0.65 * soundLevel()), 1.08);
    },
  });

  function growNeighbours(instant) {
    const spec = levelDef('camp', state.level);
    neighbours.complete({
      id: 'camp', type: 'camp', x: state.ox + fw * 0.5, z: state.oz + fh * 0.5,
      footprint: def.footprint,
    }, spec.onComplete || def.onComplete, instant);
  }

  function enterPlacement(fromMove) {
    if (bench.mode === 'placing' || stash.mode === 'placing') return;
    placingType = 'camp';
    audio.stopSelectedFire();
    state.moving = !!fromMove;
    state.prevOx = state.ox;
    state.prevOz = state.oz;
    state.mode = 'placing';
    state.selected = false;
    cardEl.hidden = true;
    neighbours.hide('camp', true);
    impactFX.clear();
    groundRippleT = -1;
    if (groundImpact) groundImpact.value.w = -1;
    timerEl.hidden = true;
    showPrompt(false);
    actionsEl.hidden = false;
    overlay.visible = true;
    scaffold.visible = false;
    camp.root.visible = true;
    setGhostLook(true, 0.7, true);
    setFireVisible(false);
    placeModel(state.ox, state.oz);
    refreshOverlay();
    renderer.shadowMap.needsUpdate = true;
  }

  function cancelPlacement() {
    if (placingType === 'stash') {
      cancelStashPlacement();
      return;
    }
    if (placingType === 'salvageBench') {
      cancelBenchPlacement();
      return;
    }
    state.dragging = false;
    actionsEl.hidden = true;
    overlay.visible = false;
    if (state.moving) {
      state.ox = state.prevOx;
      state.oz = state.prevOz;
      state.moving = false;
      finishVisual(true);
      state.mode = 'done';
      growNeighbours(true);
      return;
    }
    camp.root.visible = false;
    scaffold.visible = false;
    state.mode = 'idle';
    showPrompt(true);
    setGhostLook(false);
  }

  function finishVisual(lit) {
    camp.root.visible = true;
    scaffold.visible = false;
    setGhostLook(false);
    setFireVisible(lit);
    placeModel(state.ox, state.oz);
    state.fireLit = lit ? 1 : 0;
    camp.fireLight.intensity = lit ? 2.7 : 0;
    renderer.shadowMap.needsUpdate = true;
  }

  function startConstruction() {
    const spec = levelDef('camp', 1);
    state.level = 1;
    state.mode = 'building';
    state.moving = false;
    state.finishAt = Date.now() + spec.buildTime * 1000;
    actionsEl.hidden = true;
    overlay.visible = false;
    camp.root.visible = true;
    scaffold.visible = true;
    setGhostLook(true, 0.32);
    setFireVisible(false);
    placeModel(state.ox, state.oz);
    timerEl.hidden = false;
    startDrop(1);
    save();
    renderer.shadowMap.needsUpdate = true;
  }

  function completeConstruction() {
    state.mode = 'done';
    refreshBuildMenu();
    timerEl.hidden = true;
    finishVisual(false);
    startDrop(2);
    save();
  }

  function land() {
    impactFX.burst(baseX, baseY, baseZ, fw * 0.5, fh * 0.5, dropKind === 2 ? 1 : 0.8);
    groundRippleT = 0;
    if (groundImpact) groundImpact.value.set(baseX, baseZ, Math.max(fw, fh) * 0.5, 0);
    if (dropKind === 2) {
      // Finished camp: quiet settle, not the placement thud.
      audio.play('camp-settle', 1.0 * (0.3 + 0.7 * soundLevel()), 1.0);
    } else {
      audio.play('wood-thunk', 0.62 * (0.3 + 0.7 * soundLevel()), 1.0);
    }
    if (dropKind === 2) {
      setFireVisible(true);
      growNeighbours(false);
    }
    if (dropKind === 3) growNeighbours(false);
    renderer.shadowMap.needsUpdate = true;
  }

  function confirmPlacement() {
    if (placingType === 'stash') {
      confirmStashPlacement();
      return;
    }
    if (placingType === 'salvageBench') {
      confirmBenchPlacement();
      return;
    }
    if (!state.valid) return;
    if (state.moving) {
      state.moving = false;
      state.mode = 'done';
      actionsEl.hidden = true;
      overlay.visible = false;
      finishVisual(true);
      startDrop(3);
      save();
      return;
    }
    startConstruction();
  }

  document.getElementById('buildStart').addEventListener('click', () => {
    state.ox = 1;
    state.oz = 10;
    enterPlacement(false);
  });
  confirmBtn.addEventListener('click', confirmPlacement);
  cancelBtn.addEventListener('click', cancelPlacement);
  document.getElementById('campMove').addEventListener('click', () => {
    if (selectedType === 'stash') {
      if (stash.mode !== 'done') return;
      enterStashPlacement(true);
      return;
    }
    if (selectedType === 'salvageBench') {
      if (bench.mode !== 'done') return;
      enterBenchPlacement(true);
      return;
    }
    if (state.mode !== 'done') return;
    enterPlacement(true);
  });
  buildMenuBtn.addEventListener('click', () => {
    buildMenu.hidden = !buildMenu.hidden;
  });
  menuStash.addEventListener('click', () => {
    if (stash.mode !== 'none' || state.mode !== 'done') return;
    buildMenu.hidden = true;
    enterStashPlacement(false);
  });
  menuBench.addEventListener('click', () => {
    if (bench.mode !== 'none' || state.mode !== 'done') return;
    buildMenu.hidden = true;
    enterBenchPlacement(false);
  });

  function screenToGround(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    return raycaster.ray.intersectPlane(groundPlane, hit);
  }

  function hitsGhost(clientX, clientY) {
    if (state.mode !== 'placing' || !camp.root.visible) return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(camp.root, true);
    if (hits.length) return true;
    if (!screenToGround(clientX, clientY)) return false;
    const c = centerOf(state.ox, state.oz);
    return Math.abs(hit.x - c.x) <= fw * 0.55 && Math.abs(hit.z - c.z) <= fh * 0.55;
  }

  function snapFromGround(gx, gz) {
    const ox = Math.round(gx - fw * 0.5);
    const oz = Math.round(gz - fh * 0.5);
    if (ox === state.ox && oz === state.oz) return;
    state.ox = ox;
    state.oz = oz;
    targetX = ox + fw * 0.5;
    targetZ = oz + fh * 0.5;
    refreshOverlay();
  }

  function pointerDown(e, pointerCount) {
    if (pointerCount === 1 && bench.mode === 'placing') {
      if (!hitsBenchGhost(e.clientX, e.clientY)) return false;
      if (!screenToGround(e.clientX, e.clientY)) return false;
      bench.dragging = true;
      bench.dragId = e.pointerId;
      bench.grabDX = (bench.ox + bw * 0.5) - hit.x;
      bench.grabDZ = (bench.oz + bh * 0.5) - hit.z;
      return true;
    }
    if (pointerCount === 1 && stash.mode === 'placing') {
      if (!hitsStashGhost(e.clientX, e.clientY)) return false;
      if (!screenToGround(e.clientX, e.clientY)) return false;
      stash.dragging = true;
      stash.dragId = e.pointerId;
      stash.grabDX = (stash.ox + sw * 0.5) - hit.x;
      stash.grabDZ = (stash.oz + sh * 0.5) - hit.z;
      return true;
    }
    if (pointerCount !== 1 || state.mode !== 'placing') return false;
    if (!hitsGhost(e.clientX, e.clientY)) return false;
    if (!screenToGround(e.clientX, e.clientY)) return false;
    const c = centerOf(state.ox, state.oz);
    state.dragging = true;
    state.dragId = e.pointerId;
    state.grabDX = c.x - hit.x;
    state.grabDZ = c.z - hit.z;
    return true;
  }

  function pointerMove(e) {
    if (bench.dragging && e.pointerId === bench.dragId) {
      if (!screenToGround(e.clientX, e.clientY)) return true;
      snapBench(hit.x + bench.grabDX, hit.z + bench.grabDZ);
      return true;
    }
    if (stash.dragging && e.pointerId === stash.dragId) {
      if (!screenToGround(e.clientX, e.clientY)) return true;
      snapStash(hit.x + stash.grabDX, hit.z + stash.grabDZ);
      return true;
    }
    if (!state.dragging || e.pointerId !== state.dragId) return false;
    if (!screenToGround(e.clientX, e.clientY)) return true;
    snapFromGround(hit.x + state.grabDX, hit.z + state.grabDZ);
    return true;
  }

  function pointerUp(e) {
    if (bench.dragging && (!e || e.pointerId === bench.dragId)) {
      bench.dragging = false;
      bench.dragId = -1;
      return true;
    }
    if (stash.dragging && (!e || e.pointerId === stash.dragId)) {
      stash.dragging = false;
      stash.dragId = -1;
      return true;
    }
    if (!state.dragging || (e && e.pointerId !== state.dragId)) return false;
    state.dragging = false;
    state.dragId = -1;
    return true;
  }

  function cancelDrag() {
    state.dragging = false;
    state.dragId = -1;
    stash.dragging = false;
    stash.dragId = -1;
    bench.dragging = false;
    bench.dragId = -1;
  }

  function hitsCamp(clientX, clientY) {
    hitsBenchPending = hitsBench(clientX, clientY);
    hitsStashPending = !hitsBenchPending && hitsStash(clientX, clientY);
    if (hitsBenchPending) return true;
    if (hitsStashPending) return true;
    if (state.mode !== 'done' && state.mode !== 'building') return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (camp.root.visible) {
      const hits = raycaster.intersectObject(camp.root, true);
      if (hits.length) return true;
    }
    if (!screenToGround(clientX, clientY)) return false;
    const c = centerOf(state.ox, state.oz);
    return Math.abs(hit.x - c.x) <= fw * 0.5 && Math.abs(hit.z - c.z) <= fh * 0.5;
  }

  const cardCapacity = document.getElementById('campCapacity');
  const cardUpgrade = document.getElementById('campUpgrade');
  function showCardCapacity(type, level) {
    const spec = levelDef(type, level);
    const next = BUILDINGS[type].levels.find((l) => l.level === level + 1);
    cardCapacity.hidden = !spec.capacity;
    cardEl.classList.toggle('storage-card', type === 'stash' && !!spec.capacity);
    if (spec.capacity) {
      ensureInventoryStyles();
      cardCapacity.textContent = 'Holds ' + formatCapacity(spec.capacity);
    }
    cardUpgrade.textContent = type === 'stash' && next && next.capacity
      ? 'Upgrade · Coming soon — ' + next.name + ': ' + formatCapacity(next.capacity)
      : 'Upgrade · Coming soon';
  }

  const inventoryPanel = createInventoryPanel({
    onMove() {
      if (stash.mode === 'done') enterStashPlacement(true);
    },
    onClose() {
      stash.selected = false;
      if (selectedType === 'stash') cardEl.hidden = true;
    },
  });

  function selectCamp(on) {
    if (on && hitsBenchPending) {
      selectBench(true);
      return;
    }
    if (on && hitsStashPending) {
      selectStash(true);
      return;
    }
    if (!on) selectStash(false);
    if (!on) selectBench(false);
    selectedType = 'camp';
    state.selected = on;
    inventoryPanel.close(false);
    salvagePanel.close(false);
    if (!on || (state.mode !== 'done' && state.mode !== 'building')) {
      cardEl.hidden = true;
      audio.stopSelectedFire();
      return;
    }
    if (state.mode === 'done') audio.playSelectedFire();
    const spec = levelDef('camp', state.level);
    cardName.textContent = spec.name;
    cardCapacity.hidden = true;
    cardEl.classList.remove('storage-card');
    cardUpgrade.textContent = 'Upgrade · Coming soon';
    cardEl.hidden = false;
    document.getElementById('campMove').hidden = state.mode !== 'done';
  }

  const uiRect = { left: 0, top: 0, width: 1, height: 1 };
  const screen = { x: 0, y: 0 };
  function refreshRect() {
    const r = canvas.getBoundingClientRect();
    uiRect.left = r.left; uiRect.top = r.top; uiRect.width = r.width; uiRect.height = r.height;
  }
  refreshRect();
  window.addEventListener('resize', refreshRect);
  if (window.ResizeObserver) new ResizeObserver(refreshRect).observe(canvas);

  const elements = [actionsEl, timerEl, cardEl];
  const lastX = new Int32Array(3).fill(-99999);
  const lastY = new Int32Array(3).fill(-99999);
  function positionUI(index, x, y, z) {
    proj.set(x, y, z).project(camera);
    screen.x = Math.round((proj.x * 0.5 + 0.5) * uiRect.width + uiRect.left);
    screen.y = Math.round((-proj.y * 0.5 + 0.5) * uiRect.height + uiRect.top);
    if (screen.x !== lastX[index] || screen.y !== lastY[index]) {
      lastX[index] = screen.x; lastY[index] = screen.y;
      elements[index].style.transform = 'translate(' + screen.x + 'px,' + screen.y + 'px)';
    }
  }

  function updateDrop(dt) {
    if (dropT < 0) return;
    dropT += dt;
    const t = dropT;
    if (t < DROP_FALL) {
      const f = t / DROP_FALL;
      writeTransform(1.15 * (1 - f * f), 1.04 + 0.09 * f);
      return;
    }
    if (!dropImpacted) {
      dropImpacted = true;
      land();
    }
    if (t >= DROP_TIME) {
      dropT = -1;
      writeTransform();
      audio.play('wood-creak', 0.28 * (0.3 + 0.7 * soundLevel()));
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const u = t - DROP_FALL;
    let h = 0, sy = 1;
    if (u < 0.055) {
      sy = 1.13 + (0.80 - 1.13) * (u / 0.055);
    } else if (u < 0.16) {
      const f = (u - 0.055) / 0.105;
      const e = f * f * (3 - 2 * f);
      sy = 0.80 + (1.045 - 0.80) * e;
      h = 0.13 * Math.sin(f * Math.PI * 0.5);
    } else {
      const f = (u - 0.16) / (DROP_TIME - DROP_FALL - 0.16);
      sy = 1 + 0.045 * Math.cos(f * Math.PI * 1.5) * (1 - f);
      h = 0.13 * Math.max(0, Math.cos(f * Math.PI * 0.5)) * (1 - f) * (1 - f);
    }
    writeTransform(h, sy);
  }

  let lastTimerSecond = -1;
  let lastProgress = -1;
  const smoke = camp.smoke || [];
  function update(time, dt) {
    ghostTime.value = time;
    if (state.mode === 'building') {
      const spec = levelDef('camp', state.level);
      const remain = Math.max(0, (state.finishAt - Date.now()) / 1000);
      const seconds = Math.ceil(remain);
      if (seconds !== lastTimerSecond) {
        timerText.textContent = TIMER_LABELS[seconds] || (seconds + 's');
        lastTimerSecond = seconds;
      }
      const progress = Math.round(Math.max(0, Math.min(1, 1 - remain / spec.buildTime)) * 100);
      if (progress !== lastProgress) {
        barFill.style.width = progress + '%';
        lastProgress = progress;
      }
      if (remain <= 0) completeConstruction();
    }

    if (state.mode === 'placing' && (baseX !== targetX || baseZ !== targetZ)) {
      const ease = 1 - Math.exp(-22 * dt);
      baseX += (targetX - baseX) * ease;
      baseZ += (targetZ - baseZ) * ease;
      if (Math.abs(targetX - baseX) < 0.002 && Math.abs(targetZ - baseZ) < 0.002) {
        baseX = targetX;
        baseZ = targetZ;
      }
      writeTransform();
    }

    updateDrop(dt);
    updateStash(dt);
    updateBench(dt);
    if (state.mode === 'done' && state.fireLit < 1 && !(dropT >= 0 && !dropImpacted)) {
      state.fireLit = Math.min(1, state.fireLit + dt * 1.4);
    }
    impactFX.update(dt);
    neighbours.update(dt);
    if (groundRippleT >= 0) {
      groundRippleT += dt;
      if (groundRippleT >= 0.85) groundRippleT = -1;
      if (groundImpact) groundImpact.value.w = groundRippleT < 0 ? -1 : groundRippleT / 0.85;
    }

    if (state.mode === 'placing') positionUI(0, baseX, 0.2, baseZ + fh * 0.55);
    if (state.mode === 'building') positionUI(1, baseX, 2.6, baseZ);
    if (state.selected && !cardEl.hidden) positionUI(2, baseX, 0.1, baseZ + fh * 0.62);

    const fireOn = camp.root.visible && state.mode === 'done' && !(dropKind === 2 && dropT >= 0 && !dropImpacted);
    if (fireOn) {
      camp.update(time, camera);
      if (state.fireLit < 1) {
        camp.fireLight.intensity *= state.fireLit;
        for (let i = 0; i < smoke.length; i++) smoke[i].material.opacity *= state.fireLit;
      }
    }
  }

  // Restore
  const saved = load();
  try {
    const stored = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
    inventory = sanitizeInventory(stored && stored.inventory);
  } catch (_) {
    inventory = sanitizeInventory(null);
  }
  if (saved && saved.type === 'camp') {
    state.ox = saved.ox | 0;
    state.oz = saved.oz | 0;
    state.level = saved.level || 1;
    state.finishAt = saved.finishAt || 0;
    if (saved.state === 'building' && Date.now() < state.finishAt) {
      state.mode = 'building';
      showPrompt(false);
      camp.root.visible = true;
      scaffold.visible = true;
      setGhostLook(true, 0.32);
      setFireVisible(false);
      placeModel(state.ox, state.oz);
      timerEl.hidden = false;
    } else {
      state.mode = 'done';
      showPrompt(false);
      finishVisual(true);
      growNeighbours(true);
      if (saved.state === 'building') save();
    }
  } else {
    showPrompt(true);
  }


  const stashKit = await loadKitAsset(levelDef('stash', 1).model, { sharedUniforms, waterY, wetStrength: 1.0 });
  const stashRoot = new THREE.Group();
  stashRoot.name = 'stash_crate';
  stashRoot.visible = false;
  // Supply stack fills the 5x2 container footprint; it stays axis-aligned (rotation 0)
  // like the shipping containers so every corner stays inside the reserved plot.
  stashRoot.add(stashKit.group);
  const stashReadable = new Set();
  stashKit.group.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || stashReadable.has(o.material)) return;
    stashReadable.add(o.material);
    const mat = o.material;
    const previous = mat.onBeforeCompile;
    mat.aoMapIntensity = 0.84;
    mat.envMapIntensity = 1.15;
    if (mat.normalScale) mat.normalScale.multiplyScalar(1.05);
    mat.onBeforeCompile = (shader, renderer) => {
      if (previous) previous.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        'float stashNonMetal = 1.0 - clamp(metalnessFactor * 3.0, 0.0, 1.0);',
        'reflectedLight.indirectSpecular *= mix(1.0, 0.32, stashNonMetal);',
        'reflectedLight.directSpecular *= mix(1.0, 0.40, stashNonMetal);'
      ].join('\n'));
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', [
        'vec3 stashView = normalize(vViewPosition);',
        'vec3 stashNormal = normalize(normal);',
        'float stashFacing = clamp(abs(dot(stashNormal, stashView)), 0.0, 1.0);',
        'float stashRim = pow(1.0 - stashFacing, 2.6);',
        'vec3 stashWorldN = normalize(vObsWNrm);',
        'float stashSheen = pow(max(dot(stashWorldN, normalize(vec3(0.25, 0.85, 0.45))), 0.0), 3.0);',
        'outgoingLight += diffuseColor.rgb * vec3(0.38, 0.37, 0.35);',
        'outgoingLight += vec3(0.16, 0.20, 0.22) * stashRim * 0.20;',
        'outgoingLight += vec3(0.12, 0.15, 0.16) * stashSheen * (0.015 + 0.25 * stashRim);',
        'float stashMetal = clamp(metalnessFactor, 0.0, 1.0);',
        'float stashGlint = pow(max(dot(stashWorldN, normalize(vec3(0.35, 0.90, 0.55))), 0.0), 4.0);',
        'outgoingLight += diffuseColor.rgb * stashMetal * (0.16 + 0.30 * stashGlint + 0.35 * stashRim);',
        'outgoingLight += diffuseColor.rgb * smoothstep(0.32, 0.60, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))) * 0.12;',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'fc-supply-stack-readable-v4';
    mat.needsUpdate = true;
  });
  stashRoot.traverse((o) => { o.matrixAutoUpdate = true; });
  scene.add(stashRoot);

  const stashScaffold = scaffold.clone(true);
  stashScaffold.name = 'stash_scaffold';
  stashScaffold.visible = false;
  stashScaffold.scale.set(sw / fw, 0.64, sh / fh);
  scene.add(stashScaffold);

  const stashMeshes = [];
  const stashMats = [];
  stashRoot.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    stashMeshes.push({ mesh: o, material: o.material, castShadow: o.castShadow });
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) stashMats.push({ mat, transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite });
  });
  let stashLook = -1;
  function setStashGhost(on, opacity, placement = false) {
    const next = !on ? 0 : placement ? 1 : 2;
    if (next === stashLook) return;
    stashLook = next;
    for (let i = 0; i < stashMeshes.length; i++) {
      const m = stashMeshes[i];
      m.mesh.material = placement && on ? ghostMat : m.material;
      m.mesh.castShadow = next === 0 ? m.castShadow : false;
    }
    for (let i = 0; i < stashMats.length; i++) {
      const st = stashMats[i];
      if (next === 2) {
        st.mat.transparent = true;
        st.mat.opacity = opacity;
        st.mat.depthWrite = false;
      } else {
        st.mat.transparent = st.transparent;
        st.mat.opacity = st.opacity;
        st.mat.depthWrite = st.depthWrite;
      }
      st.mat.needsUpdate = true;
    }
  }

  let stashBaseX = 0, stashBaseY = 0, stashBaseZ = 0;
  let stashTargetX = 0, stashTargetZ = 0;
  let stashDropT = -1;
  let stashDropImpacted = false;
  let stashDropKind = 0;

  function writeStashTransform(height = 0, sy = 1) {
    const sxz = 1 + (1 - sy) * 0.55;
    stashBaseY = getTerrainHeight(stashBaseX, stashBaseZ);
    stashRoot.position.set(stashBaseX, stashBaseY + height, stashBaseZ);
    stashRoot.rotation.y = 0;
    stashRoot.scale.set(sxz, sy, sxz);
    stashScaffold.position.set(stashBaseX, stashBaseY + height, stashBaseZ);
    stashScaffold.scale.set((sw / fw) * sxz, 0.62 * sy, (sh / fh) * sxz);
    if (placingType === 'stash') overlay.position.set(stashBaseX, 0, stashBaseZ);
  }

  function placeStashModel(ox, oz) {
    stashBaseX = stashTargetX = ox + sw * 0.5;
    stashBaseZ = stashTargetZ = oz + sh * 0.5;
    stashDropT = -1;
    writeStashTransform();
  }

  function startStashDrop(kind) {
    stashDropT = 0;
    stashDropKind = kind;
    stashDropImpacted = false;
    writeStashTransform(1.15, 1.04);
  }

  function stashSoundLevel() {
    const tx = opts.camState ? opts.camState.target.x : camera.position.x - 37;
    const tz = opts.camState ? opts.camState.target.z : camera.position.z - 37;
    const dx = tx - stashBaseX, dz = tz - stashBaseZ;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const zoom = camera.zoom || 1;
    const distanceFade = 1 / (1 + (dist * dist) / 100);
    const zoomFade = Math.max(0.18, Math.min(1, 0.25 + (zoom - 0.6) / 2.2));
    return distanceFade * zoomFade;
  }

  function landStash() {
    impactFX.burst(stashBaseX, stashBaseY, stashBaseZ, sw * 0.5, sh * 0.5, stashDropKind === 2 ? 1 : 0.8);
    groundRippleT = 0;
    if (groundImpact) groundImpact.value.set(stashBaseX, stashBaseZ, 1, 0);
    if (stashDropKind === 2) audio.play('camp-settle', 1.0 * (0.3 + 0.7 * stashSoundLevel()), 1.0);
    else audio.play('wood-thunk', 0.62 * (0.3 + 0.7 * stashSoundLevel()), 1.0);
    renderer.shadowMap.needsUpdate = true;
  }

  function finishStashVisual() {
    stashRoot.visible = true;
    stashScaffold.visible = false;
    setStashGhost(false);
    placeStashModel(stash.ox, stash.oz);
    renderer.shadowMap.needsUpdate = true;
  }

  function chooseStashSpot() {
    const candidates = [
      [state.ox + fw, state.oz + 1],
      [state.ox - sw, state.oz + 1],
      [state.ox + 1, state.oz + fh],
      [state.ox + 1, state.oz - sh],
      [state.ox, state.oz + fh],
    ];
    placingType = 'stash';
    for (let i = 0; i < candidates.length; i++) {
      stash.ox = candidates[i][0];
      stash.oz = candidates[i][1];
      let ok = true;
      for (let z = 0; z < sh && ok; z++) for (let x = 0; x < sw; x++) if (tileBlocked(stash.ox + x, stash.oz + z)) ok = false;
      if (ok) return;
    }
    stash.ox = state.ox + fw;
    stash.oz = state.oz + 1;
  }

  function enterStashPlacement(fromMove) {
    if (state.mode === 'placing' || bench.mode === 'placing') return;
    audio.stopSelectedFire();
    placingType = 'stash';
    stash.moving = !!fromMove;
    stash.prevOx = stash.ox;
    stash.prevOz = stash.oz;
    if (!fromMove) chooseStashSpot();
    stash.mode = 'placing';
    stash.selected = false;
    state.selected = false;
    cardEl.hidden = true;
    buildMenu.hidden = true;
    timerEl.hidden = true;
    showPrompt(false);
    actionsEl.hidden = false;
    overlay.visible = true;
    stashScaffold.visible = false;
    stashRoot.visible = true;
    setStashGhost(true, 0.7, true);
    placeStashModel(stash.ox, stash.oz);
    refreshOverlay();
    refreshBuildMenu();
    renderer.shadowMap.needsUpdate = true;
  }

  function cancelStashPlacement() {
    stash.dragging = false;
    actionsEl.hidden = true;
    overlay.visible = false;
    if (stash.moving) {
      stash.ox = stash.prevOx;
      stash.oz = stash.prevOz;
      stash.moving = false;
      finishStashVisual();
      stash.mode = 'done';
      placingType = 'camp';
      refreshBuildMenu();
      return;
    }
    stashRoot.visible = false;
    stashScaffold.visible = false;
    stash.mode = 'none';
    placingType = 'camp';
    setStashGhost(false);
    refreshBuildMenu();
  }

  function startStashConstruction() {
    const spec = levelDef('stash', 1);
    stash.level = 1;
    stash.mode = 'building';
    stash.moving = false;
    stash.finishAt = Date.now() + spec.buildTime * 1000;
    actionsEl.hidden = true;
    overlay.visible = false;
    stashRoot.visible = true;
    stashScaffold.visible = true;
    setStashGhost(true, 0.32);
    placeStashModel(stash.ox, stash.oz);
    timerEl.hidden = false;
    startStashDrop(1);
    save();
    refreshBuildMenu();
    renderer.shadowMap.needsUpdate = true;
  }

  function completeStashConstruction() {
    stash.mode = 'done';
    timerEl.hidden = true;
    finishStashVisual();
    startStashDrop(2);
    save();
    refreshBuildMenu();
  }

  function confirmStashPlacement() {
    if (!stash.valid) return;
    if (stash.moving) {
      stash.moving = false;
      stash.mode = 'done';
      actionsEl.hidden = true;
      overlay.visible = false;
      finishStashVisual();
      startStashDrop(3);
      placingType = 'camp';
      save();
      refreshBuildMenu();
      return;
    }
    startStashConstruction();
  }

  function hitsStashGhost(clientX, clientY) {
    if (stash.mode !== 'placing' || !stashRoot.visible) return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(stashRoot, true);
    if (hits.length) return true;
    if (!screenToGround(clientX, clientY)) return false;
    return Math.abs(hit.x - (stash.ox + sw * 0.5)) <= sw * 0.5 + 0.15 && Math.abs(hit.z - (stash.oz + sh * 0.5)) <= sh * 0.5 + 0.15;
  }

  function snapStash(gx, gz) {
    const ox = Math.round(gx - sw * 0.5);
    const oz = Math.round(gz - sh * 0.5);
    if (ox === stash.ox && oz === stash.oz) return;
    stash.ox = ox;
    stash.oz = oz;
    stashTargetX = ox + sw * 0.5;
    stashTargetZ = oz + sh * 0.5;
    refreshOverlay();
  }

  function hitsStash(clientX, clientY) {
    if (stash.mode !== 'done' && stash.mode !== 'building') return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (stashRoot.visible) {
      const hits = raycaster.intersectObject(stashRoot, true);
      if (hits.length) return true;
    }
    if (!screenToGround(clientX, clientY)) return false;
    return Math.abs(hit.x - (stash.ox + sw * 0.5)) <= sw * 0.5 && Math.abs(hit.z - (stash.oz + sh * 0.5)) <= sh * 0.5;
  }

  function selectStash(on) {
    stash.selected = on;
    if (!on || (stash.mode !== 'done' && stash.mode !== 'building')) {
      if (selectedType === 'stash') cardEl.hidden = true;
      inventoryPanel.close(false);
      return;
    }
    selectedType = 'stash';
    state.selected = false;
    salvagePanel.close(false);
    audio.stopSelectedFire();
    const spec = levelDef('stash', stash.level);
    cardName.textContent = spec.name;
    showCardCapacity('stash', stash.level);
    document.getElementById('campMove').hidden = stash.mode !== 'done';
    if (stash.mode === 'done') {
      cardEl.hidden = true;
      buildMenu.hidden = true;
      const next = BUILDINGS.stash.levels.find((l) => l.level === stash.level + 1);
      save();
      inventoryPanel.open({
        title: 'Stash · ' + spec.name,
        capacity: spec.capacity,
        nextCapacity: next ? next.capacity : null,
        nextName: next ? next.name : '',
        inventory,
      });
      return;
    }
    cardEl.hidden = false;
  }

  function updateStashDrop(dt) {
    if (stashDropT < 0) return;
    stashDropT += dt;
    const t = stashDropT;
    if (t < DROP_FALL) {
      const f = t / DROP_FALL;
      writeStashTransform(1.15 * (1 - f * f), 1.04 + 0.09 * f);
      return;
    }
    if (!stashDropImpacted) {
      stashDropImpacted = true;
      landStash();
    }
    if (t >= DROP_TIME) {
      stashDropT = -1;
      writeStashTransform();
      audio.play('wood-creak', 0.28 * (0.3 + 0.7 * stashSoundLevel()));
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const u = t - DROP_FALL;
    let h = 0, sy = 1;
    if (u < 0.055) {
      sy = 1.13 + (0.80 - 1.13) * (u / 0.055);
    } else if (u < 0.16) {
      const f = (u - 0.055) / 0.105;
      const e = f * f * (3 - 2 * f);
      sy = 0.80 + (1.045 - 0.80) * e;
      h = 0.13 * Math.sin(f * Math.PI * 0.5);
    } else {
      const f = (u - 0.16) / (DROP_TIME - DROP_FALL - 0.16);
      sy = 1 + 0.045 * Math.cos(f * Math.PI * 1.5) * (1 - f);
      h = 0.13 * Math.max(0, Math.cos(f * Math.PI * 0.5)) * (1 - f) * (1 - f);
    }
    writeStashTransform(h, sy);
  }

  function refreshBuildMenu() {
    const campReady = state.mode === 'done';
    const busy = state.mode === 'placing' || stash.mode === 'placing' || bench.mode === 'placing';
    buildMenuBtn.hidden = !campReady || busy;
    if (!campReady || busy) buildMenu.hidden = true;
    menuCamp.disabled = true;
    menuCamp.textContent = state.mode === 'done' ? 'Camp · Built' : 'Camp';
    if (stash.mode === 'done') {
      menuStash.disabled = true;
      menuStash.textContent = 'Supply stack · Built';
    } else if (stash.mode === 'building') {
      menuStash.disabled = true;
      menuStash.textContent = 'Supply stack · Building';
    } else {
      menuStash.disabled = false;
      menuStash.textContent = 'Supply stack';
    }
    if (bench.mode === 'done') {
      menuBench.disabled = true;
      menuBench.textContent = 'Salvage Bench · Built';
    } else if (bench.mode === 'building') {
      menuBench.disabled = true;
      menuBench.textContent = 'Salvage Bench · Building';
    } else {
      menuBench.disabled = stash.mode !== 'done';
      menuBench.textContent = 'Salvage Bench';
    }
  }

  function updateStash(dt) {
    if (stash.mode === 'building') {
      const spec = levelDef('stash', stash.level);
      const remain = Math.max(0, (stash.finishAt - Date.now()) / 1000);
      if (remain <= 0) completeStashConstruction();
      else if (state.mode !== 'building') {
        const seconds = Math.ceil(remain);
        timerText.textContent = TIMER_LABELS[seconds] || (seconds + 's');
        const progress = Math.round(Math.max(0, Math.min(1, 1 - remain / spec.buildTime)) * 100);
        barFill.style.width = progress + '%';
      }
    }
    if (stash.mode === 'placing' && (stashBaseX !== stashTargetX || stashBaseZ !== stashTargetZ)) {
      const ease = 1 - Math.exp(-22 * dt);
      stashBaseX += (stashTargetX - stashBaseX) * ease;
      stashBaseZ += (stashTargetZ - stashBaseZ) * ease;
      if (Math.abs(stashTargetX - stashBaseX) < 0.002 && Math.abs(stashTargetZ - stashBaseZ) < 0.002) {
        stashBaseX = stashTargetX;
        stashBaseZ = stashTargetZ;
      }
      writeStashTransform();
    }
    updateStashDrop(dt);
    if (stash.mode === 'placing') positionUI(0, stashBaseX, 0.2, stashBaseZ + sh * 0.5 + 0.15);
    if (stash.mode === 'building') positionUI(1, stashBaseX, 2.6, stashBaseZ);
    if (stash.selected && !cardEl.hidden) positionUI(2, stashBaseX, 0.1, stashBaseZ + sh * 0.5 + 0.2);
  }


  if (saved && saved.stash) {
    const ss = saved.stash;
    stash.ox = ss.ox | 0;
    stash.oz = ss.oz | 0;
    stash.level = ss.level || 1;
    stash.finishAt = ss.finishAt || 0;
    if (ss.state === 'building' && Date.now() < stash.finishAt) {
      stash.mode = 'building';
      stashRoot.visible = true;
      stashScaffold.visible = true;
      setStashGhost(true, 0.32);
      placeStashModel(stash.ox, stash.oz);
      if (state.mode !== 'building') timerEl.hidden = false;
    } else {
      stash.mode = 'done';
      finishStashVisual();
      if (ss.state === 'building') save();
    }
  }
  refreshBuildMenu();

  const benchKit = await loadKitAsset(levelDef('salvageBench', 1).model, { sharedUniforms, waterY, wetStrength: 1.0 });
  const benchRoot = new THREE.Group();
  benchRoot.name = 'salvage_bench';
  benchRoot.visible = false;
  // Supply stack fills the 5x2 container footprint; it stays axis-aligned (rotation 0)
  // like the shipping containers so every corner stays inside the reserved plot.
  benchRoot.add(benchKit.group);
  const benchReadable = new Set();
  benchKit.group.traverse((o) => {
    if (!o.isMesh || !o.material || Array.isArray(o.material) || benchReadable.has(o.material)) return;
    benchReadable.add(o.material);
    const mat = o.material;
    const previous = mat.onBeforeCompile;
    mat.aoMapIntensity = 0.84;
    mat.envMapIntensity = 1.15;
    if (mat.normalScale) mat.normalScale.multiplyScalar(1.05);
    mat.onBeforeCompile = (shader, renderer) => {
      if (previous) previous.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', [
        '#include <lights_fragment_end>',
        'float benchNonMetal = 1.0 - clamp(metalnessFactor * 3.0, 0.0, 1.0);',
        'reflectedLight.indirectSpecular *= mix(1.0, 0.32, benchNonMetal);',
        'reflectedLight.directSpecular *= mix(1.0, 0.40, benchNonMetal);'
      ].join('\n'));
      shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', [
        'vec3 benchView = normalize(vViewPosition);',
        'vec3 benchNormal = normalize(normal);',
        'float benchFacing = clamp(abs(dot(benchNormal, benchView)), 0.0, 1.0);',
        'float benchRim = pow(1.0 - benchFacing, 2.6);',
        'vec3 benchWorldN = normalize(vObsWNrm);',
        'float benchSheen = pow(max(dot(benchWorldN, normalize(vec3(0.25, 0.85, 0.45))), 0.0), 3.0);',
        'outgoingLight += diffuseColor.rgb * vec3(0.50, 0.49, 0.46);',
        'outgoingLight += vec3(0.16, 0.20, 0.22) * benchRim * 0.20;',
        'outgoingLight += vec3(0.12, 0.15, 0.16) * benchSheen * (0.015 + 0.25 * benchRim);',
        'float benchMetal = clamp(metalnessFactor, 0.0, 1.0);',
        'float benchGlint = pow(max(dot(benchWorldN, normalize(vec3(0.35, 0.90, 0.55))), 0.0), 4.0);',
        'outgoingLight += diffuseColor.rgb * benchMetal * (0.16 + 0.30 * benchGlint + 0.35 * benchRim);',
        'outgoingLight += diffuseColor.rgb * smoothstep(0.32, 0.60, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722))) * 0.12;',
        '#include <opaque_fragment>'
      ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'fc-salvage-bench-readable-v1';
    mat.needsUpdate = true;
  });
  benchRoot.traverse((o) => { o.matrixAutoUpdate = true; });
  scene.add(benchRoot);

  const benchScaffold = scaffold.clone(true);
  benchScaffold.name = 'bench_scaffold';
  benchScaffold.visible = false;
  benchScaffold.scale.set(bw / fw, 0.64, bh / fh);
  scene.add(benchScaffold);

  const benchMeshes = [];
  const benchMats = [];
  benchRoot.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    benchMeshes.push({ mesh: o, material: o.material, castShadow: o.castShadow });
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (const mat of mats) benchMats.push({ mat, transparent: mat.transparent, opacity: mat.opacity, depthWrite: mat.depthWrite });
  });
  let benchLook = -1;
  function setBenchGhost(on, opacity, placement = false) {
    const next = !on ? 0 : placement ? 1 : 2;
    if (next === benchLook) return;
    benchLook = next;
    for (let i = 0; i < benchMeshes.length; i++) {
      const m = benchMeshes[i];
      m.mesh.material = placement && on ? ghostMat : m.material;
      m.mesh.castShadow = next === 0 ? m.castShadow : false;
    }
    for (let i = 0; i < benchMats.length; i++) {
      const st = benchMats[i];
      if (next === 2) {
        st.mat.transparent = true;
        st.mat.opacity = opacity;
        st.mat.depthWrite = false;
      } else {
        st.mat.transparent = st.transparent;
        st.mat.opacity = st.opacity;
        st.mat.depthWrite = st.depthWrite;
      }
      st.mat.needsUpdate = true;
    }
  }

  let benchBaseX = 0, benchBaseY = 0, benchBaseZ = 0;
  let benchTargetX = 0, benchTargetZ = 0;
  let benchDropT = -1;
  let benchDropImpacted = false;
  let benchDropKind = 0;

  function writeBenchTransform(height = 0, sy = 1) {
    const sxz = 1 + (1 - sy) * 0.55;
    benchBaseY = getTerrainHeight(benchBaseX, benchBaseZ);
    benchRoot.position.set(benchBaseX, benchBaseY + height, benchBaseZ);
    benchRoot.rotation.y = 0;
    benchRoot.scale.set(sxz, sy, sxz);
    benchScaffold.position.set(benchBaseX, benchBaseY + height, benchBaseZ);
    benchScaffold.scale.set((bw / fw) * sxz, 0.62 * sy, (bh / fh) * sxz);
    if (placingType === 'salvageBench') overlay.position.set(benchBaseX, 0, benchBaseZ);
  }

  function placeBenchModel(ox, oz) {
    benchBaseX = benchTargetX = ox + bw * 0.5;
    benchBaseZ = benchTargetZ = oz + bh * 0.5;
    benchDropT = -1;
    writeBenchTransform();
  }

  function startBenchDrop(kind) {
    benchDropT = 0;
    benchDropKind = kind;
    benchDropImpacted = false;
    writeBenchTransform(1.15, 1.04);
  }

  function benchSoundLevel() {
    const tx = opts.camState ? opts.camState.target.x : camera.position.x - 37;
    const tz = opts.camState ? opts.camState.target.z : camera.position.z - 37;
    const dx = tx - benchBaseX, dz = tz - benchBaseZ;
    const dist = Math.sqrt(dx * dx + dz * dz);
    const zoom = camera.zoom || 1;
    const distanceFade = 1 / (1 + (dist * dist) / 100);
    const zoomFade = Math.max(0.18, Math.min(1, 0.25 + (zoom - 0.6) / 2.2));
    return distanceFade * zoomFade;
  }

  function landBench() {
    impactFX.burst(benchBaseX, benchBaseY, benchBaseZ, bw * 0.5, bh * 0.5, benchDropKind === 2 ? 1 : 0.8);
    groundRippleT = 0;
    if (groundImpact) groundImpact.value.set(benchBaseX, benchBaseZ, 1, 0);
    if (benchDropKind === 2) audio.play('camp-settle', 1.0 * (0.3 + 0.7 * benchSoundLevel()), 1.0);
    else audio.play('wood-thunk', 0.62 * (0.3 + 0.7 * benchSoundLevel()), 1.0);
    renderer.shadowMap.needsUpdate = true;
  }

  function finishBenchVisual() {
    benchRoot.visible = true;
    benchScaffold.visible = false;
    setBenchGhost(false);
    placeBenchModel(bench.ox, bench.oz);
    renderer.shadowMap.needsUpdate = true;
  }

  function chooseBenchSpot() {
    const candidates = [
      [state.ox + fw, state.oz + 1],
      [state.ox - bw, state.oz + 1],
      [state.ox + 1, state.oz + fh],
      [state.ox + 1, state.oz - bh],
      [state.ox, state.oz + fh],
    ];
    placingType = 'salvageBench';
    for (let i = 0; i < candidates.length; i++) {
      bench.ox = candidates[i][0];
      bench.oz = candidates[i][1];
      let ok = true;
      for (let z = 0; z < bh && ok; z++) for (let x = 0; x < bw; x++) if (tileBlocked(bench.ox + x, bench.oz + z)) ok = false;
      if (ok) return;
    }
    bench.ox = state.ox + fw;
    bench.oz = state.oz + 1;
  }

  function enterBenchPlacement(fromMove) {
    if (state.mode === 'placing' || stash.mode === 'placing') return;
    audio.stopSelectedFire();
    inventoryPanel.close(false);
    salvagePanel.close(false);
    placingType = 'salvageBench';
    bench.moving = !!fromMove;
    bench.prevOx = bench.ox;
    bench.prevOz = bench.oz;
    if (!fromMove) chooseBenchSpot();
    bench.mode = 'placing';
    bench.selected = false;
    state.selected = false;
    cardEl.hidden = true;
    buildMenu.hidden = true;
    timerEl.hidden = true;
    showPrompt(false);
    actionsEl.hidden = false;
    overlay.visible = true;
    benchScaffold.visible = false;
    benchRoot.visible = true;
    setBenchGhost(true, 0.7, true);
    placeBenchModel(bench.ox, bench.oz);
    refreshOverlay();
    refreshBuildMenu();
    renderer.shadowMap.needsUpdate = true;
  }

  function cancelBenchPlacement() {
    bench.dragging = false;
    actionsEl.hidden = true;
    overlay.visible = false;
    if (bench.moving) {
      bench.ox = bench.prevOx;
      bench.oz = bench.prevOz;
      bench.moving = false;
      finishBenchVisual();
      bench.mode = 'done';
      placingType = 'camp';
      refreshBuildMenu();
      return;
    }
    benchRoot.visible = false;
    benchScaffold.visible = false;
    bench.mode = 'none';
    placingType = 'camp';
    setBenchGhost(false);
    refreshBuildMenu();
  }

  function startBenchConstruction() {
    const spec = levelDef('salvageBench', 1);
    bench.level = 1;
    bench.mode = 'building';
    bench.moving = false;
    bench.finishAt = Date.now() + spec.buildTime * 1000;
    actionsEl.hidden = true;
    overlay.visible = false;
    benchRoot.visible = true;
    benchScaffold.visible = true;
    setBenchGhost(true, 0.32);
    placeBenchModel(bench.ox, bench.oz);
    timerEl.hidden = false;
    startBenchDrop(1);
    save();
    refreshBuildMenu();
    renderer.shadowMap.needsUpdate = true;
  }

  function completeBenchConstruction() {
    bench.mode = 'done';
    timerEl.hidden = true;
    finishBenchVisual();
    startBenchDrop(2);
    save();
    refreshBuildMenu();
  }

  function confirmBenchPlacement() {
    if (!bench.valid) return;
    if (bench.moving) {
      bench.moving = false;
      bench.mode = 'done';
      actionsEl.hidden = true;
      overlay.visible = false;
      finishBenchVisual();
      startBenchDrop(3);
      placingType = 'camp';
      save();
      refreshBuildMenu();
      return;
    }
    startBenchConstruction();
  }

  function hitsBenchGhost(clientX, clientY) {
    if (bench.mode !== 'placing' || !benchRoot.visible) return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObject(benchRoot, true);
    if (hits.length) return true;
    if (!screenToGround(clientX, clientY)) return false;
    return Math.abs(hit.x - (bench.ox + bw * 0.5)) <= bw * 0.5 + 0.15 && Math.abs(hit.z - (bench.oz + bh * 0.5)) <= bh * 0.5 + 0.15;
  }

  function snapBench(gx, gz) {
    const ox = Math.round(gx - bw * 0.5);
    const oz = Math.round(gz - bh * 0.5);
    if (ox === bench.ox && oz === bench.oz) return;
    bench.ox = ox;
    bench.oz = oz;
    benchTargetX = ox + bw * 0.5;
    benchTargetZ = oz + bh * 0.5;
    refreshOverlay();
  }

  function hitsBench(clientX, clientY) {
    if (bench.mode !== 'done' && bench.mode !== 'building') return false;
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    if (benchRoot.visible) {
      const hits = raycaster.intersectObject(benchRoot, true);
      if (hits.length) return true;
    }
    if (!screenToGround(clientX, clientY)) return false;
    return Math.abs(hit.x - (bench.ox + bw * 0.5)) <= bw * 0.5 && Math.abs(hit.z - (bench.oz + bh * 0.5)) <= bh * 0.5;
  }

  function selectBench(on) {
    bench.selected = on;
    if (!on || (bench.mode !== 'done' && bench.mode !== 'building')) {
      if (selectedType === 'salvageBench') cardEl.hidden = true;
      inventoryPanel.close(false);
      salvagePanel.close(false);
      return;
    }
    selectedType = 'salvageBench';
    state.selected = false;
    audio.stopSelectedFire();
    const spec = levelDef('salvageBench', bench.level);
    cardName.textContent = spec.name;
    
    document.getElementById('campMove').hidden = bench.mode !== 'done';
    if (bench.mode === 'done') {
      cardEl.hidden = true;
      buildMenu.hidden = true;
      inventoryPanel.close(false);
      salvagePanel.open();
      return;
    }
    cardEl.hidden = false;
  }

  function updateBenchDrop(dt) {
    if (benchDropT < 0) return;
    benchDropT += dt;
    const t = benchDropT;
    if (t < DROP_FALL) {
      const f = t / DROP_FALL;
      writeBenchTransform(1.15 * (1 - f * f), 1.04 + 0.09 * f);
      return;
    }
    if (!benchDropImpacted) {
      benchDropImpacted = true;
      landBench();
    }
    if (t >= DROP_TIME) {
      benchDropT = -1;
      writeBenchTransform();
      audio.play('wood-creak', 0.28 * (0.3 + 0.7 * benchSoundLevel()));
      renderer.shadowMap.needsUpdate = true;
      return;
    }
    const u = t - DROP_FALL;
    let h = 0, sy = 1;
    if (u < 0.055) {
      sy = 1.13 + (0.80 - 1.13) * (u / 0.055);
    } else if (u < 0.16) {
      const f = (u - 0.055) / 0.105;
      const e = f * f * (3 - 2 * f);
      sy = 0.80 + (1.045 - 0.80) * e;
      h = 0.13 * Math.sin(f * Math.PI * 0.5);
    } else {
      const f = (u - 0.16) / (DROP_TIME - DROP_FALL - 0.16);
      sy = 1 + 0.045 * Math.cos(f * Math.PI * 1.5) * (1 - f);
      h = 0.13 * Math.max(0, Math.cos(f * Math.PI * 0.5)) * (1 - f) * (1 - f);
    }
    writeBenchTransform(h, sy);
  }

  function updateBench(dt) {
    if (bench.mode === 'building') {
      const spec = levelDef('salvageBench', bench.level);
      const remain = Math.max(0, (bench.finishAt - Date.now()) / 1000);
      if (remain <= 0) completeBenchConstruction();
      else if (state.mode !== 'building') {
        const seconds = Math.ceil(remain);
        timerText.textContent = TIMER_LABELS[seconds] || (seconds + 's');
        const progress = Math.round(Math.max(0, Math.min(1, 1 - remain / spec.buildTime)) * 100);
        barFill.style.width = progress + '%';
      }
    }
    if (bench.mode === 'placing' && (benchBaseX !== benchTargetX || benchBaseZ !== benchTargetZ)) {
      const ease = 1 - Math.exp(-22 * dt);
      benchBaseX += (benchTargetX - benchBaseX) * ease;
      benchBaseZ += (benchTargetZ - benchBaseZ) * ease;
      if (Math.abs(benchTargetX - benchBaseX) < 0.002 && Math.abs(benchTargetZ - benchBaseZ) < 0.002) {
        benchBaseX = benchTargetX;
        benchBaseZ = benchTargetZ;
      }
      writeBenchTransform();
    }
    updateBenchDrop(dt);
    if (bench.mode === 'placing') positionUI(0, benchBaseX, 0.2, benchBaseZ + bh * 0.5 + 0.15);
    if (bench.mode === 'building') positionUI(1, benchBaseX, 3.0, benchBaseZ);
    if (bench.selected && !cardEl.hidden) positionUI(2, benchBaseX, 0.1, benchBaseZ + bh * 0.5 + 0.2);
  }


  if (saved && saved.bench) {
    const ss = saved.bench;
    bench.ox = ss.ox | 0;
    bench.oz = ss.oz | 0;
    bench.level = ss.level || 1;
    bench.finishAt = ss.finishAt || 0;
    if (ss.state === 'building' && Date.now() < bench.finishAt) {
      bench.mode = 'building';
      benchRoot.visible = true;
      benchScaffold.visible = true;
      setBenchGhost(true, 0.32);
      placeBenchModel(bench.ox, bench.oz);
      if (state.mode !== 'building') timerEl.hidden = false;
    } else {
      bench.mode = 'done';
      finishBenchVisual();
      if (ss.state === 'building') save();
    }
  }
  refreshBuildMenu();


  var salvagePanel = createSalvagePanel({
    onMove() {
      if (bench.mode === 'done') enterBenchPlacement(true);
    },
    onClose() {
      bench.selected = false;
    },
  });

  function keepDynamic() {
    camp.root.traverse((o) => { o.matrixAutoUpdate = true; });
    scaffold.traverse((o) => { o.matrixAutoUpdate = true; });
    stashRoot.traverse((o) => { o.matrixAutoUpdate = true; });
    stashScaffold.traverse((o) => { o.matrixAutoUpdate = true; });
    benchRoot.traverse((o) => { o.matrixAutoUpdate = true; });
    benchScaffold.traverse((o) => { o.matrixAutoUpdate = true; });
    overlay.matrixAutoUpdate = true;
    // Dynamic neighbour groups are created after the initial freeze.
    neighbours.root.traverse((o) => { o.matrixAutoUpdate = true; });
    impactFX.mesh.matrixAutoUpdate = true;
  }

  return {
    keepDynamic,
    update,
    pointerDown,
    pointerMove,
    pointerUp,
    cancelDrag,
    hitsCamp,
    selectCamp,
    isPlacing: () => state.mode === 'placing' || stash.mode === 'placing' || bench.mode === 'placing',
    mode: () => state.mode,
    neighbours,
    audio,
    debug: state,
    stash,
    inventoryPanel,
    effects: {
      impact: impactFX.mesh,
      camp: camp.root,
      overlay,
      ghostColor,
    },
  };
}
