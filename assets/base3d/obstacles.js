import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { loadKitAsset } from '../kit/kit.js?v=camp-20261231b';

// ============================================================================
// STAGE 2 OBSTACLE DATA (44x44 GRID ALIGNED, 1 TILE = 1.0 WORLD UNIT)
// gx, gz in [0..43]; world center = (gx - 22 + w*0.5, gz - 22 + h*0.5)
// ============================================================================
export const OBSTACLES = [
  {
    id: 'obs_garage',
    type: 'derelict_garage',
    kitId: 'brick-lockup',
    name: 'Boarded Brick Lock-Up',
    action: 'Clear for brick & scrap metal',
    gx: 5, gz: 5, w: 4, h: 4,
    rotation: 0,
    zone: 'yard',
  },
  {
    id: 'obs_shed',
    type: 'derelict_shed',
    kitId: 'collapsed-brick-shed',
    name: 'Collapsed Brick Shed',
    action: 'Clear for brick & salvaged timber',
    gx: 35, gz: 6, w: 3, h: 3,
    rotation: -Math.PI * 0.5,
    zone: 'yard',
  },
  {
    id: 'obs_gatehouse',
    type: 'derelict_gatehouse',
    kitId: 'yard-office-gatehouse',
    name: 'Abandoned Yard Office',
    action: 'Clear for concrete & scrap steel',
    gx: 35, gz: 26, w: 3, h: 3,
    rotation: Math.PI,
    zone: 'yard',
  },
  {
    id: 'obs_cont_red',
    type: 'container_ajar',
    kitId: 'shipping-container-red',
    name: 'Rusted Shipping Container',
    action: 'Clear for scrap steel & crates',
    gx: 5, gz: 31, w: 5, h: 2,
    rotation: 0.03,
    color: '#9e3e2f',
    zone: 'yard',
  },
  {
    id: 'obs_cont_stack',
    type: 'container_stack',
    kitId: 'shipping-container-stack',
    name: 'Stacked Cargo Containers',
    action: 'Clear for heavy scrap steel',
    gx: 32, gz: 32, w: 5, h: 2,
    rotation: -0.02,
    color: '#3c6b73',
    topColor: '#b38936',
    zone: 'yard',
  },
  {
    id: 'obs_pallets',
    type: 'dock_drums',
    kitId: 'dock-drums-pallets',
    name: 'Oil Drums & Timber Pallets',
    action: 'Clear for salvage & timber',
    gx: 29, gz: 32, w: 2, h: 2,
    rotation: 0.12,
    zone: 'yard',
  },
  {
    id: 'obs_cont_quay',
    type: 'container_single',
    kitId: 'shipping-container-navy',
    name: 'Weathered Dock Container',
    action: 'Clear for scrap steel',
    gx: 4, gz: 39, w: 5, h: 2,
    rotation: -0.015,
    color: '#3d4f60',
    zone: 'quay',
  },
  {
    id: 'obs_boat_beached',
    type: 'boat_beached',
    kitId: 'beached-fishing-boat',
    name: 'Rotting Fishing Boat',
    action: 'Clear for timber & marine scrap',
    gx: 15, gz: 39, w: 6, h: 3,
    rotation: 0.05,
    zone: 'quay',
  },
  {
    id: 'obs_boat_sunk',
    type: 'boat_sunk',
    kitId: 'sunk-harbour-tug',
    name: 'Half-Sunk Harbour Tug',
    action: 'Salvage for heavy steel',
    gx: 22, gz: 45, w: 7, h: 3,
    rotation: 0.12,
    zone: 'water',
    inWater: true,
  },
];

export function obstacleWorldCenter(obs) {
  return {
    x: obs.gx - 22 + obs.w * 0.5,
    z: obs.gz - 22 + obs.h * 0.5,
  };
}

// ============================================================================
// GEOMETRY HELPERS (WORLD-SPACE UVS + SAFE MERGING)
// ============================================================================
function ensureUv2(geo) {
  if (!geo.attributes.uv2 && geo.attributes.uv) {
    geo.setAttribute('uv2', geo.attributes.uv.clone());
  }
  return geo;
}

function makeBox(w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, uvScale = 0.5) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  const dims = [
    [d, h], [d, h],
    [w, d], [w, d],
    [w, h], [w, h],
  ];
  for (let f = 0; f < 6; f++) {
    const [su, sv] = dims[f];
    for (let v = 0; v < 4; v++) {
      const idx = f * 4 + v;
      uv.setXY(idx, uv.getX(idx) * su * uvScale, uv.getY(idx) * sv * uvScale);
    }
  }
  ensureUv2(g);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g.index ? g.toNonIndexed() : g;
}

function makeCyl(rt, rb, h, segs, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.CylinderGeometry(rt, rb, h, segs);
  ensureUv2(g);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g.index ? g.toNonIndexed() : g;
}

function makeTorus(r, tube, rSeg, tSeg, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.TorusGeometry(r, tube, rSeg, tSeg);
  ensureUv2(g);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1)
  );
  g.applyMatrix4(m);
  return g.index ? g.toNonIndexed() : g;
}

function makeDodeca(r, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const g = new THREE.DodecahedronGeometry(r, 0);
  ensureUv2(g);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(sx, sy, sz)
  );
  g.applyMatrix4(m);
  return g.index ? g.toNonIndexed() : g;
}

function mergeBucket(list) {
  if (!list || list.length === 0) return null;
  const cleaned = list.map((g) => {
    const ng = g.index ? g.toNonIndexed() : g;
    if (!ng.attributes.normal) ng.computeVertexNormals();
    if (!ng.attributes.uv) {
      const cnt = ng.attributes.position.count;
      ng.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cnt * 2), 2));
    }
    if (!ng.attributes.uv2) {
      ng.setAttribute('uv2', ng.attributes.uv.clone());
    }
    for (const k of Object.keys(ng.attributes)) {
      if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'uv2') {
        ng.deleteAttribute(k);
      }
    }
    return ng;
  });
  const merged = mergeGeometries(cleaned, false);
  for (const g of cleaned) g.dispose();
  return merged;
}

class MeshCollector {
  constructor() {
    this.buckets = new Map();
  }
  add(matKey, geo) {
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(geo);
  }
  buildInto(group, materials, obsMeta) {
    for (const [matKey, geos] of this.buckets.entries()) {
      const merged = mergeBucket(geos);
      if (!merged) continue;
      const mat = materials[matKey];
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      mesh.userData.obstacleId = obsMeta.id;
      group.add(mesh);
    }
  }
}

// ============================================================================
// WET-RAIN & GRIME PBR MATERIAL FACTORY (SHARED BY ALL OBSTACLES)
// ============================================================================
function createWetPBRMaterial(opts, sharedUniforms, waterY) {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(opts.color || '#ffffff'),
    map: opts.alb || null,
    normalMap: opts.nrm || null,
    normalScale: new THREE.Vector2(opts.nrmScale ?? 1.0, opts.nrmScale ?? 1.0),
    aoMap: opts.orm || null,
    aoMapIntensity: opts.aoIntensity ?? 0.78,
    roughnessMap: opts.orm || null,
    roughness: opts.roughness ?? 0.76,
    metalnessMap: opts.useMetalMap ? (opts.orm || null) : null,
    metalness: opts.metalness ?? 0.0,
    envMapIntensity: opts.envIntensity ?? 1.15,
    side: opts.doubleSide ? THREE.DoubleSide : THREE.FrontSide,
  });

  const isWaterAsset = !!opts.waterline;
  const wetStrength = opts.wetStrength ?? 1.0;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uRain = sharedUniforms.uRain;
    shader.uniforms.uWaterY = { value: waterY };
    shader.uniforms.uWetStrength = { value: wetStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vObsWPos;
        varying vec3 vObsWNrm;`
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vObsWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vObsWNrm = normalize(mat3(modelMatrix) * objectNormal);`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uRain;
        uniform float uWaterY;
        uniform float uWetStrength;
        varying vec3 vObsWPos;
        varying vec3 vObsWNrm;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float obsUp = smoothstep(0.30, 0.85, vObsWNrm.y);
        float streakVal = sin(vObsWPos.x * 7.3 + vObsWPos.z * 5.1) * 0.5 + 0.5;
        float rainStreak = (1.0 - obsUp) * smoothstep(0.45, 0.92, streakVal) * 0.11 * uRain;
        float baseDamp = 1.0 - smoothstep(0.0, 0.55, max(0.0, vObsWPos.y));
        diffuseColor.rgb *= mix(1.0, 0.78, baseDamp * 0.58);
        diffuseColor.rgb *= mix(1.0, 0.88, obsUp * uRain * 0.55 * uWetStrength);
        diffuseColor.rgb *= (1.0 - rainStreak);
        ${isWaterAsset ? `
        float hW = vObsWPos.y - uWaterY;
        float tideWet = 1.0 - smoothstep(0.12, 0.52, hW);
        float tideAlgae = (1.0 - smoothstep(0.03, 0.30, hW)) * smoothstep(-0.30, 0.03, hW);
        diffuseColor.rgb *= mix(1.0, 0.58, tideWet);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.25, 0.09), tideAlgae * 0.68);
        ` : ''}
        `
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float rUp = smoothstep(0.35, 0.85, vObsWNrm.y);
        float rSide = (1.0 - rUp) * 0.32;
        float wetRough = mix(roughnessFactor, 0.18, (rUp * 0.84 + rSide * 0.34) * uRain * uWetStrength);
        roughnessFactor = clamp(wetRough, 0.15, 0.95);
        ${isWaterAsset ? `
        float rHW = vObsWPos.y - uWaterY;
        float rTW = 1.0 - smoothstep(0.10, 0.48, rHW);
        roughnessFactor = mix(roughnessFactor, 0.18, rTW * 0.72);
        ` : ''}
        `
      );
  };
  return mat;
}

