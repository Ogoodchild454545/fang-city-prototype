import * as THREE from 'three';

// Trail masks are stored in one texture array, shared by every building connection.
export const MAX_TRAILS = 8;
const SIZE = 512;

function clamp01(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
function smooth(a, b, x) { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); }
function hash(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}
function noise(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy), b = hash(ix + 1, iy);
  const c = hash(ix, iy + 1), d = hash(ix + 1, iy + 1);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function ellipse(x, y, rx, ry) {
  return 1 - smooth(0.55, 1.0, (x * x) / (rx * rx) + (y * y) / (ry * ry));
}

function makeTexture(data, depth) {
  const tex = new THREE.DataArrayTexture(data, depth === 0 ? 1 : SIZE, depth === 0 ? 1 : SIZE, Math.max(1, depth));
  tex.format = THREE.RGBAFormat;
  tex.type = THREE.UnsignedByteType;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

export function createTrailUniforms() {
  return {
    tTrails: { value: makeTexture(new Uint8Array(4), 0) },
    uTrailCount: { value: 0 },
    uTrailBounds: { value: Array.from({ length: MAX_TRAILS }, () => new THREE.Vector4()) },
    uTrailProgress: { value: new Float32Array(MAX_TRAILS) },
  };
}

export function createTrailStore(uniforms) {
  const trails = [];
  function rebuild() {
    const count = Math.min(trails.length, MAX_TRAILS);
    const old = uniforms.tTrails.value;
    const packed = new Uint8Array(Math.max(4, count * SIZE * SIZE * 4));
    for (let i = 0; i < count; i++) {
      packed.set(trails[i].data, i * SIZE * SIZE * 4);
      uniforms.uTrailBounds.value[i].copy(trails[i].bounds);
      trails[i].slot = i;
    }
    uniforms.uTrailCount.value = count;
    uniforms.tTrails.value = makeTexture(packed, count);
    if (old) old.dispose();
    sync();
  }
  function sync() {
    for (let i = 0; i < MAX_TRAILS; i++) {
      const t = trails[i];
      uniforms.uTrailProgress.value[i] = t && !t.hidden ? t.progress : 0;
    }
  }
  return {
    add(t) {
      if (trails.length >= MAX_TRAILS) {
        console.warn('Maximum number of building trails reached');
        return;
      }
      trails.push(t);
      rebuild();
    },
    remove(t) {
      const i = trails.indexOf(t);
      if (i >= 0) { trails.splice(i, 1); rebuild(); }
    },
    sync,
  };
}

export function bakeTrail(route, width, isBlocked) {
  let total = 0;
  const cumulative = [0];
  for (let i = 1; i < route.length; i++) {
    total += Math.hypot(route[i].x - route[i - 1].x, route[i].z - route[i - 1].z);
    cumulative.push(total);
  }
  let seed = 17;
  for (const p of route) seed = (seed * 31 + Math.round(p.x * 13 + p.z * 29)) >>> 0;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  const phase = rnd() * Math.PI * 2;

  function original(s) {
    let i = 0;
    while (i < route.length - 2 && cumulative[i + 1] < s) i++;
    const a = route[i], b = route[Math.min(route.length - 1, i + 1)];
    const len = (cumulative[i + 1] ?? cumulative[i]) - cumulative[i];
    const t = len > 0 ? clamp01((s - cumulative[i]) / len) : 0;
    const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
    return { x: a.x + dx * t, z: a.z + dz * t, dx: dx / l, dz: dz / l };
  }

  const count = Math.max(2, Math.ceil(total / 0.22));
  const pts = [];
  const amp = Math.min(0.78, Math.max(0.12, total * 0.065));
  for (let i = 0; i <= count; i++) {
    const s = total * i / count;
    const p = original(s);
    // Average the direction to avoid sharp offsets at route corners.
    const a = original(Math.max(0, s - 0.45)), b = original(Math.min(total, s + 0.45));
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
    const env = Math.pow(Math.max(0, Math.sin(Math.PI * s / (total || 1))), 0.8);
    const wave = 0.73 * Math.sin(s * 0.70 + phase) + 0.27 * Math.sin(s * 1.43 + phase * 1.8);
    let off = amp * env * wave;
    for (let k = 0; k < 5; k++) {
      const x = p.x + nx * off, z = p.z + nz * off;
      if (!isBlocked(x, z)) break;
      off *= 0.45;
      if (k === 4) off = 0;
    }
    pts.push({ x: p.x + nx * off, z: p.z + nz * off, s });
  }

  const half = Math.max(0.55, width * 0.62);
  const margin = half + 1.0;
  let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  minX -= margin; minZ -= margin; maxX += margin; maxZ += margin;
  const bw = maxX - minX, bh = maxZ - minZ;
  const sx = SIZE / bw, sz = SIZE / bh;
  const n = SIZE * SIZE;
  const nearest = new Float32Array(n).fill(Infinity);
  const lateral = new Float32Array(n);
  const along = new Float32Array(n);

  function boundsOf(x0, z0, x1, z1, fn) {
    const ix0 = Math.max(0, Math.floor((x0 - minX) * sx));
    const ix1 = Math.min(SIZE - 1, Math.ceil((x1 - minX) * sx));
    const iy0 = Math.max(0, Math.floor((z0 - minZ) * sz));
    const iy1 = Math.min(SIZE - 1, Math.ceil((z1 - minZ) * sz));
    for (let y = iy0; y <= iy1; y++) for (let x = ix0; x <= ix1; x++) {
      fn(y * SIZE + x, minX + (x + 0.5) / sx, minZ + (y + 0.5) / sz);
    }
  }

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const l2 = dx * dx + dz * dz || 1;
    const l = Math.sqrt(l2);
    boundsOf(Math.min(a.x,b.x)-margin, Math.min(a.z,b.z)-margin,
             Math.max(a.x,b.x)+margin, Math.max(a.z,b.z)+margin, (k,x,z) => {
      const t = clamp01(((x-a.x)*dx + (z-a.z)*dz) / l2);
      const px = x-a.x-dx*t, pz = z-a.z-dz*t;
      const d2 = px*px + pz*pz;
      if (d2 < nearest[k]) {
        nearest[k] = d2;
        lateral[k] = (dx*pz-dz*px) / l;
        along[k] = a.s + (b.s-a.s)*t;
      }
    });
  }

  const data = new Uint8Array(n * 4);
  for (let y = 0; y < SIZE; y++) {
    const z = minZ + (y+0.5)/sz;
    for (let x = 0; x < SIZE; x++) {
      const k = y*SIZE+x;
      if (nearest[k] > margin*margin) continue;
      const wx = minX + (x+0.5)/sx;
      const s = along[k], t = s / (total || 1);
      const broad = noise(wx*1.15+phase, z*1.15-phase);
      const mid = noise(wx*3.2+8.1, z*3.2+2.7);
      const fine = noise(wx*10.5+1.3, z*10.5+6.4);
      const grit = noise(wx*23.0, z*23.0);
      const localHalf = half * (0.64 + 0.52*noise(s*0.62+phase, 3.7) + 0.18*Math.sin(s*1.9+phase));
      const across = Math.abs(lateral[k] + (mid-0.5)*0.28) / localHalf;
      const edge = 1-smooth(0.22, 1.18, across + (broad-0.5)*0.72 + (mid-0.5)*0.42 + (fine-0.5)*0.18);
      const patches = smooth(0.43, 0.72, broad*0.52 + mid*0.32 + fine*0.16);
      const ends = smooth(0.0, 0.45, s) * (1-smooth(total-0.45, total, s));
      const fade = 1-0.28*t;
      const mud = edge * patches * (0.65 + 0.35*fine) * ends * fade;
      // Scattered scuffs just outside the main trail.
      const scuff = (1-smooth(0.9, 1.65, across)) * smooth(0.62, 0.82, mid*0.65+fine*0.35) * 0.24 * ends;
      data[k*4] = Math.round(255*clamp01((mud+scuff)*(0.78+0.22*grit)));
      data[k*4+1] = Math.round(255*clamp01(t));
    }
  }

  function at(s) {
    const f = clamp01(s/(total||1))*(pts.length-1);
    const i = Math.min(pts.length-2, Math.floor(f));
    const a=pts[i], b=pts[i+1], t=f-i;
    const dx=b.x-a.x, dz=b.z-a.z, l=Math.hypot(dx,dz)||1;
    return {x:a.x+dx*t,z:a.z+dz*t,dx:dx/l,dz:dz/l};
  }

  // Alternating boot and paw prints, becoming fainter toward the destination.
  let index=0;
  for(let s=0.30; s<total-0.18; s+=0.40+rnd()*0.22, index++) {
    if(rnd()<0.10) continue;
    const p=at(s);
    const side=index%2===0?-1:1;
    const off=side*(0.15+rnd()*0.24)+(rnd()-0.5)*0.30;
    const cx=p.x-p.dz*off, cz=p.z+p.dx*off;
    const angle=Math.atan2(p.dz,p.dx)+(rnd()-0.5)*0.65+side*0.10;
    const ca=Math.cos(angle), cb=Math.sin(angle);
    const paw=rnd()<0.43;
    const scale=0.90+rnd()*0.30;
    const t=s/(total||1);
    const strength=(0.76+rnd()*0.24)*Math.pow(1-t,1.35)*(0.94) + 0.035;
    boundsOf(cx-0.42,cz-0.42,cx+0.42,cz+0.42,(k,x,z)=>{
      const rx=x-cx, rz=z-cz;
      const v=(rx*ca+rz*cb)/scale;
      const u=(-rx*cb+rz*ca)/scale;
      let shape=0;
      if(paw) {
        shape=ellipse(u,v+0.045,0.105,0.085);
        shape=Math.max(shape,ellipse(u+0.105,v-0.065,0.043,0.055));
        shape=Math.max(shape,ellipse(u-0.105,v-0.065,0.043,0.055));
        shape=Math.max(shape,ellipse(u+0.040,v-0.125,0.043,0.058));
        shape=Math.max(shape,ellipse(u-0.040,v-0.125,0.043,0.058));
      } else {
        const sole=ellipse(u-(side*0.008),v-0.065,0.112,0.165);
        const heel=ellipse(u,v+0.165,0.088,0.075);
        shape=Math.max(sole,heel);
        const tread=0.5+0.5*Math.sin(v*65+Math.abs(u)*18);
        shape*=0.72+0.28*tread;
      }
      if(shape<=0) return;
      const broken=0.65+0.35*noise(x*17+4.0,z*17+9.0);
      const value=Math.round(255*clamp01(shape*strength*broken));
      if(value>data[k*4+2]) data[k*4+2]=value;
      if(nearest[k]===Infinity) data[k*4+1]=Math.round(255*t);
    });
  }

  // Small irregular pools where rain collects in the worn depressions.
  const puddleCount=Math.max(2,Math.min(7,Math.round(total/3.0)));
  for(let i=0;i<puddleCount;i++) {
    const s=total*(i+0.35+rnd()*0.40)/puddleCount;
    const p=at(s);
    const off=(rnd()-0.5)*0.65;
    const cx=p.x-p.dz*off,cz=p.z+p.dx*off;
    const rl=0.20+rnd()*0.25, rw=0.12+rnd()*0.14;
    boundsOf(cx-0.65,cz-0.65,cx+0.65,cz+0.65,(k,x,z)=>{
      const rx=x-cx,rz=z-cz;
      const v=(rx*p.dx+rz*p.dz)/rl;
      const u=(-rx*p.dz+rz*p.dx)/rw;
      const distortion=(noise(x*7.5+i*3.1,z*7.5)-0.5)*0.85+(noise(x*16,z*16+2.0)-0.5)*0.22;
      const d=Math.sqrt(u*u+v*v)+distortion;
      const pool=1-smooth(0.76,1.02,d);
      const rim=(1-smooth(0.95,1.55,d))*0.35;
      data[k*4+3]=Math.max(data[k*4+3],Math.round(255*pool));
      data[k*4]=Math.max(data[k*4],Math.round(255*rim));
    });
  }

  return {
    data,
    bounds:new THREE.Vector4(minX,minZ,1/bw,1/bh),
    route:pts,
    progress:0,
    hidden:false,
    slot:-1,
  };
}
