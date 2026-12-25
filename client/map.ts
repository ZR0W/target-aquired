// The city map: streets, districts and how bad things are there. The only pin on it is your own.
import { AVE, AVES, DISTRICTS, HALF_X, HALF_Z, ST, STREETS, type City } from '../shared/city.ts';
import { crimeWord } from '../shared/defs.ts';
const FONT = '"Barlow Condensed", sans-serif', heat = (c: number) => `rgba(${Math.round(120 + c * 1.2)}, 25, 20, ${0.08 + (c / 100) * 0.55})`;
export class CityMap {
  private city: City; private paper: HTMLCanvasElement; private k = 3; constructor(city: City) { this.city = city; this.paper = this.draw(); }
  private draw() {
    const k = this.k, cv = document.createElement('canvas'); cv.width = HALF_X * 2 * k; cv.height = HALF_Z * 2 * k; const c = cv.getContext('2d')!, X = (x: number) => (x + HALF_X) * k, Z = (z: number) => (z + HALF_Z) * k; c.fillStyle = '#5b6675'; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = '#2b323d'; for (const a of AVES) c.fillRect(0, Z(a.z - AVE.road), cv.width, AVE.road * 2 * k); for (const s of STREETS) c.fillRect(X(s.x - ST.road), 0, ST.road * 2 * k, cv.height);
    for (const b of this.city.buildings) { c.fillStyle = '#131924'; c.fillRect(X(b.x0), Z(b.z0), (b.x1 - b.x0) * k, (b.z1 - b.z0) * k); } c.fillStyle = '#24402f'; for (const p of this.city.parks) c.fillRect(X(p.x0), Z(p.z0), (p.x1 - p.x0) * k, (p.z1 - p.z0) * k);
    c.fillStyle = '#f0dfb4'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `600 ${10.5 * k}px ${FONT}`; for (const a of AVES) for (let i = 1; i < STREETS.length; i += 3) c.fillText(a.name, X((STREETS[i].x + STREETS[i - 1].x) / 2), Z(a.z)); c.font = `600 ${8 * k}px ${FONT}`; for (const s of STREETS) for (const z of [-33, 33, -88]) { c.save(); c.translate(X(s.x), Z(z)); c.rotate(-Math.PI / 2); c.fillText(s.name, 0, 0); c.restore(); } return cv;
  }
  /** a window on the map, `span` meters wide, around a place; or all of it */
  show(cv: HTMLCanvasElement, me: { x: number; z: number; yaw: number }, span: number, crime: number[], roofs: boolean) {
    const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio), w = Math.round(r.width * d), h = Math.round(r.height * d); if (!w || !h) return; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } const c = cv.getContext('2d')!, k = w / span, cx = span >= HALF_X * 2 ? 0 : me.x, cz = span >= HALF_X * 2 ? 0 : Math.max(-HALF_Z + h / k / 2, Math.min(HALF_Z - h / k / 2, me.z)), X = (x: number) => (x - cx) * k + w / 2, Z = (z: number) => (z - cz) * k + h / 2;
    c.fillStyle = '#0a0d13'; c.fillRect(0, 0, w, h); c.drawImage(this.paper, X(-HALF_X), Z(-HALF_Z), HALF_X * 2 * k, HALF_Z * 2 * k); let x0 = -HALF_X; DISTRICTS.forEach((q, i) => { const x1 = Math.min(HALF_X, q.x); c.fillStyle = heat(crime[i] ?? 0); c.fillRect(X(x0), Z(-HALF_Z), (x1 - x0) * k, HALF_Z * 2 * k); if (span >= HALF_X * 2) { c.fillStyle = '#ffd98a'; c.font = `${20 * d}px Limelight`; c.textAlign = 'center'; c.fillText(q.name, X((x0 + x1) / 2), Z(-HALF_Z) - 26 * d); c.font = `600 ${14 * d}px ${FONT}`; c.fillStyle = '#e8e4d8'; c.fillText(crimeWord(crime[i] ?? 0), X((x0 + x1) / 2), Z(-HALF_Z) - 9 * d); } x0 = x1; });
    if (roofs) { c.strokeStyle = '#4fd8dd'; c.lineWidth = 1.5 * d; for (const q of this.city.roofs) c.strokeRect(X(q.x0), Z(q.z0), (q.x1 - q.x0) * k, (q.z1 - q.z0) * k); c.strokeStyle = '#f0b429'; c.beginPath(); for (const z of this.city.zips) { c.moveTo(X(z.ax), Z(z.az)); c.lineTo(X(z.bx), Z(z.bz)); } c.stroke(); }
    c.save(); c.translate(X(me.x), Z(me.z)); c.rotate(-me.yaw); c.beginPath(); const s = 8 * d; c.moveTo(0, -s); c.lineTo(s * 0.65, s * 0.7); c.lineTo(0, s * 0.35); c.lineTo(-s * 0.65, s * 0.7); c.closePath(); c.fillStyle = '#ffe07a'; c.strokeStyle = '#000'; c.lineWidth = 2 * d; c.stroke(); c.fill(); c.restore();
  }
}