// ============================================================================
// CUSTOM PROCEDURAL LOFTED HULL BUILDER (REAL CURVED BOATS)
// ============================================================================
function buildLoftedHullGeo({
  length, beam, depth, draftOffset = 0,
  bowSharpness = 1.6, sternWidth = 0.58, sheerBow = 0.32, sheerStern = 0.16,
  stations = 14, profileSteps = 7, wallThick = 0.09, openTop = true,
  vMin = 0.0, vMax = 1.0
}) {
  const positions = [];
  const normals = [];
  const uvs = [];

  function sampleStation(u) {
    const x = (u - 0.5) * length;
    let halfB;
    if (u < 0.55) {
      const t = u / 0.55;
      halfB = (sternWidth + (1.0 - sternWidth) * Math.sin(t * Math.PI * 0.5)) * (beam * 0.5);
    } else {
      const t = (1.0 - u) / 0.45;
      halfB = Math.pow(Math.max(0, t), 1.0 / bowSharpness) * (beam * 0.5);
    }
    const sheer = Math.pow(Math.max(0, u - 0.45) / 0.55, 2.0) * sheerBow +
                  Math.pow(Math.max(0, 0.45 - u) / 0.45, 2.0) * sheerStern;
    const keelY = draftOffset + Math.pow(Math.max(0, u - 0.65) / 0.35, 2.2) * (depth * 0.38);
    const gunwaleY = draftOffset + depth + sheer;
    return { x, halfB, keelY, gunwaleY };
  }

  function hullPoint(st, v, side, inset = 0) {
    const flare = Math.pow(v, 0.62);
    const b = Math.max(0.015, st.halfB * flare - inset * (0.5 + 0.5 * v));
    const y = st.keelY + (st.gunwaleY - st.keelY) * Math.pow(v, 1.15) + inset * (1.0 - v) * 0.6;
    return new THREE.Vector3(st.x, y, side * b);
  }

  function pushQuad(a, b, c, d, u0, u1, v0, v1) {
    const ab = new THREE.Vector3().subVectors(b, a);
    const ac = new THREE.Vector3().subVectors(c, a);
    const n = new THREE.Vector3().crossVectors(ab, ac).normalize();
    const pts = [a, b, c, a, c, d];
    const uvPts = [[u0, v0], [u1, v0], [u1, v1], [u0, v0], [u1, v1], [u0, v1]];
    for (let i = 0; i < 6; i++) {
      positions.push(pts[i].x, pts[i].y, pts[i].z);
      normals.push(n.x, n.y, n.z);
      uvs.push(uvPts[i][0], uvPts[i][1]);
    }
  }

  const stList = [];
  for (let i = 0; i <= stations; i++) stList.push(sampleStation(i / stations));

  for (let i = 0; i < stations; i++) {
    const s0 = stList[i], s1 = stList[i + 1];
    const u0 = (i / stations) * 3.0;
    const u1 = ((i + 1) / stations) * 3.0;
    for (let j = 0; j < profileSteps; j++) {
      const vj0 = vMin + (vMax - vMin) * (j / profileSteps);
      const vj1 = vMin + (vMax - vMin) * ((j + 1) / profileSteps);
      for (const side of [-1, 1]) {
        const o00 = hullPoint(s0, vj0, side, 0);
        const o10 = hullPoint(s1, vj0, side, 0);
        const o11 = hullPoint(s1, vj1, side, 0);
        const o01 = hullPoint(s0, vj1, side, 0);
        if (side > 0) pushQuad(o00, o10, o11, o01, u0, u1, vj0, vj1);
        else pushQuad(o00, o01, o11, o10, u0, u1, vj0, vj1);

        if (openTop) {
          const i00 = hullPoint(s0, vj0, side, wallThick);
          const i10 = hullPoint(s1, vj0, side, wallThick);
          const i11 = hullPoint(s1, vj1, side, wallThick);
          const i01 = hullPoint(s0, vj1, side, wallThick);
          if (side > 0) pushQuad(i00, i01, i11, i10, u0, u1, vj0, vj1);
          else pushQuad(i00, i10, i11, i01, u0, u1, vj0, vj1);
        }
      }
    }
    if (vMax >= 0.99) {
      if (openTop) {
        for (const side of [-1, 1]) {
          const o0 = hullPoint(s0, 1, side, 0);
          const o1 = hullPoint(s1, 1, side, 0);
          const i1 = hullPoint(s1, 1, side, wallThick);
          const i0 = hullPoint(s0, 1, side, wallThick);
          if (side > 0) pushQuad(o0, o1, i1, i0, u0, u1, 0, 0.2);
          else pushQuad(o0, i0, i1, o1, u0, u1, 0, 0.2);
        }
      } else {
        const l0 = hullPoint(s0, 1, -1, 0);
        const l1 = hullPoint(s1, 1, -1, 0);
        const r1 = hullPoint(s1, 1, 1, 0);
        const r0 = hullPoint(s0, 1, 1, 0);
        pushQuad(l0, r0, r1, l1, u0, u1, 0, 1);
      }
    }
  }

  // Stern transom plate
  const st0 = stList[0];
  for (let j = 0; j < profileSteps; j++) {
    const vj0 = vMin + (vMax - vMin) * (j / profileSteps);
    const vj1 = vMin + (vMax - vMin) * ((j + 1) / profileSteps);
    const pL0 = hullPoint(st0, vj0, -1, 0);
    const pR0 = hullPoint(st0, vj0,  1, 0);
    const pR1 = hullPoint(st0, vj1,  1, 0);
    const pL1 = hullPoint(st0, vj1, -1, 0);
    pushQuad(pL0, pL1, pR1, pR0, 0, 1, vj0, vj1);
    if (openTop) {
      const iL0 = hullPoint(st0, vj0, -1, wallThick);
      const iR0 = hullPoint(st0, vj0,  1, wallThick);
      const iR1 = hullPoint(st0, vj1,  1, wallThick);
      const iL1 = hullPoint(st0, vj1, -1, wallThick);
      pushQuad(iL0, iR0, iR1, iL1, 0, 1, vj0, vj1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('uv2', new THREE.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

// ============================================================================
// 1. DERELICT BOARDED BRICK LOCK-UP / GARAGE (4x4 TILES)
// ============================================================================
function buildDerelictGarage(c) {
  const W = 3.55, D = 3.55, H = 2.50;
  // Cracked concrete foundation plinth + front apron ramp
  c.add('concrete', makeBox(W + 0.26, 0.22, D + 0.26, 0, 0.11, 0));
  c.add('concrete', makeBox(2.25, 0.10, 0.48, 0, 0.05, D * 0.5 + 0.28, 0.14, 0, 0));

  // Back wall (-Z) & Left wall (-X)
  c.add('brick', makeBox(W, H, 0.26, 0, 0.22 + H * 0.5, -D * 0.5 + 0.13, 0, 0, 0, 0.45));
  c.add('brick', makeBox(0.26, H, D - 0.52, -W * 0.5 + 0.13, 0.22 + H * 0.5, 0, 0, 0, 0, 0.45));

  // Right wall (+X) with recessed boarded window opening
  c.add('brick', makeBox(0.26, 0.90, D - 0.52, W * 0.5 - 0.13, 0.22 + 0.45, 0, 0, 0, 0, 0.45));
  c.add('brick', makeBox(0.26, 0.64, D - 0.52, W * 0.5 - 0.13, 0.22 + H - 0.32, 0, 0, 0, 0, 0.45));
  c.add('brick', makeBox(0.26, 0.96, 1.02, W * 0.5 - 0.13, 0.22 + 1.38, -1.0, 0, 0, 0, 0.45));
  c.add('brick', makeBox(0.26, 0.96, 1.02, W * 0.5 - 0.13, 0.22 + 1.38,  1.0, 0, 0, 0, 0.45));
  // Crisp stone window sill, lintel, dark interior backing & crooked weathered planks
  c.add('stoneTrim', makeBox(0.38, 0.11, 1.28, W * 0.5 - 0.09, 0.22 + 0.90, 0));
  c.add('stoneTrim', makeBox(0.36, 0.14, 1.32, W * 0.5 - 0.10, 0.22 + 1.86, 0));
  c.add('dark',      makeBox(0.08, 0.92, 1.06, W * 0.5 - 0.20, 0.22 + 1.38, 0));
  c.add('woodLight', makeBox(0.06, 0.18, 1.30, W * 0.5 + 0.01, 0.22 + 1.64, 0.02, 0.08, 0, 0));
  c.add('wood',      makeBox(0.06, 0.19, 1.32, W * 0.5 + 0.02, 0.22 + 1.36, -0.02, -0.05, 0, 0));
  c.add('woodLight', makeBox(0.06, 0.17, 1.26, W * 0.5 + 0.01, 0.22 + 1.10, 0.03, 0.12, 0, 0));
  c.add('wood',      makeBox(0.05, 0.15, 1.40, W * 0.5 + 0.05, 0.22 + 1.38, 0.0, 0.58, 0, 0));

  // Front wall (+Z): left/right piers + top header + steel I-beam lintel + weathered sign fascia
  c.add('brick',     makeBox(0.76, H, 0.28, -W * 0.5 + 0.38, 0.22 + H * 0.5, D * 0.5 - 0.14, 0, 0, 0, 0.45));
  c.add('brick',     makeBox(0.76, H, 0.28,  W * 0.5 - 0.38, 0.22 + H * 0.5, D * 0.5 - 0.14, 0, 0, 0, 0.45));
  c.add('brick',     makeBox(W - 1.52, 0.54, 0.28, 0, 0.22 + H - 0.27, D * 0.5 - 0.14, 0, 0, 0, 0.45));
  c.add('galvSteel', makeBox(2.30, 0.16, 0.36, 0, 0.22 + H - 0.54, D * 0.5 - 0.11));
  // Faded painted industrial fascia signboard above roller shutter + dead wall lamp bracket
  c.add('paintCream', makeBox(2.22, 0.34, 0.08, 0, 0.22 + H - 0.24, D * 0.5 + 0.04));
  c.add('rust',       makeBox(2.28, 0.05, 0.11, 0, 0.22 + H - 0.06, D * 0.5 + 0.04));
  c.add('rust',       makeBox(2.28, 0.05, 0.11, 0, 0.22 + H - 0.42, D * 0.5 + 0.04));
  // Dead industrial caged bulkhead lamp on right pier
  c.add('galvSteel',  makeBox(0.18, 0.26, 0.14, W * 0.5 - 0.46, 0.22 + 1.85, D * 0.5 + 0.05));

  // 4 Corner brick pilasters + stone pier caps
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      c.add('brick',     makeBox(0.38, H + 0.18, 0.38, sx * (W * 0.5 - 0.08), 0.22 + (H + 0.18) * 0.5, sz * (D * 0.5 - 0.08), 0, 0, 0, 0.45));
      c.add('stoneTrim', makeBox(0.45, 0.11, 0.45, sx * (W * 0.5 - 0.08), 0.22 + H + 0.23, sz * (D * 0.5 - 0.08)));
    }
  }

  // Dark shadowed garage interior + weathered crates/drum tucked inside
  c.add('dark',      makeBox(2.10, 1.95, 1.40, 0, 0.22 + 0.98, D * 0.5 - 0.85));
  c.add('woodLight', makeBox(0.68, 0.58, 0.62, -0.45, 0.22 + 0.29, D * 0.5 - 0.58, 0, 0.24, 0));
  c.add('drumRed',   makeCyl(0.24, 0.24, 0.72, 10, 0.42, 0.22 + 0.36, D * 0.5 - 0.62));

  // Half-jammed, crooked corrugated steel roller shutter door + guide tracks
  c.add('galvSteel', makeBox(0.08, 1.94, 0.10, -1.03, 0.22 + 0.97, D * 0.5 - 0.15));
  c.add('galvSteel', makeBox(0.08, 1.94, 0.10,  1.03, 0.22 + 0.97, D * 0.5 - 0.15));
  c.add('galvSteel', makeBox(2.04, 1.15, 0.07,  0.0,  0.22 + 1.40, D * 0.5 - 0.17, 0, 0, 0.075, 0.9));
  c.add('rust',      makeBox(2.08, 0.09, 0.13,  0.04, 0.22 + 0.83, D * 0.5 - 0.15, 0, 0, 0.075));

  // Parapet walls + lighter stone coping cap + recessed roof deck
  const parY = 0.22 + H;
  c.add('roof',      makeBox(W - 0.36, 0.14, D - 0.36, 0, parY - 0.05, 0, 0, 0, 0, 0.5));
  c.add('brick',     makeBox(W, 0.28, 0.22, 0, parY + 0.14, -D * 0.5 + 0.11, 0, 0, 0, 0.45));
  c.add('brick',     makeBox(W, 0.28, 0.22, 0, parY + 0.14,  D * 0.5 - 0.11, 0, 0, 0, 0.45));
  c.add('brick',     makeBox(0.22, 0.28, D - 0.44, -W * 0.5 + 0.11, parY + 0.14, 0, 0, 0, 0, 0.45));
  c.add('brick',     makeBox(0.22, 0.28, D - 0.44,  W * 0.5 - 0.11, parY + 0.14, 0, 0, 0, 0, 0.45));
  c.add('stoneTrim', makeBox(W + 0.12, 0.10, 0.32, 0, parY + 0.32, -D * 0.5 + 0.11));
  c.add('stoneTrim', makeBox(W + 0.12, 0.10, 0.32, 0, parY + 0.32,  D * 0.5 - 0.11));
  c.add('stoneTrim', makeBox(0.32, 0.10, D - 0.36, -W * 0.5 + 0.11, parY + 0.32, 0));
  c.add('stoneTrim', makeBox(0.32, 0.10, D - 0.36,  W * 0.5 - 0.11, parY + 0.32, 0));

  // Rooftop galvanized HVAC duct box, rusted flue pipe & downspout
  c.add('galvSteel', makeBox(0.82, 0.46, 0.66, -0.76, parY + 0.23, -0.60));
  c.add('rust',      makeBox(0.86, 0.08, 0.70, -0.76, parY + 0.48, -0.60));
  c.add('galvSteel', makeCyl(0.11, 0.12, 0.76, 10, 0.78, parY + 0.38, -0.72));
  c.add('rust',      makeCyl(0.24, 0.05, 0.11, 10, 0.78, parY + 0.78, -0.72));
  c.add('galvSteel', makeCyl(0.055, 0.055, H + 0.28, 8, -W * 0.5 - 0.05, 0.22 + H * 0.5, D * 0.5 - 0.28));

  // Richer creeping ivy/moss clusters along damp corner + 2 colourful rusted oil drums
  const ivyPts = [
    [-W * 0.5 - 0.05, 0.35, -0.9, 0.38], [-W * 0.5 - 0.05, 0.90, -1.2, 0.32],
    [-W * 0.5 - 0.04, 1.50, -1.45, 0.28], [-W * 0.5 - 0.04, 2.05, -1.55, 0.22],
    [-1.35, 0.34, -D * 0.5 - 0.05, 0.38], [-0.75, 0.62, -D * 0.5 - 0.05, 0.32],
    [1.48, 0.32, D * 0.5 + 0.04, 0.30], [1.65, 0.72, D * 0.5 - 0.05, 0.24],
  ];
  for (const [ix, iy, iz, ir] of ivyPts) {
    c.add('moss', makeDodeca(ir, ix, iy, iz, 1.1, 0.85, 0.7, ix * 2, iy, iz));
  }
  addOilDrum(c, 'drumBlue', W * 0.5 + 0.38, 0, D * 0.5 - 0.45, false);
  addOilDrum(c, 'drumRed',  W * 0.5 + 0.34, 0, D * 0.5 - 1.06, false);
}

// ============================================================================
// 2. COLLAPSED BRICK YARD SHED (3x3 TILES)
// ============================================================================
function buildCollapsedShed(c) {
  const W = 2.75, D = 2.75;
  c.add('concrete', makeBox(W + 0.22, 0.16, D + 0.22, 0, 0.08, 0));

  // Stepped jagged broken brick walls (taller standing corner for stronger silhouette)
  c.add('brick', makeBox(1.18, 2.30, 0.26, -0.78, 0.16 + 1.15, -D * 0.5 + 0.13, 0, 0, 0, 0.48));
  c.add('brick', makeBox(0.84, 1.72, 0.26,  0.18, 0.16 + 0.86, -D * 0.5 + 0.13, 0, 0, 0, 0.48));
  c.add('brick', makeBox(0.76, 1.02, 0.26,  0.98, 0.16 + 0.51, -D * 0.5 + 0.13, 0, 0, 0, 0.48));

  c.add('brick', makeBox(0.26, 2.38, 1.60, -W * 0.5 + 0.13, 0.16 + 1.19, -0.56, 0, 0, 0, 0.48));
  c.add('brick', makeBox(0.26, 1.80, 1.15, -W * 0.5 + 0.13, 0.16 + 0.90,  0.78, 0, 0, 0, 0.48));

  c.add('brick', makeBox(0.26, 0.95, 1.15,  W * 0.5 - 0.13, 0.16 + 0.475, -0.78, 0, 0, 0, 0.48));
  c.add('brick', makeBox(0.26, 0.52, 1.30,  W * 0.5 - 0.13, 0.16 + 0.26,   0.46, 0, 0, 0, 0.48));

  c.add('brick', makeBox(0.98, 1.82, 0.26, -W * 0.5 + 0.49, 0.16 + 0.91, D * 0.5 - 0.13, 0, 0, 0, 0.48));
  c.add('brick', makeBox(0.74, 0.68, 0.26,  W * 0.5 - 0.37, 0.16 + 0.34, D * 0.5 - 0.13, 0, 0, 0, 0.48));

  // Crooked hanging steel door
  c.add('galvSteel', makeBox(0.07, 1.56, 0.78, -0.34, 0.16 + 0.78, D * 0.5 + 0.22, 0.06, 0.42, -0.10));

  // Lighter weathered snapped timber rafters + fallen roof beams
  c.add('woodLight', makeBox(0.12, 0.15, 2.85, -0.96, 2.52, -0.05, 0.05, 0, 0));
  c.add('woodLight', makeBox(0.12, 0.15, 2.75, -0.24, 2.18, -0.10, 0.16, 0.06, -0.22));
  c.add('woodLight', makeBox(2.35, 0.11, 0.13, -0.18, 1.88, -0.65, 0, 0.05, -0.46));
  c.add('wood',      makeBox(2.20, 0.11, 0.13, -0.05, 1.60,  0.25, 0.08, -0.08, -0.58));
  c.add('woodLight', makeBox(1.95, 0.11, 0.13,  0.25, 0.80,  0.42, 0.12, 0.35, -0.42));

  // Partially caved-in corrugated iron roof sheets
  c.add('roof', makeBox(1.62, 0.06, 2.82, -0.68, 2.34, -0.05, 0.08, 0.02, -0.34, 0.75));
  c.add('roof', makeBox(1.22, 0.06, 1.60,  0.38, 0.84, -0.35, 0.18, 0.22, -0.62, 0.75));

  // High-contrast brick & pale concrete rubble chunks + moss clumps
  const rub = [
    [ 0.45, 0.28,  0.32, 0.34, 0.24, 0.30], [ 0.82, 0.24,  0.65, 0.28, 0.20, 0.26],
    [ 0.15, 0.26,  0.68, 0.30, 0.22, 0.26], [ 0.62, 0.36, -0.12, 0.36, 0.26, 0.32],
    [-0.12, 0.24,  0.18, 0.26, 0.20, 0.24], [ 1.15, 0.20,  0.12, 0.28, 0.18, 0.26],
    [ 0.35, 0.20,  1.30, 0.26, 0.16, 0.24], [ 0.98, 0.22, -0.78, 0.30, 0.20, 0.28],
  ];
  rub.forEach(([rx, ry, rz, sx, sy, sz], i) => {
    c.add(i % 2 === 0 ? 'brick' : 'stoneTrim', makeDodeca(1.0, rx, ry, rz, sx, sy, sz, i * 0.7, i * 1.1, i * 0.4));
  });
  c.add('moss', makeDodeca(0.35, -1.32, 0.26, -1.26, 1.2, 0.7, 1.0, 0.2, 0.5, 0.1));
  c.add('moss', makeDodeca(0.30,  0.74, 0.24,  0.90, 1.3, 0.6, 1.1, 0.1, 1.2, 0.2));
}

// ============================================================================
// 3. ABANDONED HARBOUR YARD OFFICE / WATCHBOX (3x3 TILES)
// ============================================================================
function buildGatehouse(c) {
  const W = 2.55, D = 2.45, H = 2.32;
  c.add('concrete',  makeBox(W + 0.26, 0.22, D + 0.26, 0, 0.11, 0));
  c.add('stoneTrim', makeBox(0.98, 0.14, 0.44, 0.55, 0.07, D * 0.5 + 0.25));

  // Lower brick dado walls (0.96m high) + stone sill band
  c.add('brick',     makeBox(W, 0.96, D, 0, 0.22 + 0.48, 0, 0, 0, 0, 0.45));
  c.add('stoneTrim', makeBox(W + 0.08, 0.08, D + 0.08, 0, 0.22 + 0.98, 0));

  // Upper pale weathered render piers & header (strong 3-tone architectural read!)
  const uY = 0.22 + 1.00;
  const uH = H - 1.00;
  c.add('stoneTrim', makeBox(W, 0.36, D, 0, 0.22 + H - 0.18, 0, 0, 0, 0, 0.45));
  c.add('stoneTrim', makeBox(W, uH - 0.36, 0.28, 0, uY + (uH - 0.36) * 0.5, -D * 0.5 + 0.14, 0, 0, 0, 0.45));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      c.add('stoneTrim', makeBox(0.32, uH - 0.36, 0.32, sx * (W * 0.5 - 0.16), uY + (uH - 0.36) * 0.5, sz * (D * 0.5 - 0.16), 0, 0, 0, 0.45));
    }
  }
  c.add('dark',      makeBox(W - 0.34, uH - 0.38, D - 0.34, 0, uY + (uH - 0.36) * 0.5, 0));
  c.add('galvSteel', makeBox(0.06, uH - 0.36, 0.08, 0, uY + (uH - 0.36) * 0.5, D * 0.5 - 0.10));
  c.add('galvSteel', makeBox(0.08, uH - 0.36, 0.06, -W * 0.5 + 0.10, uY + (uH - 0.36) * 0.5, 0));
  c.add('galvSteel', makeBox(0.08, uH - 0.36, 0.06,  W * 0.5 - 0.10, uY + (uH - 0.36) * 0.5, 0));

  // Diagonal weathered timber boards nailed across broken front window
  c.add('woodLight', makeBox(1.88, 0.16, 0.06, -0.05, uY + 0.56, D * 0.5 + 0.02, 0, 0, 0.14));
  c.add('wood',      makeBox(1.85, 0.15, 0.06,  0.04, uY + 0.32, D * 0.5 + 0.03, 0, 0, -0.09));

  // Steel side door + external fuse box & conduit
  c.add('galvSteel', makeBox(0.10, 1.84, 0.86, W * 0.5 + 0.02, 0.22 + 0.92, -0.35));
  c.add('galvSteel', makeBox(0.18, 0.44, 0.32, -W * 0.5 - 0.09, 1.38, -0.55));
  c.add('rust',      makeCyl(0.03, 0.03, 1.38, 6, -W * 0.5 - 0.06, 0.88, -0.55));

  // Overhanging sloped corrugated metal canopy roof + 2 rusted steel front posts
  c.add('roof', makeBox(W + 0.74, 0.10, D + 0.94, 0, 0.22 + H + 0.14, 0.22, 0.09, 0, 0, 0.55));
  c.add('rust', makeBox(W + 0.78, 0.12, 0.08, 0, 0.22 + H + 0.08, D * 0.5 + 0.67));
  c.add('rust', makeBox(0.11, H + 0.22, 0.11, -W * 0.5 - 0.18, (H + 0.22) * 0.5, D * 0.5 + 0.52));
  c.add('rust', makeBox(0.11, H + 0.22, 0.11,  W * 0.5 + 0.18, (H + 0.22) * 0.5, D * 0.5 + 0.52));

  c.add('moss', makeDodeca(0.30, -W * 0.5 - 0.05, 0.24, -0.95, 1.0, 0.75, 1.2, 0.3, 0.2, 0));
  c.add('moss', makeDodeca(0.26,  0.85, 0.22, -D * 0.5 - 0.05, 1.2, 0.7, 0.9, 0, 0.8, 0.2));
}

// ============================================================================
// 4. ISO SHIPPING CONTAINER (20FT, CORRUGATION + CORNER CASTINGS + STENCILS)
// ============================================================================
function addContainerGeometry(c, matKey, opts = {}) {
  const L = 4.65, H = 2.08, W = 1.92;
  const ox = opts.ox || 0, oy = opts.oy || 0, oz = opts.oz || 0;
  const ry = opts.ry || 0;
  const ajar = !!opts.ajar;

  const tempC = new MeshCollector();

  // Structural corner posts & top/bottom longitudinal rails + corner castings
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      tempC.add('rust', makeBox(0.14, H, 0.14, sx * (L * 0.5 - 0.07), H * 0.5, sz * (W * 0.5 - 0.07)));
      tempC.add('galvSteel', makeBox(0.19, 0.19, 0.19, sx * (L * 0.5 - 0.07), 0.095, sz * (W * 0.5 - 0.07)));
      tempC.add('galvSteel', makeBox(0.19, 0.19, 0.19, sx * (L * 0.5 - 0.07), H - 0.095, sz * (W * 0.5 - 0.07)));
    }
    tempC.add('rust', makeBox(0.14, 0.15, W, sx * (L * 0.5 - 0.07), 0.075, 0));
    tempC.add('rust', makeBox(0.14, 0.15, W, sx * (L * 0.5 - 0.07), H - 0.075, 0));
  }
  for (const sz of [-1, 1]) {
    tempC.add('rust', makeBox(L, 0.15, 0.12, 0, 0.075, sz * (W * 0.5 - 0.06)));
    tempC.add('rust', makeBox(L, 0.14, 0.12, 0, H - 0.07, sz * (W * 0.5 - 0.06)));
    // Forklift pocket dark cutouts along bottom rail
    tempC.add('dark', makeBox(0.36, 0.11, 0.14, -0.78, 0.075, sz * (W * 0.5 - 0.055)));
    tempC.add('dark', makeBox(0.36, 0.11, 0.14,  0.78, 0.075, sz * (W * 0.5 - 0.055)));
    // Subtle weathered cream cargo ID stencil patch near upper-right corner
    tempC.add('paintCream', makeBox(0.76, 0.14, 0.03, -L * 0.5 + 0.68, H - 0.34, sz * (W * 0.5 - 0.04)));
    tempC.add('paintCream', makeBox(0.42, 0.08, 0.03,  L * 0.5 - 0.55, H - 0.34, sz * (W * 0.5 - 0.04)));
  }

  if (!ajar) {
    tempC.add(matKey, makeBox(L - 0.14, H - 0.24, W - 0.12, 0, H * 0.5, 0, 0, 0, 0, 0.55));
  } else {
    tempC.add(matKey, makeBox(L - 0.16, 0.12, W - 0.14, 0, 0.14, 0, 0, 0, 0, 0.5));
    tempC.add(matKey, makeBox(L - 0.16, 0.12, W - 0.14, 0, H - 0.14, 0, 0, 0, 0, 0.5));
    tempC.add(matKey, makeBox(L - 0.16, H - 0.24, 0.10, 0, H * 0.5, -W * 0.5 + 0.11, 0, 0, 0, 0.55));
    tempC.add(matKey, makeBox(L - 0.16, H - 0.24, 0.10, 0, H * 0.5,  W * 0.5 - 0.11, 0, 0, 0, 0.55));
    tempC.add(matKey, makeBox(0.10, H - 0.24, W - 0.16, -L * 0.5 + 0.11, H * 0.5, 0, 0, 0, 0, 0.55));
    tempC.add('dark', makeBox(L - 0.45, H - 0.42, W - 0.34, -0.15, H * 0.5, 0));
    // Brighter weathered wooden cargo crates clearly visible inside the open door!
    tempC.add('woodLight', makeBox(0.95, 0.85, 0.88, L * 0.5 - 0.85, 0.62, -0.14, 0, 0.14, 0));
    tempC.add('woodLight', makeBox(0.68, 0.55, 0.64, L * 0.5 - 1.48, 0.48,  0.26, 0, -0.22, 0));
    // Extra drum & wooden crate right outside the open container mouth
    addOilDrum(tempC, 'drumBlue', L * 0.5 + 0.52, 0, -0.45, false);
    tempC.add('woodLight', makeBox(0.64, 0.52, 0.58, L * 0.5 + 0.48, 0.26, 0.32, 0, 0.35, 0));
  }

  // Real 3D protruding roof ribs for crisp wet specular highlights
  const numRibs = 11;
  for (let i = 0; i < numRibs; i++) {
    const rx = -L * 0.42 + (i / (numRibs - 1)) * (L * 0.84);
    tempC.add(matKey, makeBox(0.16, 0.045, W - 0.26, rx, H - 0.05, 0, 0, 0, 0, 0.5));
  }

  // Rear cargo doors (+X end) with galvanized vertical locking rods
  const doorW = (W - 0.26) * 0.5;
  const doorH = H - 0.26;
  tempC.add(matKey,    makeBox(0.08, doorH, doorW - 0.02, L * 0.5 - 0.08, H * 0.5, -doorW * 0.5, 0, 0, 0, 0.55));
  tempC.add('galvSteel', makeCyl(0.024, 0.024, doorH - 0.08, 6, L * 0.5 - 0.02, H * 0.5, -doorW * 0.35));
  tempC.add('galvSteel', makeCyl(0.024, 0.024, doorH - 0.08, 6, L * 0.5 - 0.02, H * 0.5, -doorW * 0.72));

  if (!ajar) {
    tempC.add(matKey,    makeBox(0.08, doorH, doorW - 0.02, L * 0.5 - 0.08, H * 0.5, doorW * 0.5, 0, 0, 0, 0.55));
    tempC.add('galvSteel', makeCyl(0.024, 0.024, doorH - 0.08, 6, L * 0.5 - 0.02, H * 0.5, doorW * 0.35));
    tempC.add('galvSteel', makeCyl(0.024, 0.024, doorH - 0.08, 6, L * 0.5 - 0.02, H * 0.5, doorW * 0.72));
  } else {
    const hingeX = L * 0.5 - 0.06, hingeZ = W * 0.5 - 0.13;
    const ang = 1.92;
    const cx = hingeX + Math.sin(ang) * (doorW * 0.5);
    const cz = hingeZ - Math.cos(ang) * (doorW * 0.5);
    tempC.add(matKey,    makeBox(0.08, doorH, doorW - 0.02, cx, H * 0.5, cz, 0, -ang, 0, 0.55));
    tempC.add('galvSteel', makeCyl(0.024, 0.024, doorH - 0.08, 6, cx + Math.cos(ang) * 0.05, H * 0.5, cz + Math.sin(ang) * 0.05));
  }

  const xf = new THREE.Matrix4().compose(
    new THREE.Vector3(ox, oy, oz),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  for (const [k, geos] of tempC.buckets.entries()) {
    for (const g of geos) {
      g.applyMatrix4(xf);
      c.add(k, g);
    }
  }
}

