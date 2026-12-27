// The city as drawn: tower blocks with scattered lit windows, streets, shop fronts, signs, roofs, and the red sky over it.
import * as THREE from 'three';
import { ALLEY, AVE, AVES, City, HALF_X, HALF_Z, rim, SHOPS, ST, STREETS, TINTS, type Box } from '../../shared/city.ts';
import { Rng } from '../../shared/rng.ts';
import { box, cone, cyl, glow, merge, part, Quads, toon } from './kit.ts';

const BLOCK_V = `attribute vec2 info; varying vec3 vP; flat varying vec3 vN; flat varying vec2 vI; varying float vD; void main(){ vP=position; vN=normal; vI=info; vec4 m=viewMatrix*vec4(position,1.); vD=-m.z; gl_Position=projectionMatrix*m; }`;
const BLOCK_F = `varying vec3 vP; flat varying vec3 vN; flat varying vec2 vI; varying float vD; uniform float uFog; uniform vec3 uMist;
float h(vec2 p){ p=mod(p,vec2(1021.,1013.)); p=fract(p*vec2(.1234,.4562)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){
  vec3 c; bool side=abs(vN.x)>.5; vec2 face=abs(vN.y)>.2?vP.xz:side?vP.zy:vP.xy; float grain=h(floor(face*9.))-.5; grain*=1.-smoothstep(20.,90.,vD);
  if(vN.y>.97) c=vec3(.075,.135,.195); else if(vN.y>.2){ c=vN.x+vN.z*.6>0.?vec3(.115,.085,.085):vec3(.035,.032,.05); if(vD<150.) c*=fract(vP.y*2.6)<.16?.62:1.; } else if(vN.y<-.5) c=vec3(.01,.014,.024); else if(vN.x>.5) c=vec3(.014,.028,.052); else if(vN.x<-.5) c=vec3(.006,.010,.022); else if(vN.z>.5) c=vec3(.021,.042,.074); else c=vec3(.004,.007,.016);
  c*=1.+grain*.16; if(abs(vN.y)<.2) c*=.82+.3*smoothstep(0.,45.,vP.y);
  if(vI.y>=0. && abs(vN.y)<.2 && vP.y>6.){ vec2 u=vec2(side?vP.z:vP.x, vP.y-6.); vec2 cell=vec2(2.7,3.6); vec2 k=floor(u/cell), f=fract(u/cell)*cell; float r=h(k+floor(vI.x+.5)*vec2(3.,7.)+vec2((side?170.:30.)+floor(vN.x+.5)*50.+floor(vN.z+.5)*90.,11.));
    bool in_=f.x>.85&&f.x<1.95&&f.y>1.&&f.y<2.7; float near=1.-smoothstep(60.,220.,vD); if(in_){ if(r<vI.y){ bool cross_=abs(f.x-1.4)<.05||abs(f.y-1.95)<.05; vec3 w=h(k+vec2(77.,floor(vI.x+.5)))<.62?vec3(1.,.76,.26):vec3(.86,.93,1.); if(!cross_||vD>120.) c=w*(h(k+vec2(floor(vI.x+.5),331.))*.35+.72); } else c=mix(c,c*.55,near); } else if(abs(f.y-.35)<.1) c=mix(c,c*1.35,near); }
  float f=1.-exp(-uFog*uFog*vD*vD); vec3 mist=mix(uMist*2.3,uMist,smoothstep(0.,55.,vP.y)); gl_FragColor=vec4(mix(c,mist,f),1.);
  #include <colorspace_fragment>
}`;
const SKY_F = `varying vec3 vP; uniform float uT; float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); } float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 d=normalize(vP); float y=max(d.y,0.); vec3 c=mix(vec3(.62,.13,.05),vec3(.36,.016,.012),smoothstep(0.,.22,y)); c=mix(c,vec3(.10,.004,.008),smoothstep(.2,.75,y));
  vec2 q=d.xz/(d.y+.16); q.x+=uT*.006; float s=n(vec2(q.x*1.1+q.y*.7,q.y*3.4-q.x*1.8))*.65+n(vec2(q.x*4.,q.y*12.-q.x*6.))*.35; c=mix(c,vec3(.010,.003,.006),smoothstep(.56,.62,s)*smoothstep(.02,.16,y));
  vec3 m=normalize(vec3(.62,.30,-.5)); float a=dot(d,m); if(a>.9962) c=vec3(.93,.90,.80)*(.86+.14*step(.5,n(d.xy*46.))); else c+=vec3(.35,.10,.06)*pow(max(a,0.),60.);
  gl_FragColor=vec4(c,1.);
  #include <colorspace_fragment>
}`;

