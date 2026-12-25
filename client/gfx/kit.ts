// Building blocks for everything drawn: colored shapes merged into one, and the ink-and-flat-color look.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const FOG = 0x5a1a1c;
const ramp = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1); ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;
export const toon = (o: THREE.MeshToonMaterialParameters = {}) => new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, ...o });
export const glow = (o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ vertexColors: true, ...o });
/** a shape with one color, moved and turned into place */
export function part(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute('uv'); const n = q.getAttribute('position').count, c = new THREE.Color(color), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3); q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  q.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return q;
}
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d), cyl = (a: number, b: number, h: number, n = 10) => new THREE.CylinderGeometry(a, b, h, n), ball = (r: number, n = 10) => new THREE.SphereGeometry(r, n, Math.max(6, n - 2)), cone = (r: number, h: number, n = 10) => new THREE.ConeGeometry(r, h, n);
export const merge = (...g: THREE.BufferGeometry[]) => mergeGeometries(g.flat())!;
/** flat four-sided pieces, collected into one mesh */
export class Quads {
  pos: number[] = []; col: number[] = []; uv: number[] = [];
  add(a: number[], b: number[], c: number[], d: number[], color: THREE.ColorRepresentation, uv?: [number, number, number, number]) { const k = new THREE.Color(color), at = this.pos.length / 3; this.pos.push(...a, ...b, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) this.col.push(k.r, k.g, k.b); const [u0, v0, u1, v1] = uv ?? [0, 0, 1, 1]; this.uv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1); return at; }
  floor(x0: number, x1: number, z0: number, z1: number, y: number, color: THREE.ColorRepresentation, uv?: [number, number, number, number]) { return this.add([x0, y, z1], [x1, y, z1], [x1, y, z0], [x0, y, z0], color, uv); }
  /** a sheet on a wall with outward direction (nx, nz), centered on x, z */
  wall(x: number, z: number, nx: number, nz: number, w: number, y0: number, y1: number, off: number, color: THREE.ColorRepresentation, uv?: [number, number, number, number]) { const rx = nz, rz = -nx, cx = x + nx * off, cz = z + nz * off, h = w / 2; return this.add([cx - rx * h, y0, cz - rz * h], [cx + rx * h, y0, cz + rz * h], [cx + rx * h, y1, cz + rz * h], [cx - rx * h, y1, cz - rz * h], color, uv); }
  mesh(m: THREE.Material) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.computeVertexNormals(); return new THREE.Mesh(g, m); }
}