function addOilDrum(c, matKey, x, y, z, tipped = false, ry = 0) {
  const rx = tipped ? Math.PI * 0.5 : 0;
  const cy = tipped ? y + 0.27 : y + 0.43;
  c.add(matKey, makeCyl(0.26, 0.26, 0.86, 12, x, cy, z, rx, ry, 0));
  if (!tipped) {
    c.add('galvSteel', makeTorus(0.266, 0.018, 6, 14, x, y + 0.28, z, Math.PI * 0.5, 0, 0));
    c.add('galvSteel', makeTorus(0.266, 0.018, 6, 14, x, y + 0.58, z, Math.PI * 0.5, 0, 0));
    c.add('galvSteel', makeTorus(0.262, 0.016, 6, 14, x, y + 0.85, z, Math.PI * 0.5, 0, 0));
  }
}

function addPallet(c, x, y, z, ry = 0) {
  const temp = [];
  for (const sz of [-0.46, 0, 0.46]) temp.push(makeBox(1.18, 0.09, 0.09, 0, 0.045, sz));
  for (let i = -2; i <= 2; i++) temp.push(makeBox(1.20, 0.03, 0.14, 0, 0.105, i * 0.23));
  const xf = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)),
    new THREE.Vector3(1, 1, 1)
  );
  for (const g of temp) { g.applyMatrix4(xf); c.add('woodLight', g); }
}