export class Town {
  readonly group = new THREE.Group(); private wall: THREE.ShaderMaterial; private sky: THREE.ShaderMaterial; private beams: THREE.Mesh[] = []; private blimp: THREE.Object3D; private leaf: THREE.InstancedMesh; private open: Float32Array; private near = new Map<number, number[]>(); private city: City; private panes!: THREE.Mesh; private paneAt: number[] = []; private dark = new Set<number>(); private o = new THREE.Object3D();
  constructor(city: City) {
    this.city = city; const add = (m: THREE.Object3D, order = 0) => { m.renderOrder = order; m.matrixAutoUpdate = false; m.updateMatrix(); this.group.add(m); return m; };
    this.wall = new THREE.ShaderMaterial({ vertexShader: BLOCK_V, fragmentShader: BLOCK_F, uniforms: { uFog: { value: 0.002 }, uMist: { value: new THREE.Color(0x5a1a1c) } } }); add(this.blocks());
    add(new THREE.Mesh(new THREE.SphereGeometry(1900, 32, 20), (this.sky = new THREE.ShaderMaterial({ vertexShader: 'varying vec3 vP; void main(){ vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: SKY_F, side: THREE.BackSide, depthWrite: false, uniforms: { uT: { value: 0 } } }))), -10);
    this.streets(add); this.fronts(add); this.roofs(add);
    this.leaf = new THREE.InstancedMesh(part(box(1.15, 2.35, 0.07), 0x5a2f22, 0.575, 1.18, 0), toon(), city.doors.length); this.leaf.frustumCulled = false; this.group.add(this.leaf); this.open = new Float32Array(city.doors.length); city.doors.forEach((d, i) => { const k = Math.floor(d.x / 4) * 1000 + Math.floor(d.z / 4); for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const q = k + a * 1000 + b, l = this.near.get(q); if (l) l.push(i); else this.near.set(q, [i]); } this.hang(i); });
    for (let i = 0; i < 4; i++) { const g = new THREE.ConeGeometry(26, 420, 20, 1, true); g.translate(0, -210, 0); g.rotateX(Math.PI); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0.075, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.set([-110, -20, 70, 140][i], 20, [-190, 170, -200, 180][i]); this.beams.push(m); this.group.add(m); }
    this.blimp = new THREE.Mesh(merge(part(new THREE.SphereGeometry(1, 18, 12).scale(30, 8, 8), 0x1b2433), part(box(9, 2.4, 3), 0x0c1019, 0, -9, 0), part(box(8, 8, 0.6), 0x141b28, -27, 4, 0), part(box(8, 0.6, 9), 0x141b28, -27, 0, 0), part(box(1.4, 1, 3.2), 0xffd37a, 3, -8.8, 0)), glow({ fog: false })); this.group.add(this.blimp);
  }
  fog(k: number) { this.wall.uniforms.uFog.value = k; }

  private blocks() {
    const pos: number[] = [], nor: number[] = [], info: number[] = [], put = (b: Box, seed: number, lit: number) => { const f = (a: number[], q: number[], c: number[], d: number[], n: number[]) => { pos.push(...a, ...q, ...c, ...a, ...c, ...d); for (let i = 0; i < 6; i++) { nor.push(...n); info.push(seed, lit); } }, { x0, x1, y0, y1, z0, z1 } = b;
      f([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0]); f([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1]); f([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1]); f([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0]); f([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0]); };
    const c = this.city, r = new Rng(c.seed + 5); for (const b of c.buildings) for (const t of b.tiers) { put(t, b.seed % 997, 0.05 + ((b.seed % 13) / 13) * 0.12); const o = b.roof >= 0 ? 0.02 : 0.25; put({ x0: t.x0 - o, x1: t.x1 + o, z0: t.z0 - o, z1: t.z1 + o, y0: t.y1 - 0.9, y1: t.y1 - 0.02 }, 0, -1); }
    for (const b of c.bridges) { put(b, 3, 0.55); pos.push(b.x0, b.y0, b.z0, b.x1, b.y0, b.z0, b.x1, b.y0, b.z1, b.x0, b.y0, b.z0, b.x1, b.y0, b.z1, b.x0, b.y0, b.z1); for (let i = 0; i < 6; i++) { nor.push(0, -1, 0); info.push(0, -1); } }
    for (const q of c.gables) { // two slopes, two ends, and dark eaves
      const { x0, x1, z0, z1, y0, y1 } = q, tri = (v: number[], n: number[], l = -1) => { pos.push(...v); for (let i = 0; i < 3; i++) { nor.push(...n); info.push(7, l); } }, four = (a: number[], b: number[], d: number[], e: number[], n: number[]) => { tri([...a, ...b, ...d], n); tri([...a, ...d, ...e], n); }, m = q.along === 'x' ? (z0 + z1) / 2 : (x0 + x1) / 2, h = y1 - y0, w = (q.along === 'x' ? z1 - z0 : x1 - x0) / 2, l = Math.hypot(h, w), u = w / l, o = h / l;
      if (q.along === 'x') { four([x0, y0, z1], [x1, y0, z1], [x1, y1, m], [x0, y1, m], [0, u, o]); four([x1, y0, z0], [x0, y0, z0], [x0, y1, m], [x1, y1, m], [0, u, -o]); tri([x1, y0, z1, x1, y0, z0, x1, y1, m], [1, 0, 0]); tri([x0, y0, z0, x0, y0, z1, x0, y1, m], [-1, 0, 0]); }
      else { four([x1, y0, z1], [x1, y0, z0], [m, y1, z0], [m, y1, z1], [o, u, 0]); four([x0, y0, z0], [x0, y0, z1], [m, y1, z1], [m, y1, z0], [-o, u, 0]); tri([x0, y0, z1, x1, y0, z1, m, y1, z1], [0, 0, 1]); tri([x1, y0, z0, x0, y0, z0, m, y1, z0], [0, 0, -1]); }
      four([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0]);
    }
    for (const q of c.roofs) { for (const b of rim(q)) put({ ...b, y0: b.y0 - 0.02 }, 0, -1); put(q.solids[0], 0, -1); }
    // the rest of the city, out of reach
    const far = (x0: number, x1: number, z0: number, z1: number, h: number) => { let b: Box = { x0, x1, z0, z1, y0: 0, y1: h }; const s = r.int(990); put(b, s, 0.1); for (let k = r.int(3); k > 0; k--) { const i = Math.min(b.x1 - b.x0, b.z1 - b.z0) * 0.16; b = { x0: b.x0 + i, x1: b.x1 - i, z0: b.z0 + i, z1: b.z1 - i, y0: b.y1, y1: b.y1 + r.range(10, 40) }; put(b, s, 0.1); } };
    for (const s of [-1, 1]) for (let row = 0; row < 5; row++) for (let x = -HALF_X - 260; x < HALF_X + 260;) { const w = r.range(22, 46), d0 = HALF_Z + 0.1 + row * 52, d1 = d0 + (row ? r.range(24, 40) : 24); far(x, x + w - (row ? 4 : 0), s > 0 ? d0 : -d1, s > 0 ? d1 : -d0, r.range(28, 60) + row * 22); x += w; }
    for (const s of [-1, 1]) for (let row = 0; row < 4; row++) for (let z = -HALF_Z; z < HALF_Z;) { const w = r.range(24, 40), d0 = HALF_X + 0.1 + row * 50, d1 = d0 + 34; far(s > 0 ? d0 : -d1, s > 0 ? d1 : -d0, z, Math.min(HALF_Z, z + w), r.range(30, 70) + row * 20); z += w; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 2)); const m = new THREE.Mesh(g, this.wall); m.frustumCulled = false; return m;
  }

  private streets(add: (m: THREE.Object3D, o?: number) => void) {
    const base = new Quads(), xs = [-HALF_X - 10, ...STREETS.flatMap(s => [s.x - ST.road, s.x + ST.road]), HALF_X + 10], zs = [-HALF_Z, ...AVES.flatMap(a => [a.z - AVE.road, a.z + AVE.road]), HALF_Z];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < zs.length; j++) base.floor(xs[i], xs[i + 1], zs[j], zs[j + 1], 0, i % 2 && j % 2 ? 0x1b2029 : i % 2 ? 0x1d222c : j % 2 ? 0x1b2029 : 0x4b5563);
    add(base.mesh(glow()));
    const top = new Quads(), line = 0x8f98a5, curb = 0x7d8896; for (const s of STREETS) for (const a of AVES) for (const e of [-1, 1]) { for (let k = -3; k < 4; k++) { top.floor(s.x + e * ST.lane - 1.1, s.x + e * ST.lane + 1.1, a.z + k * 1.5 - 0.4, a.z + k * 1.5 + 0.4, 0.02, line); if (Math.abs(k) < 3) top.floor(s.x + k * 1.5 - 0.4, s.x + k * 1.5 + 0.4, a.z + e * AVE.lane - 1.1, a.z + e * AVE.lane + 1.1, 0.02, line); } }
    for (const a of AVES) for (let i = 0; i + 1 < STREETS.length; i++) { const x0 = STREETS[i].x + ST.road, x1 = STREETS[i + 1].x - ST.road; for (let x = x0 + 6; x < x1 - 6; x += 6) top.floor(x, x + 3, a.z - 0.09, a.z + 0.09, 0.02, 0xb58f3a); for (const s of [-1, 1]) top.floor(x0, x1, a.z + s * AVE.road - 0.12, a.z + s * AVE.road + 0.12, 0.02, curb); }
    for (const s of STREETS) for (let j = 0; j + 1 < AVES.length; j++) for (const e of [-1, 1]) top.floor(s.x + e * ST.road - 0.12, s.x + e * ST.road + 0.12, AVES[j].z + AVE.road, AVES[j + 1].z - AVE.road, 0.02, curb);
    for (const p of this.city.parks) { top.floor(p.x0 + 1, p.x1 - 1, p.z0 + 1, p.z1 - 1, 0.015, 0x24402f); const cx = (p.x0 + p.x1) / 2, cz = (p.z0 + p.z1) / 2; top.floor(cx - 2, cx + 2, p.z0, p.z1, 0.022, 0x5d6673); top.floor(p.x0, p.x1, cz - 2, cz + 2, 0.022, 0x5d6673); }
    for (const e of this.city.edges) if (e.lane === 1) { const [p, q] = [this.city.nodes[e.a], this.city.nodes[e.b]]; if (p[1] === q[1]) top.floor(Math.min(p[0], q[0]), Math.max(p[0], q[0]), p[1] - ALLEY, p[1] + ALLEY, 0.012, 0x2a313c); else top.floor(p[0] - ALLEY, p[0] + ALLEY, Math.min(p[1], q[1]), Math.max(p[1], q[1]), 0.012, 0x2a313c); }
    add(top.mesh(glow({ depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })), 1);
    const pools = new Quads(); for (const i of this.city.items) if (i.kind === 'lamp') pools.floor(i.x - 5, i.x + 5, i.z - 5, i.z + 5, 0.03, 0xffb45e); for (const s of this.city.shops) { const x = s.x + s.nx * 1.8, z = s.z + s.nz * 1.8, w = s.nx ? 2.6 : s.w * 0.7, d = s.nx ? s.w * 0.7 : 2.6; pools.floor(x - w, x + w, z - d, z + d, 0.03, 0x8a6a35); }
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const k = cv.getContext('2d')!, gr = k.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.55, 'rgba(255,255,255,.3)'); gr.addColorStop(0.6, 'rgba(255,255,255,.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); k.fillStyle = gr; k.fillRect(0, 0, 64, 64);
    add(pools.mesh(glow({ map: new THREE.CanvasTexture(cv), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6, fog: false })), 2);
  }

  /** doors, shop windows, awnings, and every written word */
  private fronts(add: (m: THREE.Object3D, o?: number) => void) {
    const solid = new Quads(), pane = new Quads(), sign = new Quads(), names = [...AVES.map(a => a.name.toUpperCase()), ...STREETS.map(s => s.name.toUpperCase()), ...SHOPS.map(s => s.toUpperCase())], W = 1024, H = 1536, rows = 24, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d')!; c.fillStyle = '#05070c'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
    names.forEach((n, i) => { const x = (i % 2) * 512, y = Math.floor(i / 2) * 64; c.font = i < AVES.length + STREETS.length ? '600 50px "Barlow Condensed"' : '44px "Limelight"'; c.fillText(n, x + 256, y + 34, 470); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(x + 7, y + 6, 498, 52); });
    const uv = (i: number): [number, number, number, number] => { const x = (i % 2) * 0.5, y = 1 - Math.floor(i / 2) / rows; return [x + 0.004, y - 1 / rows + 0.002, x + 0.496, y - 0.002]; }, st = AVES.length;
    this.city.doors.forEach(d => { const stairs = this.city.roofs.some(r => r.door === d.id); solid.wall(d.x, d.z, d.nx, d.nz, 1.7, 0, 2.75, 0.03, stairs ? 0x2f8f95 : 0x7b6a52); solid.wall(d.x, d.z, d.nx, d.nz, 1.2, 0, 2.4, 0.05, 0x020304); pane.wall(d.x, d.z, d.nx, d.nz, 1.2, 2.45, 2.7, 0.06, stairs ? 0x7ff6ff : 0xffcf7a); });
    this.city.shops.forEach(s => {
      this.paneAt[s.id] = pane.wall(s.x, s.z, s.nx, s.nz, s.w - 0.4, 0.7, 3, 0.05, [0xe9b04b, 0xd99a3a, 0xf0c873, 0xc9d6d8][s.name % 4]); solid.wall(s.x, s.z, s.nx, s.nz, s.w, 0, 0.7, 0.05, 0x39424f); const rx = s.nz, rz = -s.nx; for (let k = 1; k < 4; k++) { const q = -s.w / 2 + 0.2 + ((s.w - 0.4) * k) / 4; solid.wall(s.x + rx * q, s.z + rz * q, s.nx, s.nz, 0.09, 0.7, 3, 0.07, 0x141a24); }
      const n = 6, h = s.w / 2; for (let k = 0; k < n; k++) { const a = -h + (s.w * k) / n, b = a + s.w / n, P = (q: number, off: number, y: number) => [s.x + rx * q + s.nx * off, y, s.z + rz * q + s.nz * off], col = k % 2 ? 0xe4dccb : TINTS[s.tint]; solid.add(P(a, 3.2, 2.62), P(b, 3.2, 2.62), P(b, 0.05, 3.6), P(a, 0.05, 3.6), col); solid.add(P(a, 3.2, 2.28), P(b, 3.2, 2.28), P(b, 3.2, 2.62), P(a, 3.2, 2.62), col); } for (const e of [-h, h]) solid.add([s.x + rx * e + s.nx * 3.2, 2.62, s.z + rz * e + s.nz * 3.2], [s.x + rx * e + s.nx * 0.05, 3.6, s.z + rz * e + s.nz * 0.05], [s.x + rx * e + s.nx * 0.05, 2.9, s.z + rz * e + s.nz * 0.05], [s.x + rx * e + s.nx * 3.2, 2.28, s.z + rz * e + s.nz * 3.2], TINTS[s.tint]);
      sign.wall(s.x, s.z, s.nx, s.nz, Math.min(s.w, 8), 3.85, 3.85 + Math.min(s.w, 8) / 8.2, 0.12, TINTS[s.tint === 'black' ? 'white' : s.tint], uv(st + STREETS.length + s.name)); });
    for (const q of this.city.sheets) if (q.kind === 'tarp') { // canvas across an alley, hanging a little in the middle, in stripes
      const ns = q.x1 - q.x0 < ALLEY * 2 + 0.1 && this.city.edges.some(e => e.lane === 1 && Math.abs(this.city.nodes[e.a][0] - this.city.nodes[e.b][0]) < 0.01 && Math.abs(this.city.nodes[e.a][0] - (q.x0 + q.x1) / 2) < 0.01), n = 5; for (let k = 0; k < n; k++) { const f = k / n, g = (k + 1) / n, c = k % 2 ? 0xcfc6b2 : TINTS[q.tint]; for (const s of [0, 1]) { const y0 = s ? q.y - 0.25 : q.y + 0.2, y1 = s ? q.y + 0.2 : q.y - 0.25; if (ns) { const a = q.z0 + (q.z1 - q.z0) * f, b = q.z0 + (q.z1 - q.z0) * g, m = (q.x0 + q.x1) / 2, x0 = s ? m : q.x0, x1 = s ? q.x1 : m; solid.add([x0, y0, b], [x1, y1, b], [x1, y1, a], [x0, y0, a], c); } else { const a = q.x0 + (q.x1 - q.x0) * f, b = q.x0 + (q.x1 - q.x0) * g, m = (q.z0 + q.z1) / 2, z0 = s ? m : q.z0, z1 = s ? q.z1 : m; solid.add([a, y1, z1], [b, y1, z1], [b, y0, z0], [a, y0, z0], c); } } }
    }
    const plate = (x: number, z: number, nx: number, nz: number, y: number, i: number) => { for (const s of [1, -1]) sign.wall(x, z, nx * s, nz * s, 2.9, y, y + 0.46, 0.11, i < st ? 0xbfe3ff : 0xffe2a0, uv(i)); };
    STREETS.forEach((s, i) => AVES.forEach((a, j) => { for (const e of [-1, 1]) { const x = s.x + e * (ST.road + 0.5), z = a.z + e * (AVE.road + 0.5); plate(x, z, 0, 1, 3.5, j); plate(x, z, 1, 0, 3, st + i); } if (j < 3) { const L = 13, w = 1.75; sign.floor(s.x + 12, s.x + 12 + L, a.z + 2.2, a.z + 2.2 + w, 0.035, 0x9aa4b0, uv(j)); if (j < 2) sign.floor(s.x - 3.6, s.x + 3.6, a.z + 13, a.z + 14.1, 0.035, 0x9aa4b0, uv(st + i)); } }));
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8; add(solid.mesh(glow({ side: THREE.DoubleSide }))); add((this.panes = pane.mesh(glow()))); add(sign.mesh(glow({ map: tex, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })), 2);
    const posts: THREE.BufferGeometry[] = []; for (const s of STREETS) for (const a of AVES) for (const e of [-1, 1]) posts.push(part(cyl(0.06, 0.08, 4, 6), 0x161c26, s.x + e * (ST.road + 0.5), 2, a.z + e * (AVE.road + 0.5))); add(new THREE.Mesh(merge(...posts), toon()));
  }
  private roofs(add: (m: THREE.Object3D, o?: number) => void) {
    const g: THREE.BufferGeometry[] = [], c = this.city; for (const r of c.roofs) { const s = r.solids[0], x = (s.x0 + s.x1) / 2; g.push(part(box(1.1, 2.2, 0.1), 0x2f8f95, x, r.y + 1.1, s.z1 + 0.05), part(box(1.2, 0.18, 0.12), 0x9ffaff, x, r.y + 2.4, s.z1 + 0.06)); const t = r.solids[1]; if (t) { const a = (t.x0 + t.x1) / 2, b = (t.z0 + t.z1) / 2; g.push(part(cyl(1.7, 1.7, 3, 12), 0x3d2a24, a, r.y + 3.6, b), part(cone(1.9, 1.3, 12), 0x241a1a, a, r.y + 5.7, b)); for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g.push(part(box(0.16, 2.2, 0.16), 0x141a24, a + i, r.y + 1.1, b + j)); } }
    add(new THREE.Mesh(merge(...g), toon()));
  }

  private hang(i: number) { const d = this.city.doors[i], o = this.o, rx = d.nz, rz = -d.nx, yaw = Math.atan2(d.nx, d.nz); o.position.set(d.x - rx * 0.6 + d.nx * 0.09, 0, d.z - rz * 0.6 + d.nz * 0.09); o.rotation.set(0, yaw - this.open[i] * 1.75, 0); o.updateMatrix(); this.leaf.setMatrixAt(i, o.matrix); }
  /** doors open for whoever is on their way through */
  update(t: number, dt: number, people: Iterable<{ x: number; z: number; y: number }>) {
    this.sky.uniforms.uT.value = t; this.beams.forEach((b, i) => b.rotation.set(Math.sin(t * 0.11 + i * 2) * 0.5, 0, Math.cos(t * 0.09 + i * 1.7) * 0.55)); const a = t * 0.012; this.blimp.position.set(Math.cos(a) * 260, 150, Math.sin(a) * 150 - 30); this.blimp.rotation.y = -a - Math.PI / 2;
    const want = new Set<number>(); for (const p of people) { if (p.y > 1) continue; for (const i of this.near.get(Math.floor(p.x / 4) * 1000 + Math.floor(p.z / 4)) ?? []) { const d = this.city.doors[i], dx = p.x - d.x, dz = p.z - d.z; if (Math.abs(dx * d.nx + dz * d.nz) < 1.15 && Math.abs(dx * d.nz + dz * d.nx) < 0.55) want.add(i); } }
    let moved = false; for (let i = 0; i < this.open.length; i++) { const w = want.has(i) ? 1 : 0; if (this.open[i] === w) continue; this.open[i] = w ? Math.min(1, this.open[i] + dt * 5) : Math.max(0, this.open[i] - dt * 2.2); this.hang(i); moved = true; } if (moved) this.leaf.instanceMatrix.needsUpdate = true;
  }
  /** smashed shop windows go dark */
  looted(ids: number[]) { let any = false; const c = this.panes.geometry.getAttribute('color') as THREE.BufferAttribute; for (const i of ids) if (!this.dark.has(i)) { this.dark.add(i); any = true; for (let k = 0; k < 6; k++) c.setXYZ(this.paneAt[i] + k, k === 2 ? 0.08 : 0.005, 0.008, 0.014); } if (any) c.needsUpdate = true; }
}
