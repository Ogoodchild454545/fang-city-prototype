import * as THREE from 'three';
import { OBSTACLES, obstacleWorldCenter, buildStarterCamp } from './obstacles.js?v=trail-20261231';
import { createImpactFX } from './building-fx.js?v=camp-fx-20261231';
import { createBuildingAudio } from './building-audio.js?v=trail-20261231';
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
    '<button type="button" id="campUpgrade" disabled>Upgrade · Coming soon</button>',
    '<button type="button" id="campMove">Move</button>',
    '</div>',
    '<button type="button" id="buildMute" class="build-cream">Sound: on</button>',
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
        dummy.position.set(x + 0.5 - fw * 0.5, getTerrainHeight(tx + 0.5, tz + 0.5) + 0.045, z + 0.5 - fh * 0.5);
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
    state.valid = all;
    ghostColor.value.copy(all ? green : red);
    if (!all) {
      for (let k = 0; k < fw * fh; k++) overlay.setColorAt(k, red);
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
      footprint: spec.footprint || def.footprint,
    }, spec.onComplete || def.onComplete, instant);
  }

  function enterPlacement(fromMove) {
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
    timerEl.hidden = true;
    finishVisual(false);
    startDrop(2);
    save();
  }

  function land() {
    impactFX.burst(baseX, baseY, baseZ, fw * 0.5, fh * 0.5, dropKind === 2 ? 1 : 0.8);
    groundRippleT = 0;
    if (groundImpact) groundImpact.value.set(baseX, baseZ, Math.max(fw, fh) * 0.5, 0);
    audio.play('wood-thunk', 0.62 * (0.3 + 0.7 * soundLevel()), 1.0);
    if (dropKind === 2) {
      setFireVisible(true);
      audio.play('fire-ignite', 0.36 * (0.3 + 0.7 * soundLevel()));
      growNeighbours(false);
    }
    if (dropKind === 3) growNeighbours(false);
    renderer.shadowMap.needsUpdate = true;
  }

  function confirmPlacement() {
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
    targetX = ox + fw * 0.5;
    targetZ = oz + fh * 0.5;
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
      audio.stopSelectedFire();
      return;
    }
    if (state.mode === 'done') audio.playSelectedFire();
    const spec = levelDef('camp', state.level);
    cardName.textContent = spec.name;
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
      growNeighbours(true);
      if (saved.state === 'building') save();
    }
  } else {
    showPrompt(true);
  }

  function keepDynamic() {
    camp.root.traverse((o) => { o.matrixAutoUpdate = true; });
    scaffold.traverse((o) => { o.matrixAutoUpdate = true; });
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
    isPlacing: () => state.mode === 'placing',
    mode: () => state.mode,
    neighbours,
    audio,
    debug: state,
    effects: {
      impact: impactFX.mesh,
      camp: camp.root,
      overlay,
      ghostColor,
    },
  };
}
