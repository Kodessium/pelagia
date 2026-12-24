// Local tangent frame: x east, y up, z south (metres), anchored at a latitude/longitude.
export const R = 6371000, D2R = Math.PI / 180;
export class Frame {
  constructor(lat, lon) { this.lat = lat; this.lon = lon; this.cos = Math.max(.02, Math.cos(lat * D2R)); }
  toLL(x, z) { let lon = this.lon + x / (R * this.cos) / D2R; lon = ((lon + 540) % 360) - 180; return [Math.max(-89.9, Math.min(89.9, this.lat - z / R / D2R)), lon]; }
  toXZ(lat, lon) { let d = ((lon - this.lon + 540) % 360) - 180; return [d * D2R * R * this.cos, -(lat - this.lat) * D2R * R]; }
}
export function llToVec(lat, lon, r = 1) { const a = lat * D2R, o = lon * D2R, c = Math.cos(a); return [r * c * Math.cos(o), r * Math.sin(a), -r * c * Math.sin(o)]; }
export function vecToLL(x, y, z) { const r = Math.hypot(x, y, z); return [Math.asin(y / r) / D2R, Math.atan2(-z, x) / D2R]; }
export function gcKm(a, b, c, d) { const p = llToVec(a, b), q = llToVec(c, d); return Math.acos(Math.max(-1, Math.min(1, p[0] * q[0] + p[1] * q[1] + p[2] * q[2]))) * R / 1000; }
export const fmtLL = (la, lo) => { const f = (v, p, n) => { const a = Math.abs(v), d = Math.floor(a); return `${d}°${String(Math.floor((a - d) * 60)).padStart(2, '0')}′${v >= 0 ? p : n}`; }; return f(la, 'N', 'S') + ' ' + f(lo, 'E', 'W'); };
