import * as THREE from 'three';
import { OBSTACLES, obstacleWorldCenter, buildStarterCamp } from './obstacles.js?v=camp-place-20261231';

// Data-driven buildings. Later HQ levels and a town centre slot into levels[].
export const BUILDINGS = {
  camp: {
    id: 'camp',
    name: 'Camp',
    role: 'hq',
    footprint: [4, 4],
    levels: [
      { level: 1, name: 'Camp (Level 1)', model: 'starter-camp', buildTime: 10 },
      { level: 2, name: 'Camp (Level 2)', model: null, buildTime: 30, comingSoon: true },
      { level: 3, name: 'Town Centre', model: null, buildTime: 60, comingSoon: true },
    ],
  },
};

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

  const blockers = obstacleRects();
  const def = BUILDINGS.camp;
  const fw = def.footprint[0];
  const fh = def.footprint[1];

  // Footprint overlay: one instanced mesh, 16 tiles.
  const tileGeo = new THREE.PlaneGeometry(0.92, 0.92);
  tileGeo.rotateX(-Math.PI * 0.5);
  const tileMat = new THREE.MeshBasicMaterial({
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    toneMapped: false,
  });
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

  // Dust puff
  const dust = [];
  const dustGeo = new THREE.SphereGeometry(0.22, 8, 6);
  for (let i = 0; i < 7; i++) {
    const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({
      color: '#cbb89a', transparent: true, opacity: 0, depthWrite: false,
    }));
    m.visible = false;
    m.raycast = () => {};
    scene.add(m);
    dust.push({ mesh: m, ox: Math.cos(i * 0.9) * 0.7, oz: Math.sin(i * 0.9) * 0.7 });
  }
  let dustT = -1;

  const storedMats = [];
  camp.root.traverse((o) => {
    if (!o.isMesh || !o.material) return;
    const mats = Array.isArray(o.material) ? o.material : [o.material];
    for (let i = 0; i < mats.length; i++) {
      storedMats.push({
        mat: mats[i],
        transparent: mats[i].transparent,
        opacity: mats[i].opacity,
        depthWrite: mats[i].depthWrite,
      });
    }
  });

  function setGhostLook(on, opacity) {
    for (let i = 0; i < storedMats.length; i++) {
      const s = storedMats[i];
      if (on) {
        s.mat.transparent = true;
        s.mat.opacity = opacity;
        s.mat.depthWrite = false;
      } else {
        s.mat.transparent = s.transparent;
        s.mat.opacity = s.opacity;
        s.mat.depthWrite = s.depthWrite;
      }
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
    '<button type="button" id="campUpgrade" disabled>Upgrade · Coming soon</button>',
    '<button type="button" id="campMove">Move</button>',
    '</div>',
  ].join('');
  document.body.appendChild(ui);

  const promptEl = document.getElementById('buildPrompt');
  const actionsEl = document.getElementById('placeActions');
  const confirmBtn = document.getElementById('placeConfirm');
  const cancelBtn = document.getElementById('placeCancel');
  const timerEl = document.getElementById('buildTimer');
  const timerText = document.getElementById('buildTimerText');
  const barFill = document.getElementById('buildBarFill');
  const cardEl = document.getElementById('campCard');
  const cardName = document.getElementById('campCardName');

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
    return false;
  }

  function refreshOverlay() {
    let all = true;
    let i = 0;
    for (let z = 0; z < fh; z++) {
      for (let x = 0; x < fw; x++) {
        const tx = state.ox + x;
        const tz = state.oz + z;
        const blocked = tileBlocked(tx, tz);
        if (blocked) all = false;
        dummy.position.set(tx + 0.5, getTerrainHeight(tx + 0.5, tz + 0.5) + 0.04, tz + 0.5);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        overlay.setMatrixAt(i, dummy.matrix);
        overlay.setColorAt(i, blocked ? red : green);
        i++;
      }
    }
    overlay.instanceMatrix.needsUpdate = true;
    overlay.instanceColor.needsUpdate = true;
    state.valid = all;
    confirmBtn.disabled = !all;
    confirmBtn.classList.toggle('bad', !all);
  }

  function placeModel(ox, oz) {
    const c = centerOf(ox, oz);
    camp.root.position.set(c.x, getTerrainHeight(c.x, c.z), c.z);
    camp.root.rotation.y = 0.15;
    camp.root.updateMatrix();
    scaffold.position.copy(camp.root.position);
    scaffold.updateMatrix();
  }

  function save() {
    if (state.mode !== 'building' && state.mode !== 'done') {
      try { localStorage.removeItem(SAVE_KEY); } catch (_) {}
      return;
    }
    const data = {
      buildings: [{
        type: 'camp',
        level: state.level,
        ox: state.ox,
        oz: state.oz,
        state: state.mode === 'building' ? 'building' : 'done',
        finishAt: state.finishAt,
      }],
    };
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (_) {}
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      const data = JSON.parse(raw);
      const b = data && data.buildings && data.buildings[0];
      if (!b || b.type !== 'camp') return null;
      return b;
    } catch (_) {
      return null;
    }
  }

  function showPrompt(on) {
    promptEl.hidden = !on;
  }

  function enterPlacement(fromMove) {
    state.moving = !!fromMove;
    state.prevOx = state.ox;
    state.prevOz = state.oz;
    state.mode = 'placing';
    state.selected = false;
    cardEl.hidden = true;
    timerEl.hidden = true;
    showPrompt(false);
    actionsEl.hidden = false;
    overlay.visible = true;
    scaffold.visible = false;
    camp.root.visible = true;
    setGhostLook(true, 0.5);
    setFireVisible(false);
    placeModel(state.ox, state.oz);
    refreshOverlay();
    renderer.shadowMap.needsUpdate = true;
  }

  function cancelPlacement() {
    state.dragging = false;
    actionsEl.hidden = true;
    overlay.visible = false;
    if (state.moving) {
      state.ox = state.prevOx;
      state.oz = state.prevOz;
      state.moving = false;
      finishVisual(true);
      state.mode = 'done';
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
    setFireVisible(true);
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
    save();
    renderer.shadowMap.needsUpdate = true;
  }

  function completeConstruction() {
    state.mode = 'done';
    timerEl.hidden = true;
    finishVisual(false);
    state.fireLit = 0;
    dustT = 0;
    const c = centerOf(state.ox, state.oz);
    for (let i = 0; i < dust.length; i++) {
      dust[i].mesh.visible = true;
      dust[i].mesh.position.set(c.x + dust[i].ox, 0.25, c.z + dust[i].oz);
    }
    save();
  }

  function confirmPlacement() {
    if (!state.valid) return;
    if (state.moving) {
      state.moving = false;
      state.mode = 'done';
      actionsEl.hidden = true;
      overlay.visible = false;
      finishVisual(true);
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
    if (state.mode !== 'done') return;
    enterPlacement(true);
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
    placeModel(ox, oz);
    refreshOverlay();
  }

  function pointerDown(e, pointerCount) {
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
    if (!state.dragging || e.pointerId !== state.dragId) return false;
    if (!screenToGround(e.clientX, e.clientY)) return true;
    snapFromGround(hit.x + state.grabDX, hit.z + state.grabDZ);
    return true;
  }

  function pointerUp(e) {
    if (!state.dragging || (e && e.pointerId !== state.dragId)) return false;
    state.dragging = false;
    state.dragId = -1;
    return true;
  }

  function cancelDrag() {
    state.dragging = false;
    state.dragId = -1;
  }

  function hitsCamp(clientX, clientY) {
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

  function selectCamp(on) {
    state.selected = on;
    if (!on || (state.mode !== 'done' && state.mode !== 'building')) {
      cardEl.hidden = true;
      return;
    }
    const spec = levelDef('camp', state.level);
    cardName.textContent = spec.name;
    cardEl.hidden = false;
    document.getElementById('campMove').hidden = state.mode !== 'done';
  }

  function worldToScreen(x, y, z) {
    proj.set(x, y, z).project(camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: (proj.x * 0.5 + 0.5) * rect.width + rect.left,
      y: (-proj.y * 0.5 + 0.5) * rect.height + rect.top,
    };
  }

  let lastTimerLabel = '';
  function update(time, dt) {
    if (state.mode === 'building') {
      const spec = levelDef('camp', state.level);
      const remain = Math.max(0, (state.finishAt - Date.now()) / 1000);
      const label = Math.ceil(remain) + 's';
      if (label !== lastTimerLabel) {
        timerText.textContent = label;
        lastTimerLabel = label;
      }
      const p = 1 - remain / spec.buildTime;
      barFill.style.width = Math.round(Math.max(0, Math.min(1, p)) * 100) + '%';
      if (remain <= 0) completeConstruction();
    }

    if (state.mode === 'done' && state.fireLit < 1) {
      state.fireLit = Math.min(1, state.fireLit + dt * 1.4);
    }

    if (dustT >= 0) {
      dustT += dt;
      const k = dustT / 0.9;
      for (let i = 0; i < dust.length; i++) {
        const m = dust[i].mesh;
        if (k >= 1) {
          m.visible = false;
          continue;
        }
        m.position.y = 0.2 + k * 0.7;
        const s = 0.6 + k * 1.6;
        m.scale.set(s, s * 0.7, s);
        m.material.opacity = 0.55 * (1 - k);
      }
      if (k >= 1) dustT = -1;
    }

    const c = centerOf(state.ox, state.oz);
    if (state.mode === 'placing') {
      const s = worldToScreen(c.x, 0.2, c.z + fh * 0.55);
      actionsEl.style.transform = 'translate(' + Math.round(s.x) + 'px,' + Math.round(s.y) + 'px)';
    }
    if (state.mode === 'building') {
      const s = worldToScreen(c.x, 2.6, c.z);
      timerEl.style.transform = 'translate(' + Math.round(s.x) + 'px,' + Math.round(s.y) + 'px)';
    }
    if (state.selected && !cardEl.hidden) {
      const s = worldToScreen(c.x, 0.1, c.z + fh * 0.62);
      cardEl.style.transform = 'translate(' + Math.round(s.x) + 'px,' + Math.round(s.y) + 'px)';
    }

    if (camp.root.visible && (state.mode === 'done')) {
      camp.update(time, camera);
      if (state.fireLit < 1) camp.fireLight.intensity *= state.fireLit;
    }
  }

  // Restore
  const saved = load();
  if (saved) {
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
      if (saved.state === 'building') save();
    }
  } else {
    showPrompt(true);
  }

  function keepDynamic() {
    scene.traverse((o) => {
      if (o === camp.root || o === overlay || o === scaffold) o.matrixAutoUpdate = true;
    });
    camp.root.traverse((o) => { o.matrixAutoUpdate = true; });
    scaffold.traverse((o) => { o.matrixAutoUpdate = true; });
    overlay.matrixAutoUpdate = true;
    for (let i = 0; i < dust.length; i++) dust[i].mesh.matrixAutoUpdate = true;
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
    isPlacing: () => state.mode === 'placing',
    mode: () => state.mode,
    debug: state,
  };
}
