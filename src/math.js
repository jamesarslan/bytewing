export const { sin, cos, abs, sqrt, hypot, min, max, atan2, PI, floor } = Math
export const tau = PI * 2
export const clamp = (n, lo = 0, hi = 1) => max(lo, min(hi, n))
export const mix = (a, b, t) => a + (b - a) * t
export const wrap = (a) => atan2(sin(a), cos(a))
export const rng = (seed) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const colors = new Map()
export function rgb(c) {
  if (typeof c !== 'string') return c
  if (!colors.has(c)) {
    let h = c.replace('#', '')
    if (h.length === 3) h = h.replace(/./g, '$&$&')
    let b = parseInt(h, 16)
    colors.set(c, [(b >> 16) / 255, ((b >> 8) & 255) / 255, (b & 255) / 255])
  }
  return colors.get(c)
}
export const tint = (c, k) => rgb(c).map((n) => n * k)
export const blend = (a, b, t) => rgb(a).map((v, i) => mix(v, rgb(b)[i], t))
export function basis(yaw, pitch, bank) {
  const s = sin(yaw),
    c = cos(yaw),
    u = sin(pitch),
    v = cos(pitch),
    a = sin(bank),
    b = cos(bank)
  return [
    [b * c + s * u * a, -v * a, -b * s + c * u * a],
    [a * c - s * u * b, v * b, -a * s - c * u * b],
    [s * v, u, c * v],
  ]
}
export function local(origin, [r, u, f]) {
  return ([x, y, z]) => [
    origin[0] + x * r[0] + y * u[0] + z * f[0],
    origin[1] + x * r[1] + y * u[1] + z * f[1],
    origin[2] + x * r[2] + y * u[2] + z * f[2],
  ]
}
export function project(frame, p) {
  const { r, u, d, pos, f, cy, cx } = frame
  const x = p[0] - pos[0],
    y = p[1] - pos[1],
    z = p[2] - pos[2]
  const depth = x * d[0] + y * d[1] + z * d[2]
  return [
    cx + (f * (x * r[0] + y * r[1] + z * r[2])) / depth,
    cy - (f * (x * u[0] + y * u[1] + z * u[2])) / depth,
    depth,
  ]
}
