// The picture as a whole: renderer, light, camera, cars, and short-lived effects.
import * as THREE from 'three';
import { TINTS, type City } from '../../shared/city.ts';
import type { CarView } from '../../shared/protocol.ts';
import { Crowd, type Body } from './crowd.ts';
import { FOG, box, cyl, merge, part, toon } from './kit.ts';
import { Things, carShape } from './things.ts';
import { Town } from './town.ts';

const CARS = ['black', 'red', 'green', 'white', 'yellow', 'blue'], BITS = 240;
interface Bit { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; size: number; color: number }
export class Stage {
  readonly renderer: THREE.WebGLRenderer; readonly scene = new THREE.Scene(); readonly cam = new THREE.PerspectiveCamera(62, 1, 0.15, 2600); readonly town: Town; readonly things: Things; readonly crowd = new Crowd(); readonly gun: THREE.Object3D; readonly ring: THREE.Mesh; private cars = new Map<number, THREE.Object3D>(); private shapes = new Map<string, THREE.BufferGeometry>(); private paint = toon(); private bits: Bit[] = []; private bitMesh: THREE.InstancedMesh; private trails: { m: THREE.Mesh; life: number }[] = []; private o = new THREE.Object3D(); private resize = () => this.fit(); private low = false; private fog: THREE.FogExp2;
  constructor(canvas: HTMLCanvasElement, city: City) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); this.scene.fog = this.fog = new THREE.FogExp2(FOG, 0.002); this.scene.add(new THREE.HemisphereLight(0xffe6da, 0x55627a, 1.9)); const moon = new THREE.DirectionalLight(0xfff2dc, 1.7); moon.position.set(0.6, 0.8, -0.35); this.scene.add(moon);
    this.town = new Town(city); this.things = new Things(city); this.scene.add(this.town.group, this.things.group, this.crowd.group, this.cam);
    this.gun = new THREE.Mesh(merge(part(box(0.045, 0.075, 0.62), 0x1a1e27, 0, 0, -0.1), part(cyl(0.013, 0.013, 0.62, 8), 0x2a303c, 0, 0.018, -0.68, Math.PI / 2), part(cyl(0.03, 0.03, 0.3, 10), 0x0a0c11, 0, 0.085, -0.1, Math.PI / 2), part(cyl(0.042, 0.03, 0.07, 10), 0x0a0c11, 0, 0.085, -0.27, Math.PI / 2), part(box(0.04, 0.13, 0.26), 0x251a16, 0, -0.045, 0.3), part(box(0.03, 0.12, 0.05), 0x251a16, 0, -0.085, 0.08), part(cyl(0.02, 0.02, 0.12, 8), 0x2a303c, 0, 0.018, -1.02, Math.PI / 2)), this.paint); this.gun.position.set(0.22, -0.2, -0.42); this.gun.rotation.set(0.03, 0.05, 0); this.gun.visible = false; this.cam.add(this.gun);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.58, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -10 })); this.ring.renderOrder = 4; this.ring.visible = false; this.scene.add(this.ring);
    this.bitMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), BITS); this.bitMesh.frustumCulled = false; this.bitMesh.count = 0; this.bitMesh.setColorAt(0, new THREE.Color()); this.scene.add(this.bitMesh); addEventListener('resize', this.resize); this.fit();
  }
  quality(low: boolean) { this.low = low; this.fit(); }
  private fit() { const w = innerWidth, h = innerHeight; this.renderer.setPixelRatio(this.low ? 0.75 : Math.min(devicePixelRatio, 1.5)); this.renderer.setSize(w, h, false); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  /** a scope sees through more of the mist */
  look(fov: number, clear: number) { if (this.cam.fov !== fov) { this.cam.fov = fov; this.cam.updateProjectionMatrix(); } const k = 0.0021 * clear; this.fog.density = k; this.town.fog(k); }
  private shape(k: string, make: () => THREE.BufferGeometry) { let g = this.shapes.get(k); if (!g) this.shapes.set(k, (g = make())); return g; }
  setCars(list: CarView[]) { const seen = new Set<number>(); for (const c of list) { seen.add(c.id); let o = this.cars.get(c.id); if (!o) { const boss = c.kind === 1; o = new THREE.Group(); o.add(new THREE.Mesh(boss ? this.shape('boss', () => carShape(0xf3efe4, 1.35)) : c.kind === 2 ? this.shape('police', () => merge(carShape(0x0d1119), part(box(1.8, 0.42, 1.5), 0xe8e4d8, 0, 0.66, 0.15), part(box(1, 0.1, 0.3), 0x8a95a3, 0, 1.48, 0.2), part(cyl(0.16, 0.2, 0.24, 10), 0xff2a1c, 0, 1.6, 0.2))) : this.shape(CARS[c.tint], () => carShape(TINTS[CARS[c.tint]])), this.paint)); const beam = new THREE.Mesh(this.shape('beam', () => new THREE.CylinderGeometry(0.3, 2, 9, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0.7, -6.8)), new THREE.MeshBasicMaterial({ color: 0xffd98a, transparent: true, opacity: 0.045, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); o.add(beam); this.cars.set(c.id, o); this.scene.add(o); } o.position.set(c.x, 0, c.z); o.rotation.y = c.yaw; } for (const [id, o] of this.cars) if (!seen.has(id)) { this.scene.remove(o); this.cars.delete(id); } }
  burst(x: number, y: number, z: number, color: number, n: number, v = 3, size = 0.08) { for (let i = 0; i < n; i++) { if (this.bits.length >= BITS) this.bits.shift(); const a = Math.random() * 6.3, u = Math.random(); this.bits.push({ x, y, z, vx: Math.cos(a) * v * u, vy: v * (0.4 + Math.random() * 0.8), vz: Math.sin(a) * v * u, life: 0.5 + Math.random() * 0.5, size: size * (0.5 + Math.random()), color }); } }
  trail(a: THREE.Vector3, b: THREE.Vector3) { const d = b.clone().sub(a), l = d.length(); if (l < 1) return; const m = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, l), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); m.position.copy(a).addScaledVector(d, 0.5); m.lookAt(b); this.scene.add(m); this.trails.push({ m, life: 0.35 }); }
  render(t: number, dt: number, people: Body[]) {
    this.town.update(t, dt, people); this.things.update(t); this.cam.updateMatrixWorld(); this.crowd.draw(people, this.cam, t); const o = this.o, c = new THREE.Color(); this.bits = this.bits.filter(b => (b.life -= dt) > 0);
    this.bits.forEach((b, i) => { b.vy -= 9 * dt; b.x += b.vx * dt; b.z += b.vz * dt; b.y = Math.max(0.03, b.y + b.vy * dt); o.position.set(b.x, b.y, b.z); o.rotation.set(b.life * 9, b.life * 7, 0); o.scale.setScalar(b.size); o.updateMatrix(); this.bitMesh.setMatrixAt(i, o.matrix); this.bitMesh.setColorAt(i, c.set(b.color)); }); this.bitMesh.count = this.bits.length; this.bitMesh.instanceMatrix.needsUpdate = true; if (this.bitMesh.instanceColor) this.bitMesh.instanceColor.needsUpdate = true;
    this.trails = this.trails.filter(q => { q.life -= dt; (q.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, q.life * 2.5); if (q.life > 0) return true; this.scene.remove(q.m); q.m.geometry.dispose(); return false; }); this.renderer.render(this.scene, this.cam);
  }
  dispose() { removeEventListener('resize', this.resize); this.scene.traverse(o => { const m = o as THREE.Mesh; m.geometry?.dispose(); }); this.renderer.dispose(); }
}
