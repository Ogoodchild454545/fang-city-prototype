import * as THREE from 'three';

// One pooled draw call for dust, splash droplets and wet-ground ripples.
export function createImpactFX(scene) {
  const CAP = 128;
  const base = new THREE.PlaneGeometry(1, 1);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = base.index;
  geo.setAttribute('position', base.attributes.position);
  geo.setAttribute('uv', base.attributes.uv);
  const offsets = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  const styles = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4);
  offsets.setUsage(THREE.DynamicDrawUsage);
  styles.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('iOffset', offsets);
  geo.setAttribute('iStyle', styles);
  geo.instanceCount = 0;

  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {},
    vertexShader: [
      'attribute vec4 iOffset;',
      'attribute vec4 iStyle;',
      'varying vec2 vUv;',
      'varying vec4 vStyle;',
      'void main() {',
      '  vUv = uv * 2.0 - 1.0;',
      '  vStyle = iStyle;',
      '  vec3 p = iOffset.xyz;',
      '  if (iStyle.y > 1.5) {',
      '    p.xz += position.xy * iOffset.w;',
      '    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);',
      '  } else {',
      '    vec4 mv = viewMatrix * vec4(p, 1.0);',
      '    vec2 c = position.xy;',
      '    float cs = cos(iStyle.w), sn = sin(iStyle.w);',
      '    c = vec2(cs * c.x - sn * c.y, sn * c.x + cs * c.y);',
      '    if (iStyle.y > 0.5) c.x *= 0.55;',
      '    mv.xy += c * iOffset.w;',
      '    gl_Position = projectionMatrix * mv;',
      '  }',
      '}'
    ].join('\n'),
    fragmentShader: [
      'varying vec2 vUv;',
      'varying vec4 vStyle;',
      'void main() {',
      '  float r = length(vUv);',
      '  float a = 0.0;',
      '  vec3 col;',
      '  if (vStyle.y < 0.5) {',
      '    float n = sin(vUv.x * 5.1 + vStyle.z * 17.0) * sin(vUv.y * 4.7 - vStyle.z * 11.0);',
      '    float n2 = sin(vUv.x * 11.3 - vUv.y * 8.2 + vStyle.z * 5.0);',
      '    a = 1.0 - smoothstep(0.08, 1.0, r + n * 0.13 + n2 * 0.05);',
      '    col = mix(vec3(0.23, 0.185, 0.135), vec3(0.34, 0.275, 0.20), vStyle.z);',
      '  } else if (vStyle.y < 1.5) {',
      '    a = 1.0 - smoothstep(0.35, 1.0, r);',
      '    col = vec3(0.66, 0.74, 0.77);',
      '  } else {',
      '    float ring = 1.0 - smoothstep(0.025, 0.10, abs(r - 0.82));',
      '    float inner = 1.0 - smoothstep(0.02, 0.08, abs(r - 0.52));',
      '    a = clamp(ring + inner * 0.45, 0.0, 1.0);',
      '    col = vec3(0.55, 0.64, 0.68);',
      '  }',
      '  a *= vStyle.x;',
      '  if (a < 0.004) discard;',
      '  gl_FragColor = vec4(col, a);',
      '  #include <tonemapping_fragment>',
      '  #include <colorspace_fragment>',
      '}'
    ].join('\n'),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'building_impact_fx';
  mesh.frustumCulled = false;
  mesh.renderOrder = 8;
  mesh.visible = false;
  mesh.raycast = () => {};
  scene.add(mesh);

  // x, y, z, vx, vy, vz, age, life, size, type, seed, alpha
  const S = 12;
  const data = new Float32Array(CAP * S);
  let count = 0;
  let seed = 12345;
  function random() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  function emit(x, y, z, vx, vy, vz, life, size, type, alpha) {
    let i = count;
    if (count < CAP) count++;
    else i = CAP - 1;
    const o = i * S;
    data[o] = x; data[o+1] = y; data[o+2] = z;
    data[o+3] = vx; data[o+4] = vy; data[o+5] = vz;
    data[o+6] = 0; data[o+7] = life; data[o+8] = size;
    data[o+9] = type; data[o+10] = random(); data[o+11] = alpha;
  }

  function burst(x, y, z, radiusX, radiusZ, strength = 1) {
    const n = strength < 0.5 ? 6 : 24;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + random() * 0.12;
      const dx = Math.cos(a), dz = Math.sin(a);
      // Follow a rounded rectangular footprint.
      const m = Math.max(Math.abs(dx), Math.abs(dz));
      const ex = dx / m * 0.55 + dx * 0.45;
      const ez = dz / m * 0.55 + dz * 0.45;
      const speed = (1.1 + random() * 1.0) * (0.45 + strength * 0.55);
      emit(x + ex * radiusX, y + 0.20, z + ez * radiusZ,
        dx * speed, 0.20 + random() * 0.38, dz * speed,
        0.65 + random() * 0.35, (0.65 + random() * 0.45) * (0.5 + strength * 0.5),
        0, 0.60);
    }
    const drops = strength < 0.5 ? 3 : 18;
    for (let i = 0; i < drops; i++) {
      const a = random() * Math.PI * 2;
      const dx = Math.cos(a), dz = Math.sin(a);
      emit(x + dx * radiusX, y + 0.08, z + dz * radiusZ,
        dx * (0.7 + random() * 1.5), 1.6 + random() * 1.5, dz * (0.7 + random() * 1.5),
        0.45 + random() * 0.18, 0.09 + random() * 0.09, 1, 0.9);
    }
    const rings = strength < 0.5 ? 1 : 6;
    for (let i = 0; i < rings; i++) {
      const a = (i / rings) * Math.PI * 2 + 0.35;
      emit(x + Math.cos(a) * (radiusX + 0.25), y + 0.065, z + Math.sin(a) * (radiusZ + 0.25),
        0, 0, 0, 0.7, strength < 0.5 ? 0.45 : 0.65, 2, 0.50);
    }
    mesh.visible = true;
    upload();
  }

  function upload() {
    for (let i = 0; i < count; i++) {
      const o = i * S;
      const k = data[o+6] / data[o+7];
      const type = data[o+9];
      let size = data[o+8];
      let alpha;
      if (type === 0) {
        size *= 0.65 + (1 - (1-k) * (1-k)) * 1.25;
        alpha = data[o+11] * Math.min(1, k * 12 + 0.35) * (1-k) * (1-k * 0.4);
      } else if (type === 1) {
        alpha = data[o+11] * (1-k*k);
      } else {
        size *= 0.6 + k * 2.8;
        alpha = data[o+11] * (1-k);
      }
      offsets.array[i*4] = data[o];
      offsets.array[i*4+1] = data[o+1];
      offsets.array[i*4+2] = data[o+2];
      offsets.array[i*4+3] = size;
      styles.array[i*4] = alpha;
      styles.array[i*4+1] = type;
      styles.array[i*4+2] = data[o+10];
      styles.array[i*4+3] = type === 0 ? data[o+10] * 6.28 + k * (data[o+10] - 0.5) : 0;
    }
    geo.instanceCount = count;
    offsets.needsUpdate = true;
    styles.needsUpdate = true;
    mesh.visible = count > 0;
  }

  function update(dt) {
    if (count === 0) return;
    const drag = Math.exp(-2.5 * dt);
    let i = 0;
    while (i < count) {
      const o = i * S;
      data[o+6] += dt;
      if (data[o+6] >= data[o+7]) {
        count--;
        if (i !== count) {
          const last = count * S;
          for (let j = 0; j < S; j++) data[o+j] = data[last+j];
        }
        continue;
      }
      const type = data[o+9];
      if (type === 1) data[o+4] -= 8.5 * dt;
      else { data[o+3] *= drag; data[o+5] *= drag; }
      data[o] += data[o+3] * dt;
      data[o+1] += data[o+4] * dt;
      data[o+2] += data[o+5] * dt;
      i++;
    }
    upload();
  }

  function clear() {
    count = 0;
    geo.instanceCount = 0;
    mesh.visible = false;
  }
  return { mesh, burst, update, clear };
}
