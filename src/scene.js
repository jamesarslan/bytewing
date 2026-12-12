import { basis, local, clamp, sin, cos, tau, max, min, abs, atan2, rgb, tint } from './math.js'
import { mesh, renderer } from './render.js'
import { landscape, floorAt, fans, buoys, tools, stars } from './world.js'
import { plane } from './plane.js'
import { sky, haze } from './sky.js'

const tones = [
  [1, 1, 1],
  [1, 0.71, 0.64],
  [0.38, 0.49, 0.79],
]
function frameFor(s, w, h, t) {
  const { x, y, z, bank, yaw, pitch } = s.fly
  const intro = s.phase === 'ready'
  const camera = s.view
  const aspect = w / h
  const f = min(w * 1.03, h * 1.04)
  const dist =
    camera === 1
      ? 0
      : camera === 2
        ? max(36, (f * 42) / w)
        : clamp((f * 12) / (w * (aspect < 0.9 ? 0.66 : 0.412)), 18, 31)
  const roll = camera === 1 ? bank : bank * 0.16
  const look = camera === 1 ? pitch : pitch * 0.84
  let az =
    yaw + (intro && camera !== 1 ? (aspect < 0.9 ? -0.024 : 0.092) + 0.017 * sin(t * 0.4) : 0) + s.orbit
  const [r, u, d] = basis(az, look, roll)
  const cy = h * (camera === 1 ? 0.49 : s.ground ? 0.435 : 0.346)
  const rise = dist * ((h * (s.ground ? 0.159 : 0.264)) / f)
  const eye = [x, y + (camera === 1 ? 1.32 : 0), z]
  const pos = local(eye, [r, u, d])([0, rise, -dist])
  if (camera !== 1) pos[1] = max(floorAt(pos[0], pos[2]) + 1.7, pos[1])
  return {
    pos,
    r,
    u,
    d,
    time: t,
    yaw: az,
    pitch: look,
    bank: roll,
    f,
    cx: w / 2,
    cy,
    h,
    fog: rgb(haze[s.light]),
    tone: tones[s.light],
  }
}

function hoop(tri, mid, angle, r, active, t) {
  const c = cos(angle),
    s = sin(angle)
  const vertex = (a, radius, depth) => {
    const v = sin(a) * radius
    return [mid[0] + c * v + s * depth, mid[1] + cos(a) * radius, mid[2] + c * depth - s * v]
  }
  const { quad } = tools(tri)
  const width = active ? 4.5 : 3.3
  for (let j = 0; j < 48; j++) {
    const a = (tau * j) / 48,
      b = (tau * (j + 1)) / 48
    const p = vertex(a, r, -1.7),
      q = vertex(b, r, -1.7),
      P = vertex(a, r + width, -1.7),
      Q = vertex(b, r + width, -1.7)
    const color = active ? ((j + 1) % 6 < 2 ? 'fffde7' : 'ffad17') : 'ffe9be'
    quad(color, p, q, Q, P)
    quad(active ? 'fffac3' : 'fffbe9', p, q, vertex(b, r, 1.7), vertex(a, r, 1.7))
    quad(active ? 'ff6017' : 'f99734', P, Q, vertex(b, r + width, 1.7), vertex(a, r + width, 1.7))
    quad(
      color,
      vertex(a, r, 1.7),
      vertex(b, r, 1.7),
      vertex(b, r + width, 1.7),
      vertex(a, r + width, 1.7),
    )
    if (active) {
      quad('e96818', P, Q, vertex(b, r + width + 1, -1.7), vertex(a, r + width + 1, -1.7))
      if (j % 12 === 0) {
        const o = r + 10 + 2 * sin(t * 3)
        tri('ffdc2f', vertex(a - 0.085, o + 6, 0), vertex(a + 0.085, o + 6, 0), vertex(a, o - 3, 0))
      }
    }
  }
}

