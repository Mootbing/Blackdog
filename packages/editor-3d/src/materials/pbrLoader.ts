import * as THREE from 'three';

interface TextureSetResult {
  albedo: THREE.Texture;
  normal: THREE.Texture;
  roughness: THREE.Texture;
  ao: THREE.Texture;
}

const textureCache = new Map<string, THREE.Texture>();
const textureLoader = new THREE.TextureLoader();

/**
 * Load a single texture with caching and wrapping configuration.
 */
function loadTexture(
  url: string,
  repeatX: number,
  repeatY: number,
): Promise<THREE.Texture> {
  const cacheKey = `${url}__${repeatX}x${repeatY}`;

  const cached = textureCache.get(cacheKey);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve, reject) => {
    textureLoader.load(
      url,
      (texture) => {
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.repeat.set(repeatX, repeatY);
        texture.needsUpdate = true;

        textureCache.set(cacheKey, texture);
        resolve(texture);
      },
      undefined,
      reject,
    );
  });
}

/**
 * Load a complete PBR texture set for a material.
 *
 * @param textureSetId - Identifier for the texture set (used to build URLs)
 * @param roomWidth - Room dimension for computing texture repeat (meters)
 * @param roomDepth - Room dimension for computing texture repeat (meters)
 * @param realWorldScale - Meters per texture tile (how large one repeat is in real life)
 * @param baseUrl - Base URL for texture assets
 */
export async function loadTextureSet(
  textureSetId: string,
  roomWidth = 4,
  roomDepth = 4,
  realWorldScale = 1,
  baseUrl = '/assets/textures',
): Promise<TextureSetResult> {
  const repeatX = roomWidth / realWorldScale;
  const repeatY = roomDepth / realWorldScale;

  const prefix = `${baseUrl}/${textureSetId}`;

  const [albedo, normal, roughness, ao] = await Promise.all([
    loadTexture(`${prefix}/albedo.jpg`, repeatX, repeatY),
    loadTexture(`${prefix}/normal.jpg`, repeatX, repeatY),
    loadTexture(`${prefix}/roughness.jpg`, repeatX, repeatY),
    loadTexture(`${prefix}/ao.jpg`, repeatX, repeatY),
  ]);

  return { albedo, normal, roughness, ao };
}

/**
 * Create a MeshStandardMaterial from a loaded PBR texture set.
 */
export function createPBRMaterial(
  textures: TextureSetResult,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map: textures.albedo,
    normalMap: textures.normal,
    roughnessMap: textures.roughness,
    aoMap: textures.ao,
  });
}

/**
 * Clear the texture cache. Call when leaving the editor to free GPU memory.
 */
export function clearTextureCache(): void {
  for (const texture of textureCache.values()) {
    texture.dispose();
  }
  textureCache.clear();
}