function buildDockDrums(c) {
  addPallet(c, -0.30, 0, 0.22, 0.08);
  addPallet(c, -0.28, 0.12, 0.20, 0.16);
  c.add('woodLight', makeBox(0.76, 0.68, 0.68, -0.30, 0.24 + 0.34, 0.18, 0, 0.14, 0));
  c.add('galvSteel', makeBox(0.80, 0.06, 0.72, -0.30, 0.24 + 0.66, 0.18, 0, 0.14, 0));
  addOilDrum(c, 'drumBlue', 0.55, 0, -0.28, false);
  addOilDrum(c, 'drumRed',  0.62, 0,  0.34, false);
  addOilDrum(c, 'rust',     0.08, 0, -0.58, false);
  addOilDrum(c, 'drumBlue', 0.28, 0,  0.68, true, 0.55);
}

// ============================================================================
// 5. ROTTING WOODEN FISHING BOAT BEACHED ON KEEL BLOCKS (6x3 TILES)
// ============================================================================
function buildBeachedBoat(c) {
  // Heavy weathered driftwood timber keel blocks & shore props (lighter contrast against dark cobbles)
  for (const bx of [-1.45, 0.0, 1.35]) {
    c.add('woodLight', makeBox(0.34, 0.36, 1.00, bx, 0.18, 0.0, 0, 0.04 * bx, 0));
    c.add('wood',      makeBox(0.26, 0.22, 0.68, bx, 0.44, 0.0));
  }
  c.add('woodLight', makeBox(0.14, 0.88, 0.14, -0.65, 0.44,  0.88, -0.38, 0, 0));
  c.add('woodLight', makeBox(0.14, 0.88, 0.14,  0.65, 0.44,  0.88, -0.38, 0, 0));
  c.add('woodLight', makeBox(0.14, 0.80, 0.14, -0.35, 0.40, -0.82,  0.34, 0, 0));

  const tilt = new THREE.Matrix4().compose(
    new THREE.Vector3(0, 0.48, 0.04),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.18, 0, 0.03)),
    new THREE.Vector3(1, 1, 1)
  );
  const addTilted = (key, geo) => { geo.applyMatrix4(tilt); c.add(key, geo); };

  // Two-tone painted rotting hull: faded red-oxide anti-fouling bottom + peeling cream-white/seafoam topsides!
  const lowerHull = buildLoftedHullGeo({
    length: 5.45, beam: 2.12, depth: 0.96,
    bowSharpness: 1.75, sternWidth: 0.56, sheerBow: 0.36, sheerStern: 0.16,
    stations: 14, profileSteps: 3, wallThick: 0.09, openTop: true,
    vMin: 0.0, vMax: 0.48,
  });
  const upperHull = buildLoftedHullGeo({
    length: 5.45, beam: 2.12, depth: 0.96,
    bowSharpness: 1.75, sternWidth: 0.56, sheerBow: 0.36, sheerStern: 0.16,
    stations: 14, profileSteps: 4, wallThick: 0.09, openTop: true,
    vMin: 0.48, vMax: 1.0,
  });
  addTilted('boatBottom', lowerHull);
  addTilted('boatUpper',  upperHull);

  // Heavy dark timber keel spine + bow stem post
  addTilted('wood',      makeBox(4.45, 0.16, 0.15, -0.25, -0.02, 0));
  addTilted('woodLight', makeBox(0.16, 1.18, 0.15,  2.60, 0.68, 0, 0, 0, -0.35));

  // Warm weathered oak interior floorboards, 3 benches (thwarts) & foredeck cuddy
  addTilted('wood',      makeBox(3.50, 0.06, 0.95, -0.25, 0.20, 0));
  for (const tx of [-1.45, -0.20, 0.95]) {
    const tw = tx > 0.5 ? 1.52 : 1.80;
    addTilted('woodLight', makeBox(0.34, 0.08, tw, tx, 0.68, 0));
  }
  addTilted('woodLight', makeBox(1.20, 0.09, 1.28, 1.82, 1.02, 0, 0, 0, 0.12));

  // Interior curved wooden ribs
  for (let i = -3; i <= 3; i++) {
    const rx = i * 0.58 - 0.15;
    addTilted('woodLight', makeBox(0.08, 0.64, 0.07, rx, 0.50,  0.78, -0.22, 0, 0));
    addTilted('woodLight', makeBox(0.08, 0.64, 0.07, rx, 0.50, -0.78,  0.22, 0, 0));
  }

  // Snapped weathered mast stump + galvanized bow cleat + weathered cream buoy/tarp
  addTilted('woodLight', makeCyl(0.068, 0.088, 1.72, 8, 1.05, 0.98, 0, 0.08, 0, -0.10));
  addTilted('galvSteel', makeBox(0.30, 0.07, 0.09, 2.28, 1.16, 0));
  addTilted('drumRed',   makeDodeca(0.20, -1.75, 0.42, 0.25, 1.1, 0.85, 1.0)); // faded orange-red buoy inside

  // Fish crate, bright hemp rope coil & red jerrycan beside the blocks
  c.add('woodLight', makeBox(0.70, 0.44, 0.48, -1.85, 0.22, 0.96, 0, 0.35, 0));
  c.add('rope',      makeTorus(0.28, 0.07, 7, 14, 1.55, 0.07, 0.94, Math.PI * 0.5, 0, 0));
  c.add('drumRed',   makeCyl(0.17, 0.17, 0.44, 10, -1.12, 0.22, 1.10));
}

