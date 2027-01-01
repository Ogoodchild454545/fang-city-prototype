import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const KIT_BASE_URL = new URL('./', import.meta.url).href;
const gltfLoader = new GLTFLoader();
let ktxLoader = null;
let compressedLoader = null;
let useMobileTextures = false;
let kitAnisotropy = 4;

// Enabled only by pages that supply their renderer. Other users of the kit
// continue to load the original WebP assets.
export function configureKitTextures(renderer, { mobile = false } = {}) {
  if (!renderer || compressedLoader) return;
  useMobileTextures = mobile;
  kitAnisotropy = Math.max(1, Math.min(mobile ? 4 : 8, renderer.capabilities.getMaxAnisotropy()));
  const exts = ['WEBGL_compressed_texture_astc', 'WEBGL_compressed_texture_s3tc',
    'WEBGL_compressed_texture_etc', 'WEBGL_compressed_texture_etc1'];
  if (!exts.some(ext => renderer.extensions.has(ext))) return;
  compressedLoader = Promise.all([
    import('three/addons/loaders/KTX2Loader.js'),
    import('three/addons/libs/meshopt_decoder.module.js')
  ]).then(async ([{ KTX2Loader }, { MeshoptDecoder }]) => {
    ktxLoader = new KTX2Loader()
      .setTranscoderPath(new URL('basis/', KIT_BASE_URL).href)
      .setWorkerLimit(2)
      .detectSupport(renderer);
    await MeshoptDecoder.ready;
    const loader = new GLTFLoader();
    loader.setKTX2Loader(ktxLoader);
    loader.setMeshoptDecoder(MeshoptDecoder);
    return loader;
  });
}

let manifestPromise = null;
const gltfCache = new Map();

export async function loadManifest() {
  if (!manifestPromise) {
    manifestPromise = fetch(new URL('manifest.json?v=supply-20270101-c', KIT_BASE_URL).href).then((r) => {
      if (!r.ok) throw new Error('Failed to load kit manifest: ' + r.status);
      return r.json();
    });
  }
  return manifestPromise;
}

/**
 * Injects Fang City's dynamic rain-wetness, top-surface sheen, base dampness,
 * and subtle vertical rain streaks into any MeshStandardMaterial.
 */
export function applyRainWetnessShader(mat, sharedUniforms, opts = {}) {
  if (!mat || !sharedUniforms || !sharedUniforms.uRain) return mat;
  const waterY = opts.waterY ?? -1.25;
  const wetStrength = opts.wetStrength ?? 1.0;
  const isWaterAsset = !!opts.waterline;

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
        float rainStreak = (1.0 - obsUp) * smoothstep(0.45, 0.92, streakVal) * 0.08 * uRain;
        float baseDamp = 1.0 - smoothstep(0.0, 0.52, max(0.0, vObsWPos.y));
        diffuseColor.rgb *= mix(1.0, 0.84, baseDamp * 0.52);
        diffuseColor.rgb *= mix(1.0, 0.90, obsUp * uRain * 0.50 * uWetStrength);
        diffuseColor.rgb *= (1.0 - rainStreak);
        ${isWaterAsset ? `
        float hW = vObsWPos.y - uWaterY;
        float tideWet = 1.0 - smoothstep(0.12, 0.52, hW);
        diffuseColor.rgb *= mix(1.0, 0.58, tideWet);
        ` : ''}`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        float obsUpR = smoothstep(0.28, 0.85, vObsWNrm.y);
        float wetR = (obsUpR * 0.68 + 0.16) * uRain * uWetStrength;
        roughnessFactor = mix(roughnessFactor, max(0.14, roughnessFactor * 0.42), clamp(wetR, 0.0, 0.85));`
      );
  };
  mat.customProgramCacheKey = () => `fc-kit-wet-${isWaterAsset ? 1 : 0}-${wetStrength.toFixed(2)}`;
  mat.needsUpdate = true;
  return mat;
}

/**
 * Load a reusable 3D asset from assets/kit/ by manifest ID.
 * Returns { group: THREE.Group, meta: Object }.
 */
export async function loadKitAsset(assetId, opts = {}) {
  const manifest = await loadManifest();
  const meta = manifest.assets[assetId];
  if (!meta) throw new Error(`Unknown kit asset: ${assetId}`);

  if (!gltfCache.has(assetId)) {
    const url = new URL(meta.file + '?v=supply-20270101-c', KIT_BASE_URL).href;
    if (compressedLoader && meta.compressedFile) {
      const compressedFile = useMobileTextures && meta.mobileCompressedFile ? meta.mobileCompressedFile : meta.compressedFile;
      const compressedUrl = new URL(compressedFile + '?v=supply-20270101-c', KIT_BASE_URL).href;
      gltfCache.set(assetId, compressedLoader.then(loader => loader.loadAsync(compressedUrl)).catch(err => {
        console.warn('Compressed kit asset unavailable; loading original:', assetId, err);
        return gltfLoader.loadAsync(url);
      }));
    } else {
      gltfCache.set(assetId, gltfLoader.loadAsync(url));
    }
  }
  const gltf = await gltfCache.get(assetId);
  const group = gltf.scene.clone(true);
  // Use the same trilinear mipmapping and anisotropic filtering for every kit PBR asset.
  group.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat.name.endsWith('_PBR')) continue;
      for (const t of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.aoMap]) {
        if (!t || t.userData.kitFiltered) continue;
        t.userData.kitFiltered = true;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = !t.isCompressedTexture;
        t.anisotropy = kitAnisotropy;
        t.userData.baseAnisotropy = kitAnisotropy;
      }
    }
  });
  group.name = `kit_${assetId}`;

  const aoIntensity = opts.aoMapIntensity ?? 0.92;
  const envIntensity = opts.envMapIntensity ?? 1.25;

  group.traverse((obj) => {
    if (!obj.isMesh) return;
    obj.castShadow = true;
    obj.receiveShadow = true;
    if (opts.obstacleId) obj.userData.obstacleId = opts.obstacleId;
    if (obj.material) {
      // Clone material per instance so selection highlight or per-map wetness stays isolated
      const mat = obj.material.clone();
      if (mat.aoMap) mat.aoMapIntensity = aoIntensity;
      mat.envMapIntensity = envIntensity;
      if (opts.sharedUniforms) {
        applyRainWetnessShader(mat, opts.sharedUniforms, {
          waterY: opts.waterY,
          wetStrength: opts.wetStrength ?? 1.0,
          waterline: opts.waterline,
        });
      }
      obj.material = mat;
    }
  });

  return { group, meta };
}
