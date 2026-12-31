import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// Landmark shared with the future arrival sequence: the eastern quay steps.
export const LANDMARKS = {
  'rook-arrival': { id: 'rook-arrival', x: 10.5, z: 21.78, footprint: [0, 0] },
};

const MIN_X = -22, MAX_X = 22, MIN_Z = -19, MAX_Z = 21;
const W = MAX_X - MIN_X + 1, H = MAX_Z - MIN_Z + 1;

function inside(rect, x, z, pad = 0) {
  return x > rect.minX - pad && x < rect.maxX + pad && z > rect.minZ - pad && z < rect.maxZ + pad;
}
function rectOf(b) {
  const w = b.footprint ? b.footprint[0] : 0;
  const h = b.footprint ? b.footprint[1] : 0;
  return { minX: b.x - w / 2, maxX: b.x + w / 2, minZ: b.z - h / 2, maxZ: b.z + h / 2 };
}

export function createBuildingNeighbours({ scene, getTerrainHeight, blockers, renderer, onPropImpact }) {
  const root = new THREE.Group();
  root.name = 'building_neighbours';
  scene.add(root);

  const buildings = new Map();
  const records = new Map();
  const hooks = [];

  const woodTex = new THREE.TextureLoader().load(new URL('./wood_weathered_albedo.webp', import.meta.url).href);
  woodTex.colorSpace = THREE.SRGBColorSpace;
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;
  const crateMat = new THREE.MeshStandardMaterial({ map: woodTex, color: '#b9a58b', roughness: 0.87, vertexColors: true });

  // A small slatted, braced supply crate, merged into one geometry.
  const parts = [];
  function box(list, w, h, d, x, y, z, shade = 1, rz = 0) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rz) g.rotateZ(rz);
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      cols[i*3] = shade; cols[i*3+1] = shade; cols[i*3+2] = shade;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    list.push(g);
  }
  box(parts, 0.57, 0.52, 0.57, 0, 0.28, 0, 0.48);
  for (let i = 0; i < 4; i++) {
    const y = 0.09 + i * 0.13;
    const shade = 0.78 + (i % 2) * 0.16;
    box(parts, 0.60, 0.115, 0.035, 0, y, 0.292, shade);
    box(parts, 0.60, 0.115, 0.035, 0, y, -0.292, shade);
    box(parts, 0.035, 0.115, 0.60, 0.292, y, 0, shade * 0.94);
    box(parts, 0.035, 0.115, 0.60, -0.292, y, 0, shade * 0.94);
    box(parts, 0.15, 0.035, 0.62, -0.225 + i * 0.15, 0.565, 0, 0.82 + (i % 3) * 0.06);
  }
  for (const x of [-0.275, 0.275]) {
    for (const z of [-0.275, 0.275]) box(parts, 0.075, 0.58, 0.075, x, 0.29, z, 0.65);
  }
  for (const z of [-0.316, 0.316]) box(parts, 0.70, 0.065, 0.032, 0, 0.29, z, 0.72, 0.72);
  const crateGeo = mergeGeometries(parts);
  for (const p of parts) p.dispose();

  const fenceParts = [];
  box(fenceParts, 0.09, 0.72, 0.09, 0, 0.36, -0.45, 0.7);
  box(fenceParts, 0.055, 0.09, 1.0, 0, 0.28, 0, 0.85);
  box(fenceParts, 0.055, 0.09, 1.0, 0, 0.55, 0, 0.9);
  const fenceGeo = mergeGeometries(fenceParts);
  for (const p of fenceParts) p.dispose();

  function allRects(excludeA, excludeB) {
    const out = blockers.slice();
    for (const [id, b] of buildings) {
      if (id !== excludeA && id !== excludeB && b.footprint) out.push(rectOf(b));
    }
    return out;
  }

  function blocked(rects, x, z, pad = 0.2) {
    if (x < MIN_X || x >= MAX_X + 1 || z < MIN_Z || z >= MAX_Z + 1) return true;
    for (let i = 0; i < rects.length; i++) if (inside(rects[i], x, z, pad)) return true;
    return false;
  }

  function clearLine(rects, a, b, pad) {
    const d = Math.hypot(b.x-a.x, b.z-a.z);
    const n = Math.max(1, Math.ceil(d / 0.2));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (blocked(rects, a.x + (b.x-a.x)*t, a.z + (b.z-a.z)*t, pad)) return false;
    }
    return true;
  }

  function findRoute(from, to) {
    const rects = allRects(from.id, to.id);
    const fr = rectOf(from), tr = rectOf(to);
    const walk = new Uint8Array(W*H);
    const cost = new Float32Array(W*H).fill(Infinity);
    const prev = new Int32Array(W*H).fill(-1);
    const closed = new Uint8Array(W*H);
    const startPoint = new Array(W*H);
    for (let z=0; z<H; z++) for (let x=0; x<W; x++) {
      const wx=MIN_X+x+0.5, wz=MIN_Z+z+0.5;
      walk[z*W+x] = blocked(rects,wx,wz,0.22) || inside(fr,wx,wz) || inside(tr,wx,wz) ? 0 : 1;
    }
    function edgePoint(b, r, x, z) {
      if (!b.footprint || (!b.footprint[0] && !b.footprint[1])) return {x:b.x,z:b.z};
      const dx=x-b.x, dz=z-b.z;
      const hw=(r.maxX-r.minX)*0.5, hh=(r.maxZ-r.minZ)*0.5;
      const sx=Math.abs(dx)>0.0001 ? hw/Math.abs(dx) : Infinity;
      const sz=Math.abs(dz)>0.0001 ? hh/Math.abs(dz) : Infinity;
      const s=Math.min(sx,sz);
      // Prefer a perpendicular exit when the point is directly beside a face.
      if (x>=r.minX && x<=r.maxX) return {x, z:z<b.z ? r.minZ : r.maxZ};
      if (z>=r.minZ && z<=r.maxZ) return {x:x<b.x ? r.minX : r.maxX, z};
      return {x:b.x+dx*s, z:b.z+dz*s};
    }

    const heap=[];
    function push(item) {
      heap.push(item);
      let i=heap.length-1;
      while(i>0) {
        const p=(i-1)>>1;
        if(heap[p].f<=item.f) break;
        heap[i]=heap[p]; i=p;
      }
      heap[i]=item;
    }
    function pop() {
      const top=heap[0], last=heap.pop();
      if(heap.length) {
        let i=0;
        while(true) {
          let c=i*2+1;
          if(c>=heap.length) break;
          if(c+1<heap.length && heap[c+1].f<heap[c].f) c++;
          if(heap[c].f>=last.f) break;
          heap[i]=heap[c]; i=c;
        }
        heap[i]=last;
      }
      return top;
    }
    const point = i => ({x:MIN_X+(i%W)+0.5,z:MIN_Z+Math.floor(i/W)+0.5});
    for(let i=0;i<W*H;i++) {
      if(!walk[i]) continue;
      const p=point(i);
      if(inside(fr,p.x,p.z,0.85)) {
        const e=edgePoint(from,fr,p.x,p.z);
        if(!clearLine(rects,e,p,0.05)) continue;
        cost[i]=Math.hypot(e.x-p.x,e.z-p.z);
        startPoint[i]=e;
        push({i,f:cost[i]+Math.hypot(to.x-p.x,to.z-p.z)});
      }
    }
    let end=-1;
    while(heap.length) {
      const cur=pop().i;
      if(closed[cur]) continue;
      closed[cur]=1;
      const p=point(cur);
      const isLandmark=!to.footprint || (!to.footprint[0] && !to.footprint[1]);
      if ((isLandmark && Math.hypot(p.x-to.x,p.z-to.z)<1.15) ||
          (!isLandmark && inside(tr,p.x,p.z,0.85))) {
        const e=isLandmark ? {x:to.x,z:to.z} : edgePoint(to,tr,p.x,p.z);
        if(clearLine(rects,p,e,0.02)) { end=cur; break; }
      }
      const cx=cur%W, cz=Math.floor(cur/W);
      for(let dz=-1;dz<=1;dz++) for(let dx=-1;dx<=1;dx++) {
        if(!dx&&!dz) continue;
        const nx=cx+dx,nz=cz+dz;
        if(nx<0||nz<0||nx>=W||nz>=H) continue;
        const ni=nz*W+nx;
        if(!walk[ni]||closed[ni]) continue;
        if(dx&&dz&&(!walk[cz*W+nx]||!walk[nz*W+cx])) continue;
        const nc=cost[cur]+(dx&&dz?Math.SQRT2:1);
        if(nc<cost[ni]) {
          cost[ni]=nc; prev[ni]=cur;
          push({i:ni,f:nc+Math.hypot(MIN_X+nx+0.5-to.x,MIN_Z+nz+0.5-to.z)});
        }
      }
    }
    if(end<0) return null;
    const cells=[];
    for(let i=end;i>=0;i=prev[i]) cells.push(i);
    cells.reverse();
    const route=[startPoint[cells[0]]];
    for(const i of cells) route.push(point(i));
    const p=point(end);
    route.push((!to.footprint || (!to.footprint[0]&&!to.footprint[1])) ? {x:to.x,z:to.z} : edgePoint(to,tr,p.x,p.z));

    const simple=[route[0]];
    let at=0;
    while(at<route.length-1) {
      let next=at+1;
      for(let j=route.length-1;j>at+1;j--) {
        if(clearLine(rects,route[at],route[j],0.38)) {next=j;break;}
      }
      simple.push(route[next]);
      at=next;
    }
    // Gently round corners without cutting through obstacles.
    for(let pass=0;pass<2;pass++) {
      if(simple.length<3) break;
      const smooth=[simple[0]];
      for(let i=1;i<simple.length-1;i++) {
        const a=simple[i-1],b=simple[i],c=simple[i+1];
        const p1={x:b.x*0.75+a.x*0.25,z:b.z*0.75+a.z*0.25};
        const p2={x:b.x*0.75+c.x*0.25,z:b.z*0.75+c.z*0.25};
        smooth.push(p1,p2);
      }
      smooth.push(simple[simple.length-1]);
      let safe=true;
      for(let i=0;i<smooth.length-1;i++) if(!clearLine(rects,smooth[i],smooth[i+1],0.05)){safe=false;break;}
      if(!safe) break;
      simple.splice(0,simple.length,...smooth);
    }
    return simple;
  }

  function sampleRoute(route) {
    const samples=[];
    let total=0;
    for(let i=0;i<route.length-1;i++) {
      const a=route[i],b=route[i+1];
      const d=Math.hypot(b.x-a.x,b.z-a.z);
      const n=Math.max(1,Math.ceil(d/0.3));
      for(let j=0;j<n;j++) {
        const t=j/n;
        samples.push({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,s:total+d*t});
      }
      total+=d;
    }
    const last=route[route.length-1];
    samples.push({x:last.x,z:last.z,s:total});
    return {samples,total};
  }

  function makePath(route,width) {
    const {samples,total}=sampleRoute(route);
    const positions=[],uvs=[],world=[],indices=[];
    for(let i=0;i<samples.length;i++) {
      const p=samples[i];
      const a=samples[Math.max(0,i-1)],b=samples[Math.min(samples.length-1,i+1)];
      const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;
      for(let side=-1;side<=1;side+=2) {
        const x=p.x-dz/l*width*0.5*side;
        const z=Math.min(21.98,p.z+dx/l*width*0.5*side);
        // The coping stones along the quay edge stand slightly above the ground.
        const y=z>21.5 ? Math.max(getTerrainHeight(x,z),0.20)+0.025 : getTerrainHeight(x,z)+0.035;
        positions.push(x,y,z);
        uvs.push((side+1)*0.5,total>0?p.s/total:0);
        world.push(x,z,p.s);
      }
      if(i<samples.length-1) {
        const k=i*2;
        indices.push(k,k+1,k+2,k+1,k+3,k+2);
      }
    }
    const geo=new THREE.BufferGeometry();
    geo.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
    geo.setAttribute('uv',new THREE.Float32BufferAttribute(uvs,2));
    geo.setAttribute('pathWorld',new THREE.Float32BufferAttribute(world,3));
    geo.setIndex(indices);
    const mat=new THREE.ShaderMaterial({
      transparent:true,depthWrite:false,side:THREE.DoubleSide,
      polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2,
      uniforms:{uProgress:{value:0},uLength:{value:total}},
      vertexShader:[
        'attribute vec3 pathWorld;',
        'varying vec2 vUv; varying vec3 vPath;',
        'void main(){ vUv=uv; vPath=pathWorld; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }'
      ].join('\n'),
      fragmentShader:[
        'uniform float uProgress; uniform float uLength;',
        'varying vec2 vUv; varying vec3 vPath;',
        'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
        'float noise(vec2 p){vec2 i=floor(p);vec2 f=fract(p);f=f*f*(3.0-2.0*f);return mix(mix(hash(i),hash(i+vec2(1.,0.)),f.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),f.x),f.y);}',
        'void main(){',
        ' vec2 p=vPath.xy;',
        ' float n=noise(p*2.4); float fine=noise(p*13.0); float broad=noise(p*0.85+4.2);',
        ' float across=abs(vUv.x-0.5)*2.0;',
        ' float edge=1.0-smoothstep(0.35,0.98,across+(n-0.5)*0.65+(fine-0.5)*0.18);',
        ' float reveal=1.0-smoothstep(uProgress*1.12-0.12,uProgress*1.12,vUv.y);',
        ' if(uProgress>=1.0) reveal=1.0;',
        ' float ends=smoothstep(0.0,0.025,vUv.y);',
        ' float wear=0.72+0.28*broad;',
        ' vec3 mud=mix(vec3(0.055,0.039,0.026),vec3(0.145,0.102,0.062),n*0.65+fine*0.35);',
        ' float foot=0.0;',
        ' float cell=floor(vPath.z/0.48);',
        ' float side=mod(cell,2.0)<1.0?-1.0:1.0;',
        ' vec2 fp=vec2((vUv.x-0.5-side*0.16)*3.4,fract(vPath.z/0.48)-0.5);',
        ' foot=1.0-smoothstep(0.12,0.30,length(fp*vec2(1.0,0.85)));',
        ' mud*=1.0-foot*0.22;',
        ' float alpha=edge*wear*reveal*ends*0.88;',
        ' if(alpha<0.006||uProgress<=0.0) discard;',
        ' gl_FragColor=vec4(mud,alpha);',
        ' #include <tonemapping_fragment>',
        ' #include <colorspace_fragment>',
        '}'
      ].join('\n')
    });
    const mesh=new THREE.Mesh(geo,mat);
    mesh.name='building_mud_path';
    mesh.renderOrder=1;
    mesh.raycast=()=>{};
    return {mesh,type:'path',route};
  }

  const tmp=new THREE.Object3D();
  function makeFence(route) {
    const {samples,total}=sampleRoute(route);
    const n=Math.max(1,Math.floor(total));
    const mesh=new THREE.InstancedMesh(fenceGeo,crateMat,n);
    for(let i=0;i<n;i++) {
      const k=Math.min(samples.length-2,Math.floor((i+0.5)/n*(samples.length-1)));
      const a=samples[k],b=samples[k+1];
      tmp.position.set((a.x+b.x)/2,getTerrainHeight(a.x,a.z),(a.z+b.z)/2);
      tmp.rotation.set(0,Math.atan2(b.x-a.x,b.z-a.z),0);
      tmp.scale.set(1,1,Math.max(0.1,total/n));
      tmp.updateMatrix();
      mesh.setMatrixAt(i,tmp.matrix);
    }
    tmp.scale.set(1,1,1);
    mesh.userData.total=n;
    mesh.raycast=()=>{};
    return {mesh,type:'fence',route};
  }

  function remove(id) {
    const r=records.get(id);
    if(!r) return;
    root.remove(r.group);
    for(const c of r.connections) {
      if(c.type==='path'){c.mesh.geometry.dispose();c.mesh.material.dispose();}
      else c.mesh.dispose();
    }
    records.delete(id);
  }

  function register(b) {
    buildings.set(b.id,b);
  }

  function placeProps(b,route,count) {
    const props=[];
    const rects=allRects(null,null);
    let dx=0,dz=1;
    if(route&&route.length>1) {
      dx=route[1].x-route[0].x; dz=route[1].z-route[0].z;
      const l=Math.hypot(dx,dz)||1; dx/=l;dz/=l;
    }
    const sx=route&&route.length?route[0].x:b.x;
    const sz=route&&route.length?route[0].z:b.z+(b.footprint[1]/2);
    const candidates=[];
    candidates.push(
      {x:sx+dx*0.65-dz*1.25,z:sz+dz*0.65+dx*1.25},
      {x:sx+dx*1.35-dz*1.35,z:sz+dz*1.35+dx*1.35},
      {x:sx+dx*0.65+dz*1.25,z:sz+dz*0.65-dx*1.25},
      {x:sx+dx*1.35+dz*1.35,z:sz+dz*1.35-dx*1.35}
    );
    const hw=b.footprint[0]/2+0.55, hh=b.footprint[1]/2+0.55;
    for(let i=0;i<5;i++) {
      const t=-1+i*0.5;
      candidates.push(
        {x:b.x+t*hw,z:b.z+hh},{x:b.x+hw,z:b.z+t*hh},
        {x:b.x-hw,z:b.z+t*hh},{x:b.x+t*hw,z:b.z-hh}
      );
    }
    for(let i=0;i<candidates.length&&props.length<count;i++) {
      const p=candidates[i];
      if(p.x<-18.6||p.x>18.6||p.z<-18.6||p.z>15.1) continue;
      if(blocked(rects,p.x,p.z,0.42)) continue;
      let ok=true;
      for(const q of props) if(Math.hypot(q.x-p.x,q.z-p.z)<0.72) ok=false;
      // Keep props off all routes belonging to this building.
      for(const c of currentConnections) {
        for(let j=0;j<c.route.length-1;j++) {
          const a=c.route[j],e=c.route[j+1];
          const vx=e.x-a.x,vz=e.z-a.z;
          const l2=vx*vx+vz*vz;
          const t=l2?Math.max(0,Math.min(1,((p.x-a.x)*vx+(p.z-a.z)*vz)/l2)):0;
          if(Math.hypot(p.x-(a.x+vx*t),p.z-(a.z+vz*t))<0.95) ok=false;
        }
      }
      if(!ok) continue;
      const mesh=new THREE.Mesh(crateGeo,crateMat);
      const scale=props.length===0?1.15:0.82;
      mesh.name='building_settled_crate';
      mesh.position.set(p.x,getTerrainHeight(p.x,p.z),p.z);
      mesh.rotation.y=0.25+props.length*0.55;
      mesh.scale.setScalar(scale);
      mesh.castShadow=true; mesh.receiveShadow=true;
      mesh.raycast=()=>{};
      props.push({mesh,x:p.x,z:p.z,y:mesh.position.y,scale,delay:0.25+props.length*0.28,landed:false});
    }
    return props;
  }
  let currentConnections=[];

  // Reusable completion hook. connections: [{target: registered id, type:'path'|'fence', width?}].
  function complete(b, options={}, instant=false) {
    register(b);
    remove(b.id);
    const group=new THREE.Group();
    group.name='neighbours_'+b.id;
    const connections=[];
    const list=options.connections||[];
    for(let i=0;i<list.length;i++) {
      const spec=list[i];
      const target=typeof spec.target==='string'
        ? (buildings.get(spec.target)||LANDMARKS[spec.target])
        : spec.target;
      if(!target) continue;
      const route=findRoute(b,target);
      if(!route) continue;
      const c=spec.type==='fence'?makeFence(route):makePath(route,spec.width||1.15);
      connections.push(c);
      group.add(c.mesh);
    }
    currentConnections=connections;
    const props=placeProps(b,connections.length?connections[0].route:null,options.props||0);
    for(const p of props) group.add(p.mesh);
    root.add(group);
    const rec={id:b.id,group,connections,props,time:0,active:true,hidden:false};
    records.set(b.id,rec);
    apply(rec,instant);
    for(let i=0;i<hooks.length;i++) hooks[i](b,{instant,connections,props});
    return rec;
  }

  function apply(r,instant=false) {
    const t=instant?100:r.time;
    for(let i=0;i<r.connections.length;i++) {
      const c=r.connections[i];
      const k=Math.max(0,Math.min(1,(t-i*0.12)/1.35));
      const eased=k*k*(3-2*k);
      if(c.type==='path') c.mesh.material.uniforms.uProgress.value=eased;
      else c.mesh.count=Math.ceil(c.mesh.userData.total*eased);
    }
    for(let i=0;i<r.props.length;i++) {
      const p=r.props[i];
      const k=(t-p.delay)/0.42;
      if(k<0){p.mesh.visible=false;continue;}
      p.mesh.visible=true;
      let y=0,sy=1;
      if(k<0.32) {
        const f=k/0.32;
        y=0.75*(1-f*f); sy=1.08;
      } else {
        if(!p.landed) {
          p.landed=true;
          if(!instant&&onPropImpact) onPropImpact(p.x,p.y,p.z);
        }
        const f=Math.min(1,(k-0.32)/0.68);
        sy=1-0.16*Math.sin(f*Math.PI*2)*(1-f);
        y=0.06*Math.sin(f*Math.PI)*(1-f);
      }
      if(k>=1){y=0;sy=1;}
      p.mesh.position.y=p.y+y;
      const sxz=1+(1-sy)*0.5;
      p.mesh.scale.set(p.scale*sxz,p.scale*sy,p.scale*sxz);
    }
    if(t>=1.8) {
      r.active=false;
      if(renderer) renderer.shadowMap.needsUpdate=true;
    }
  }

  function hide(id,hidden=true) {
    const r=records.get(id);
    if(r){r.hidden=hidden;r.group.visible=!hidden;}
  }

  function update(dt) {
    for(const r of records.values()) {
      if(!r.active||r.hidden) continue;
      r.time+=dt;
      apply(r,false);
    }
  }

  function nearest(b,maxDistance=Infinity) {
    let best=null,dist=maxDistance;
    for(const other of buildings.values()) {
      if(other.id===b.id) continue;
      const d=Math.hypot(other.x-b.x,other.z-b.z);
      if(d<dist){dist=d;best=other;}
    }
    return best;
  }

  return {
    root,register,complete,hide,remove,update,nearest,
    unregister(id){remove(id);buildings.delete(id);},
    onComplete(fn){hooks.push(fn);return ()=>{const i=hooks.indexOf(fn);if(i>=0)hooks.splice(i,1);};},
  };
}