// ============================================================================
// 6. HALF-SUNK RUSTY HARBOUR TUG / BARGE (7x3 TILES, LISTING IN WATER)
// ============================================================================
function buildSunkTug(c, waterY) {
  // Listed 11 deg to starboard & pitched 9 deg down at bow (+X) into the harbour water!
  const listXf = new THREE.Matrix4().compose(
    new THREE.Vector3(0, waterY - 0.04, 0),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(0.19, 0, -0.15)),
    new THREE.Vector3(1, 1, 1)
  );
  const addTug = (key, geo) => { geo.applyMatrix4(listXf); c.add(key, geo); };

  // Heavy riveted rusted steel hull (closed deck, slightly lighter rusty-red/slate value so it pops on dark water!)
  const hullGeo = buildLoftedHullGeo({
    length: 6.55, beam: 2.45, depth: 1.22,
    bowSharpness: 1.45, sternWidth: 0.76, sheerBow: 0.30, sheerStern: 0.16,
    stations: 14, profileSteps: 6, wallThick: 0.10, openTop: false,
  });
  addTug('tugHull', hullGeo);

  // Raised steel bulwarks with pale weathered cream top gunwale trim stripe (classic harbour tug read!)
  addTug('tugHull',    makeBox(5.15, 0.34, 0.10, -0.25, 1.40,  1.08));
  addTug('tugHull',    makeBox(5.15, 0.34, 0.10, -0.25, 1.40, -1.08));
  addTug('tugHull',    makeBox(0.10, 0.34, 1.90, -2.88, 1.42,  0.0));
  addTug('paintCream', makeBox(5.18, 0.08, 0.14, -0.25, 1.59,  1.08));
  addTug('paintCream', makeBox(5.18, 0.08, 0.14, -0.25, 1.59, -1.08));
  addTug('paintCream', makeBox(0.14, 0.08, 1.94, -2.88, 1.61,  0.0));
  // Weathered deck plating inset
  addTug('galvSteel',  makeBox(4.80, 0.06, 1.95, -0.35, 1.25, 0));

  // Peeling pale grey-cream steel wheelhouse cabin (high contrast against dark harbour water!)
  const cabX = -0.82, cabY = 1.28;
  addTug('tugCabin', makeBox(2.12, 0.88, 1.62, cabX, cabY + 0.44, 0, 0, 0, 0, 0.5));
  addTug('dark',     makeBox(1.94, 0.64, 1.44, cabX, cabY + 1.20, 0));
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      addTug('tugCabin', makeBox(0.18, 0.66, 0.18, cabX + sx * 0.96, cabY + 1.20, sz * 0.71));
    }
  }
  addTug('tugCabin', makeBox(0.10, 0.66, 0.10, cabX + 1.00, cabY + 1.20, 0));
  // Overhanging rusted roof visor + weathered white trim
  addTug('roof',     makeBox(2.44, 0.13, 1.92, cabX + 0.08, cabY + 1.58, 0, 0, 0, -0.04));

  // Tilted rusted smokestack funnel with bold faded crimson & cream bands + radar mast
  addTug('tugHull',    makeCyl(0.25, 0.29, 1.32, 12, cabX - 0.52, cabY + 2.22, 0, 0, 0, 0.12));
  addTug('drumRed',    makeCyl(0.268, 0.278, 0.36, 12, cabX - 0.54, cabY + 2.44, 0, 0, 0, 0.12));
  addTug('paintCream', makeCyl(0.264, 0.268, 0.10, 12, cabX - 0.56, cabY + 2.66, 0, 0, 0, 0.12));
  addTug('galvSteel',  makeCyl(0.045, 0.045, 1.48, 6, cabX + 0.56, cabY + 2.30, 0));
  addTug('paintCream', makeBox(0.58, 0.07, 0.09, cabX + 0.56, cabY + 2.94, 0, 0, 0.4, 0));

  // Bow towing winch, stern bitts & 5 black rubber tyre fenders
  addTug('galvSteel', makeBox(0.56, 0.36, 0.60, 1.48, 1.44, 0));
  addTug('galvSteel', makeCyl(0.11, 0.12, 0.46, 8, -2.35, 1.48, 0.50));
  addTug('galvSteel', makeCyl(0.11, 0.12, 0.46, 8, -2.35, 1.48, -0.50));
  for (const fx of [-1.85, -0.65, 0.55]) {
    addTug('rubber', makeTorus(0.23, 0.088, 7, 12, fx, 1.02, -1.20, 0, 0, 0));
  }
  for (const fx of [-1.65, -0.35]) {
    addTug('rubber', makeTorus(0.23, 0.088, 7, 12, fx, 1.02, 1.20, 0, 0, 0));
  }

  // Slack hemp mooring line from tug stern bitt up toward quay wall (-Z)
  const ropePts = [
    new THREE.Vector3(-2.35, waterY + 1.28, -0.50),
    new THREE.Vector3(-2.05, waterY + 0.85, -1.48),
    new THREE.Vector3(-1.75, waterY + 1.05, -2.42),
  ];
  const curve = new THREE.CatmullRomCurve3(ropePts);
  const ropeGeo = new THREE.TubeGeometry(curve, 12, 0.042, 6, false);
  ensureUv2(ropeGeo);
  c.add('rope', ropeGeo.index ? ropeGeo.toNonIndexed() : ropeGeo);
}

