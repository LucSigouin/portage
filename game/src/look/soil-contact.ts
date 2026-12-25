import * as THREE from 'three';

// Each rest occupies under ten metres. Draw its contact once in local
// coordinates. The footprint is sharp even for a six-centimetre stem.
const SIZE = 192;
const WIDTH = 10;
export function soilContact(x: number, z: number, acrossX: number, acrossZ: number) {
  const pixels = new Uint8Array(SIZE * SIZE);
  const map = new THREE.DataTexture(pixels, SIZE, SIZE, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const frame = new THREE.Vector4(x, z, acrossX / WIDTH, acrossZ / WIDTH);
  function shade(u: number, v: number, radius: number, strength: number) {
    const a = (u / WIDTH + 0.5) * SIZE - 0.5;
    const b = (v / WIDTH + 0.5) * SIZE - 0.5;
    const r = (radius * SIZE) / WIDTH;
    for (let row = Math.max(0, Math.ceil(b - r)); row <= Math.min(SIZE - 1, b + r); row++) {
      for (let col = Math.max(0, Math.ceil(a - r)); col <= Math.min(SIZE - 1, a + r); col++) {
        const f = 1 - ((col - a) ** 2 + (row - b) ** 2) / (r * r);
        if (f <= 0) continue;
        const index = row * SIZE + col;
        pixels[index] = Math.max(pixels[index], 255 * f * f * strength);
      }
    }
  }
  return { frame, map, shade };
}