function balloon(tri, x, y, z, size, color, t) {
  const { tube, box } = tools(tri)
  y += sin(t * 0.72 + x) * 4
  const rings = [
    [0, 0.24],
    [0.24, 0.4],
    [0.88, 0.89],
    [1.35, 1],
    [1.83, 0.87],
    [2.13, 0.53],
    [2.23, 0.12],
  ]
  for (let j = 0; j < 16; j++) {
    for (let i = 1; i < rings.length; i++) {
      const corner = (l, k) => {
        const [h, r] = rings[l],
          a = (k * tau) / 16
        return [x + r * size * sin(a), y + h * size, z + r * size * cos(a)]
      }
      const col = tint(
        j % 2 ? (i === 4 ? 'ffbb32' : 'fff6d9') : color,
        0.74 - 0.23 * sin((j * tau) / 16) + i * 0.038,
      )
      const a = corner(i - 1, j),
        b = corner(i, j),
        c = corner(i, j + 1),
        d = corner(i - 1, j + 1)
      tri(col, a, b, c)
      tri(col, c, d, a)
    }
  }
  tube('462d3a', x, y - 0.35 * size, z, size * 0.11, 0.43 * size, 0.13 * size)
  box('96503a', x, y - 0.52 * size, z, size * 0.16, size * 0.22, size * 0.16)
}
function motion(s, t, tri) {
  const { box, quad } = tools(tri)
  // Constant world positions prevent the background from swimming in a turn.
  for (const [x, y, z] of fans) {
    for (let j = 0; j < 3; j++) {
      const a = t * 0.9 + (j * tau) / 3 + x
      const pt = (u, v) => [x + u * cos(a) + v * sin(a), y + v * cos(a) - u * sin(a), z]
      quad('fffade', pt(-2, 0), pt(2, 0), pt(1, 38), pt(-4, 16))
      tri('fa6931', pt(1, 38), pt(0, 44), pt(-0.5, 35))
    }
  }
  for (const [x, z, r] of buoys) {
    if (abs(s.fly.x - x) + abs(s.fly.z - z) > 3450) continue
    const y = 1.5 + sin(t * 1.9 + r) * 0.5
    box('fcf5e2', x, 0, z, 2.4, y + 1, r * 0.48)
    tri(
      'fffde1',
      [x, y + 1, z - r * 0.44],
      [x + 5, y + 3, z + r * 0.28],
      [x, y + r * 1.32, z + r * 0.18],
    )
    tri('f47039', [x - 4, y + 2, z - r * 0.57], [x, y + 2, z], [x, y + r, z])
    tri('a4e6d6', [x, 0.32, z], [x - 3, 0.32, z - r], [x + 2, 0.32, z - r * 2])
  }
  balloon(tri, 336, 222, 736, 32, 'e9402e', t)
  balloon(tri, 548, 289, 1120, 23, 'ff9832', t)
  balloon(tri, -980, 250, 1955, 34, '108998', t)
  balloon(tri, 1280, 206, 2930, 28, 'ef4d33', t)
  // Glint strips follow the sun, with a tighter reflection near the horizon.
  const { x, y, z } = s.fly
  for (let j = 0; j < 215; j++) {
    let l = 110 + j * 5.36,
      X = x - l * 0.4 + sin(25.28 * j) * l * 0.145,
      Z = z + l
    if (floorAt(X, Z) > 0) continue
    let w = 2 + l * 0.012 * (1 + sin(t * 2.9 + j * 19))
    tri(
      s.light === 2 ? '789ec9' : j % 5 === 0 ? 'ffffeb' : 'ffe897',
      [X - w, 0.36, Z],
      [X, 0.36, Z + 2],
      [X + w, 0.36, Z],
    )
  }
  for (let j = 0; j < 9; j++) {
    const v = t * 0.11 + j * 0.048
    const bx = -85 + sin(v) * 125,
      by = 117 + (j % 3) * 3 + 12 * cos(v),
      bz = 546 + cos(v) * 105
    const v1 = sin(t * 3.4 + j)
    for (let p of [-1, 1]) tri('faf5da', [bx, by, bz - 1], [bx, by, bz + 1], [bx + 3 * p, by + v1, bz])
  }
  if (s.index === 3)
    for (let i = 0; i < stars.length; i++) {
      if (s.stars & (1 << i)) continue
      const [a, b, c] = stars[i],
        spin = t * 1.35 + i
      const corner = (j) => {
        const angle = (j * tau) / 10,
          r = j % 2 ? 13 : 29
        return [
          a + r * sin(angle) * cos(spin),
          b + r * cos(angle) + 2 * sin(t * 2),
          c + r * sin(angle) * sin(spin),
        ]
      }
      for (let j = 0; j < 10; j++)
        for (const d of [-1, 1]) {
          tri(j % 2 ? (d < 0 ? 'ffaf0d' : 'ffdf37') : 'fff185', corner(j), corner(j + 1), [
            a - d * 12 * sin(spin),
            b,
            c + d * 12 * cos(spin),
          ])
        }
    }
  const points = s.route.points
  for (let i = s.gate; i < min(s.gate + 2, points.length); i++) {
    const p = points[i],
      a = points[i - 1],
      b = points[i + 1] || p
    hoop(tri, p, atan2(b[0] - a[0], b[2] - a[2]), s.route.radius, i === s.gate, t)
  }
  if (y - floorAt(x, z) < 105) {
    // Compact contact shadow for approach and touchdown.
    const sh = (u, v) => [u, floorAt(u, v) + 0.45, v]
    const l = local([x, 0, z], basis(s.fly.yaw, 0, 0))
    const a = (u, v) => {
      const [m, , n] = l([u, 0, v])
      return sh(m, n)
    }
    quad('32445a', a(-6, 0.9), a(6, 0.9), a(5, -0.4), a(-5, -0.4))
    quad('32445a', a(-0.8, 3), a(0.8, 3), a(0.4, -4), a(-0.4, -4))
  }
  for (const p of s.burst) {
    let [px, py, pz] = p,
      scale = min(0.9, p[6] * 2.4)
    tri(p[7], [px - scale, py, pz], [px, py + scale, pz + 0.32], [px + scale, py - scale, pz - 0.7])
  }
}

export function scene(back, canvas) {
  const env = mesh(),
    dynamic = mesh(),
    craft = mesh()
  landscape(env.tri)
  const render = renderer(canvas, env.data())
  const backdrop = back.getContext('2d', { alpha: false })
  function draw(s, t, w, h) {
    const frame = frameFor(s, w, h, t)
    backdrop.setTransform(back.width / w, 0, 0, back.height / h, 0, 0)
    sky(backdrop, w, h, frame, t, s.light)
    dynamic.reset()
    craft.reset()
    motion(s, t, dynamic.tri)
    if (s.view !== 1) {
      const { x, y, z, bank, pitch, yaw } = s.fly
      const intro = s.phase === 'ready' && !s.ground
      const p = local(
        [x, y + (intro ? 0.12 * sin(t * 1.6) : 0), z],
        basis(yaw, pitch, bank + (intro ? -0.14 + 0.026 * sin(t) : 0)),
      )
      plane(
        (color, a, b, c) => craft.tri(color, p(a), p(b), p(c)),
        t,
        s.right,
        s.up,
        s.throttle,
        s.paint,
      )
    }
    render.draw(frame, dynamic.data(), craft.data())
    return frame
  }
  return { draw, webgl: render.webgl }
}