// ============================================================================
// MAIN OBSTACLE SYSTEM BUILDER
// ============================================================================
export async function buildObstaclesSystem({ tex, sharedUniforms, getTerrainHeight, waterY }) {
  const root = new THREE.Group();
  root.name = 'Stage2Obstacles';

  const materials = {
    brick: createWetPBRMaterial({
      alb: tex.brickAlb, nrm: tex.brickNrm, orm: tex.brickOrm,
      nrmScale: 1.45, roughness: 0.80, metalness: 0.0, color: '#fff3ea',
    }, sharedUniforms, waterY),
    concrete: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.rubbleNrm, orm: tex.rubbleOrm,
      nrmScale: 1.15, roughness: 0.80, metalness: 0.0, color: '#d0cec5',
    }, sharedUniforms, waterY),
    stoneTrim: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.rubbleNrm, orm: tex.rubbleOrm,
      nrmScale: 1.05, roughness: 0.78, metalness: 0.0, color: '#e6e2d8',
    }, sharedUniforms, waterY),
    paintCream: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.rubbleNrm, orm: tex.rubbleOrm,
      nrmScale: 0.55, roughness: 0.68, metalness: 0.05, color: '#e4ddd0',
    }, sharedUniforms, waterY),
    roof: createWetPBRMaterial({
      alb: tex.roofAlb, nrm: tex.roofNrm, orm: tex.roofOrm,
      nrmScale: 1.40, roughness: 0.62, metalness: 0.72, useMetalMap: true, color: '#dfd8cf',
    }, sharedUniforms, waterY),
    galvSteel: createWetPBRMaterial({
      alb: tex.rustAlb, nrm: tex.rustNrm, orm: tex.rustOrm,
      nrmScale: 1.15, roughness: 0.50, metalness: 0.72, useMetalMap: true, color: '#ced6dc',
    }, sharedUniforms, waterY),
    rust: createWetPBRMaterial({
      alb: tex.rustAlb, nrm: tex.rustNrm, orm: tex.rustOrm,
      nrmScale: 1.25, roughness: 0.68, metalness: 0.78, useMetalMap: true, color: '#c4a998',
    }, sharedUniforms, waterY),
    wood: createWetPBRMaterial({
      alb: tex.woodAlb, nrm: tex.woodNrm, orm: tex.woodOrm,
      nrmScale: 1.30, roughness: 0.80, metalness: 0.0, color: '#c4b098',
    }, sharedUniforms, waterY),
    woodLight: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.woodNrm, orm: tex.woodOrm,
      nrmScale: 1.30, roughness: 0.76, metalness: 0.0, color: '#c4a47a',
    }, sharedUniforms, waterY),
    boatUpper: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.woodNrm, orm: tex.woodOrm,
      nrmScale: 1.35, roughness: 0.62, metalness: 0.0, color: '#e4ebe6', doubleSide: true,
    }, sharedUniforms, waterY),
    boatBottom: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.woodNrm, orm: tex.woodOrm,
      nrmScale: 1.40, roughness: 0.70, metalness: 0.0, color: '#9c4335', doubleSide: true,
    }, sharedUniforms, waterY),
    tugHull: createWetPBRMaterial({
      alb: tex.rustAlb, nrm: tex.rustNrm, orm: tex.rustOrm,
      nrmScale: 1.35, roughness: 0.62, metalness: 0.72, useMetalMap: true, color: '#a86b54', waterline: true,
    }, sharedUniforms, waterY),
    tugCabin: createWetPBRMaterial({
      alb: tex.rubbleAlb, nrm: tex.rubbleNrm, orm: tex.rubbleOrm,
      nrmScale: 0.85, roughness: 0.68, metalness: 0.15, color: '#cfd6d2', waterline: true,
    }, sharedUniforms, waterY),
    contRed: createWetPBRMaterial({
      alb: tex.corrAlb, nrm: tex.corrNrm, orm: tex.corrOrm,
      nrmScale: 1.50, roughness: 0.58, metalness: 0.62, useMetalMap: true, color: '#aa4434',
    }, sharedUniforms, waterY),
    contTeal: createWetPBRMaterial({
      alb: tex.corrAlb, nrm: tex.corrNrm, orm: tex.corrOrm,
      nrmScale: 1.50, roughness: 0.58, metalness: 0.62, useMetalMap: true, color: '#3f7079',
    }, sharedUniforms, waterY),
    contMustard: createWetPBRMaterial({
      alb: tex.corrAlb, nrm: tex.corrNrm, orm: tex.corrOrm,
      nrmScale: 1.50, roughness: 0.58, metalness: 0.62, useMetalMap: true, color: '#b88e3a',
    }, sharedUniforms, waterY),
    contNavy: createWetPBRMaterial({
      alb: tex.corrAlb, nrm: tex.corrNrm, orm: tex.corrOrm,
      nrmScale: 1.50, roughness: 0.60, metalness: 0.62, useMetalMap: true, color: '#45576a',
    }, sharedUniforms, waterY),
    drumBlue: createWetPBRMaterial({
      alb: tex.rustAlb, nrm: tex.rustNrm, orm: tex.rustOrm,
      nrmScale: 1.0, roughness: 0.56, metalness: 0.70, useMetalMap: true, color: '#4b7896',
    }, sharedUniforms, waterY),
    drumRed: createWetPBRMaterial({
      alb: tex.rustAlb, nrm: tex.rustNrm, orm: tex.rustOrm,
      nrmScale: 1.0, roughness: 0.58, metalness: 0.68, useMetalMap: true, color: '#a84434',
    }, sharedUniforms, waterY),
    moss: createWetPBRMaterial({
      alb: tex.forestAlb, nrm: tex.forestNrm, orm: tex.forestOrm,
      nrmScale: 1.2, roughness: 0.88, metalness: 0.0, color: '#3a572a', wetStrength: 0.4,
    }, sharedUniforms, waterY),
    rubber: new THREE.MeshStandardMaterial({
      color: '#1b1d20', roughness: 0.85, metalness: 0.05,
    }),
    rope: new THREE.MeshStandardMaterial({
      color: '#b5a078', roughness: 0.90, metalness: 0.0,
    }),
    dark: new THREE.MeshStandardMaterial({
      color: '#101317', roughness: 0.95, metalness: 0.0,
    }),
  };

  const obstacleMap = new Map();
  const pickTargets = [];

  // Pre-fetch all kit GLBs in parallel
  await Promise.all(OBSTACLES.filter(o => o.kitId).map(o => loadKitAsset(o.kitId).catch(() => null)));

  for (const obs of OBSTACLES) {
    const g = new THREE.Group();
    g.name = obs.id;
    const center = obstacleWorldCenter(obs);
    const groundY = obs.inWater ? 0.0 : getTerrainHeight(center.x, center.z);
    g.position.set(center.x, groundY, center.z);
    g.rotation.y = obs.rotation || 0;

    if (obs.kitId) {
      const { group: kitGroup } = await loadKitAsset(obs.kitId, {
        obstacleId: obs.id,
        sharedUniforms,
        waterY,
        wetStrength: 1.0,
        waterline: !!obs.inWater,
      });
      if (obs.inWater) kitGroup.position.y = waterY;
      g.add(kitGroup);
    } else {
      const collector = new MeshCollector();
      switch (obs.type) {
        case 'derelict_garage':
          buildDerelictGarage(collector);
          break;
        case 'derelict_shed':
          buildCollapsedShed(collector);
          break;
        case 'derelict_gatehouse':
          buildGatehouse(collector);
          break;
        case 'container_ajar':
          addContainerGeometry(collector, 'contRed', { ajar: true });
          break;
      case 'container_stack':
        addContainerGeometry(collector, 'contTeal', { oy: 0 });
        addContainerGeometry(collector, 'contMustard', { ox: 0.08, oy: 2.08, oz: -0.04, ry: 0.075 });
        break;
      case 'container_single':
        collector.add('woodLight', makeBox(0.22, 0.10, 2.05, -1.75, 0.05, 0));
        collector.add('woodLight', makeBox(0.22, 0.10, 2.05,  1.75, 0.05, 0));
        addContainerGeometry(collector, 'contNavy', { oy: 0.10 });
        addOilDrum(collector, 'drumRed', -2.62, 0, 0.42, false);
        addOilDrum(collector, 'drumBlue', -2.58, 0, -0.22, false);
        break;
      case 'dock_drums':
        buildDockDrums(collector);
        break;
      case 'boat_beached':
        buildBeachedBoat(collector);
        break;
        case 'boat_sunk':
          buildSunkTug(collector, waterY);
          break;
      }

      collector.buildInto(g, materials, obs);
    }
    if (obs.type === 'boat_sunk') {
      const foamGeo = new THREE.RingGeometry(1.15, 1.85, 24);
      foamGeo.rotateX(-Math.PI * 0.5);
      foamGeo.scale(1.65, 1.0, 0.78);
      const foamMat = new THREE.MeshBasicMaterial({
        color: '#b8ccc8',
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      });
      const foam = new THREE.Mesh(foamGeo, foamMat);
      foam.position.set(1.25, waterY + 0.025, 0.12);
      g.add(foam);
    }
    root.add(g);

    // Crisp double-border cream/amber selection footprint frame (preserves photorealistic PBR look!)
    const rimGroup = new THREE.Group();
    const fw = obs.w + 0.24, fh = obs.h + 0.24;
    const rimY = obs.inWater ? waterY + 0.08 : 0.07;

    // 4 crisp corner brackets + thin perimeter ring
    const frameMat = new THREE.MeshBasicMaterial({
      color: '#fbf3e0',
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const thick = 0.05;
    const cornerLen = Math.min(0.65, Math.min(fw, fh) * 0.30);
    const cThick = 0.11;
    const edges = [
      makeBox(fw, 0.025, thick, 0, rimY, -fh * 0.5),
      makeBox(fw, 0.025, thick, 0, rimY,  fh * 0.5),
      makeBox(thick, 0.025, fh, -fw * 0.5, rimY, 0),
      makeBox(thick, 0.025, fh,  fw * 0.5, rimY, 0),
    ];
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        edges.push(makeBox(cornerLen, 0.04, cThick, sx * (fw * 0.5 - cornerLen * 0.5), rimY + 0.01, sz * fh * 0.5));
        edges.push(makeBox(cThick, 0.04, cornerLen, sx * fw * 0.5, rimY + 0.01, sz * (fh * 0.5 - cornerLen * 0.5)));
      }
    }
    const frameGeo = mergeBucket(edges);
    if (frameGeo) rimGroup.add(new THREE.Mesh(frameGeo, frameMat));

    const fillGeo = new THREE.PlaneGeometry(fw, fh);
    fillGeo.rotateX(-Math.PI * 0.5);
    const fillMat = new THREE.MeshBasicMaterial({
      color: '#f5e4be',
      transparent: true,
      opacity: 0.14,
      depthWrite: false,
    });
    const fillMesh = new THREE.Mesh(fillGeo, fillMat);
    fillMesh.position.y = rimY - 0.015;
    rimGroup.add(fillMesh);
    rimGroup.visible = false;
    g.add(rimGroup);

    g.traverse((obj) => {
      if (obj.isMesh && obj.userData.obstacleId) pickTargets.push(obj);
    });

    obstacleMap.set(obs.id, { obs, group: g, rimGroup, center, groundY });
  }

  let selectedId = null;

  function setSelected(id) {
    if (selectedId && obstacleMap.has(selectedId)) {
      const prev = obstacleMap.get(selectedId);
      prev.rimGroup.visible = false;
      prev.group.traverse((o) => {
        if (o.isMesh && o.userData.obstacleId && o.userData.origMat) {
          o.material.dispose();
          o.material = o.userData.origMat;
          delete o.userData.origMat;
        }
      });
    }
    selectedId = id && obstacleMap.has(id) ? id : null;
    if (selectedId) {
      const cur = obstacleMap.get(selectedId);
      cur.rimGroup.visible = true;
      // Very gentle warm lift (0.05) so PBR textures, rust & shadows stay 100% crisp!
      cur.group.traverse((o) => {
        if (o.isMesh && o.userData.obstacleId && o.material && !o.userData.origMat) {
          o.userData.origMat = o.material;
          const hi = o.material.clone();
          hi.emissive = new THREE.Color('#ffd89a');
          hi.emissiveIntensity = 0.022;
          o.material = hi;
        }
      });
      return cur;
    }
    return null;
  }

  return {
    root,
    pickTargets,
    obstacleMap,
    setSelected,
    getSelectedId: () => selectedId,
  };
}


// ============================================================================
// STARTER CAMP — home-base level 1. Not a clearable obstacle.
// Placed on the yard just short of the quay, east of centre, clear of the dock.
// ============================================================================
export const STARTER_CAMP = {
  id: 'starter_camp',
  kitId: 'starter-camp',
  name: 'Starter Camp',
  role: 'home-base level 1',
  x: 3.4,
  z: 11.6,
  rotation: 0.15,
};

export async function buildStarterCamp({ sharedUniforms, getTerrainHeight, waterY }) {
  const { group } = await loadKitAsset(STARTER_CAMP.kitId, {
    sharedUniforms,
    waterY,
    wetStrength: 1.0,
  });
  const root = new THREE.Group();
  root.name = 'starter_camp';
  const groundY = getTerrainHeight(STARTER_CAMP.x, STARTER_CAMP.z);
  root.position.set(STARTER_CAMP.x, groundY, STARTER_CAMP.z);
  root.rotation.y = STARTER_CAMP.rotation;
  root.add(group);

  const flames = [];
  const smoke = [];
  group.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.startsWith('fx_')) {
      o.castShadow = false;
      o.receiveShadow = false;
    }
    if (o.name.startsWith('fx_flame') || o.name.startsWith('fx_ember')) flames.push(o);
    if (o.name.startsWith('fx_smoke')) {
      o.material = o.material.clone();
      smoke.push(o);
    }
    if (o.material && o.material.emissive) {
      o.material.toneMapped = true;
    }
  });

  // Improve readability in the existing material pass without adding lights or shadow maps.
  const readableMaterials = new Set();
  group.traverse((o) => {
    if (!o.isMesh || !o.material || o.name.startsWith('fx_')) return;
    const mat = o.material;
    if (Array.isArray(mat) || readableMaterials.has(mat)) return;
    readableMaterials.add(mat);
    const previous = mat.onBeforeCompile;
    mat.aoMapIntensity = 0.55;
    mat.envMapIntensity = 1.65;
    if (mat.normalScale) mat.normalScale.multiplyScalar(0.85);
    mat.onBeforeCompile = (shader, renderer) => {
      if (previous) previous.call(mat, shader, renderer);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', [
          'vec3 campBase = max(diffuseColor.rgb, vec3(0.0));',
          'diffuseColor.rgb = pow(campBase, vec3(0.72)) * 1.18 + vec3(0.008, 0.010, 0.012);',
          '#include <roughnessmap_fragment>'
        ].join('\n'))
        .replace('#include <opaque_fragment>', [
          'vec3 campView = normalize(vViewPosition);',
          'vec3 campNormal = normalize(normal);',
          'float campFacing = clamp(abs(dot(campNormal, campView)), 0.0, 1.0);',
          'float campRim = pow(1.0 - campFacing, 2.6);',
          'vec3 campWorldN = normalize(vObsWNrm);',
          'float campSheen = pow(max(dot(campWorldN, normalize(vec3(0.25, 0.85, 0.45))), 0.0), 3.0);',
          'outgoingLight += diffuseColor.rgb * vec3(0.34, 0.39, 0.43);',
          'outgoingLight += vec3(0.20, 0.25, 0.28) * campRim * 0.42;',
          'outgoingLight += vec3(0.12, 0.15, 0.16) * campSheen * (0.10 + 0.55 * campRim);',
          '#include <opaque_fragment>'
        ].join('\n'));
    };
    mat.customProgramCacheKey = () => 'fc-starter-camp-readable-v1';
    mat.needsUpdate = true;
  });

  // Barrel centre in Blender is (0.22, -0.62). glTF turns Blender -Y into +Z.
  const fireLocal = new THREE.Vector3(0.275, 0.95, 0.775);
  const fireLight = new THREE.PointLight('#ff9a42', 2.4, 6.5, 2);
  fireLight.name = 'starter_camp_fire';
  fireLight.castShadow = false;
  fireLight.position.copy(fireLocal);
  root.add(fireLight);

  const glowCanvas = document.createElement('canvas');
  glowCanvas.width = 128;
  glowCanvas.height = 128;
  const ctx = glowCanvas.getContext('2d');
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 168, 72, 0.55)');
  grad.addColorStop(0.35, 'rgba(255, 112, 36, 0.22)');
  grad.addColorStop(1, 'rgba(255, 90, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const glowTex = new THREE.CanvasTexture(glowCanvas);
  glowTex.colorSpace = THREE.SRGBColorSpace;
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(4.8, 4.8),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: true,
    })
  );
  glow.name = 'starter_camp_glow';
  glow.rotation.x = -Math.PI * 0.5;
  glow.position.set(fireLocal.x, 0.025, fireLocal.z);
  glow.renderOrder = 2;
  root.add(glow);

  const baseFlameScale = flames.map((o) => o.scale.clone());
  const smokeBase = smoke.map((spr) => ({
      x: spr.position.x, y: spr.position.y, z: spr.position.z,
      sx: spr.scale.x, sy: spr.scale.y, sz: spr.scale.z,
      opacity: spr.material.opacity,
    }));
  const smokeWorld = new THREE.Vector3();
  function update(time, camera) {
    const flicker = 0.86
      + 0.10 * Math.sin(time * 9.3)
      + 0.06 * Math.sin(time * 17.1 + 1.7)
      + 0.03 * Math.sin(time * 27.4 + 0.4);
    fireLight.intensity = 2.7 * flicker;
    glow.material.opacity = 0.78 + 0.22 * flicker;
    for (let i = 0; i < flames.length; i++) {
      const s = 0.94 + 0.08 * Math.sin(time * 11.0 + i * 1.3);
      flames[i].scale.set(baseFlameScale[i].x * s, baseFlameScale[i].y * (0.92 + 0.12 * flicker), baseFlameScale[i].z * s);
    }
    for (let i = 0; i < smoke.length; i++) {
      const spr = smoke[i];
      const base = smokeBase[i];
      const cycle = (time * 0.18 + i * 0.23) % 1;
      spr.position.set(
        base.x + Math.sin(time * 0.55 + i) * 0.04,
        base.y + cycle * 0.42,
        base.z - cycle * 0.08
      );
      const grow = 0.85 + cycle * 0.55;
      spr.scale.set(base.sx * grow, base.sy * grow, base.sz * grow);
      spr.material.transparent = true;
      spr.material.depthWrite = false;
      spr.material.opacity = Math.max(0.0, (1.0 - cycle) * (i === smoke.length - 1 ? 0.28 : 0.55));
      if (camera) {
        spr.getWorldPosition(smokeWorld);
        spr.lookAt(camera.position);
      }
    }
  }

  return { root, update, fireLight, smoke };
}
