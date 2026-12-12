import {
  sin,
  cos,
  hypot,
  max,
  min,
  abs,
  sqrt,
  tau,
  mix,
  clamp,
  tint,
  blend,
  floor,
  rng,
} from './math.js'

// Distances are in metres. All waypoints and thresholds are part of the same island chain.
export const strips = [
  [0, -760, 18],
  [1050, 2000, 26],
  [-1790, 1080, 110],
]
// Optional landmarks to find in free flight. Each star sits above a clear approach.
export const stars = [
  [0, 155, 550, 'Sunbreak Bay'],
  [0, 100, 1390, 'High Bridge'],
  [1050, 94, 2000, 'East Field'],
  [2170, 330, 1890, 'Beacon Point'],
  [-1790, 185, 1080, 'West Field'],
  [-1200, 211, 617, 'Wind Ridge'],
]
export const allStars = (1 << stars.length) - 1
export const routes = [
  {
    name: 'Sunbreak Bay',
    radius: 48,
    level: 'Easy',
    points: [
      [0, 155, 0],
      [0, 163, 398],
      [-30, 158, 695],
      [-36, 170, 1070],
      [34, 164, 1430],
      [159, 154, 1760],
      [360, 147, 2040],
      [630, 154, 2240],
      [940, 162, 2360],
      [1300, 174, 2450],
      [1670, 168, 2500],
      [2040, 153, 2490],
      [2380, 140, 2420],
    ],
  },
  {
    name: 'Needle Pass',
    radius: 48,
    level: 'Sport',
    points: [
      [0, 155, 0],
      [0, 163, 398],
      [-92, 175, 710],
      [-311, 235, 1050],
      [-543, 286, 1320],
      [-814, 312, 1580],
      [-1100, 300, 1690],
      [-1390, 253, 1610],
      [-1640, 202, 1375],
      [-1790, 194, 1050],
      [-1760, 214, 674],
      [-1560, 216, 382],
      [-1234, 197, 173],
      [-905, 198, 20],
      [-550, 180, -175],
      [-186, 145, -318],
    ],
  },
  {
    name: 'Harbor Sprint',
    radius: 36,
    level: 'Expert',
    points: [
      [0, 155, 0],
      [0, 163, 398],
      [54, 144, 663],
      [220, 162, 946],
      [478, 136, 1100],
      [730, 114, 1230],
      [944, 107, 1490],
      [1050, 101, 1760],
      [1050, 94, 2110],
      [1070, 141, 2450],
      [1270, 174, 2690],
      [1600, 157, 2730],
      [1870, 126, 2590],
      [1970, 103, 2300],
      [1840, 110, 2020],
      [1510, 122, 1840],
      [1170, 135, 1740],
      [850, 160, 1520],
      [555, 183, 1200],
      [252, 187, 852],
      [0, 155, 550],
    ],
  },
  { name: 'Free flight', level: 'Explore', points: [[0, 155, 0]] },
  { name: 'North Field', level: 'Take off & land', points: [[0, 19.55, -1030]] },
  { name: 'Final approach', level: 'Landing practice', points: [[0, 79, -1940]] },
]
const step = 48,
  n = 242,
  mid = n / 2,
  sz = n + 1
const data = new Float32Array(sz * sz)
const rock = [
  [-780, 980, 375, 430, 700],
  [-1260, 2080, 620, 630, 620],
  [-2310, 1610, 510, 760, 800],
  [-2060, -230, 380, 550, 750],
  [-790, -250, 130, 570, 410],
  [0, -800, 110, 400, 630],
  [750, 640, 205, 600, 390],
  [1420, 1420, 311, 510, 570],
  [2430, 1090, 585, 900, 520],
  [890, 1920, 137, 580, 630],
  [1570, -1110, 345, 760, 880],
  [-30, 3510, 450, 735, 570],
  [-940, 3960, 778, 500, 630],
  [960, 4080, 620, 680, 820],
  [2880, 3940, 535, 810, 890],
  [3240, -920, 410, 460, 1000],
  [-3270, 3500, 605, 870, 760],
  [-3150, -2160, 480, 1040, 910],
  [-600, -2310, 390, 540, 470],
  [860, -2850, 530, 700, 460],
  [2870, -2540, 540, 720, 630],
  [110, 2200, 95, 215, 230],
  [-600, 260, 134, 490, 320],
  [2110, 480, 100, 180, 360],
  [-295, 380, 54, 170, 170],
  [442, 332, 96, 226, 194],
  [2130, 1800, 145, 220, 340],
]
function sample(x, z) {
  let a = -76
  for (const [px, pz, h, w, d] of rock) {
    const u = (x - px) / w,
      v = (z - pz) / d
    a += h * Math.exp(-u * u - v * v)
  }
  a -= 88 * Math.exp(-((x / 260) ** 2) - ((z - 390) / 410) ** 2)
  if (a > 305) a += (a - 305) * 0.82
  const detail =
    sin(x * 0.004 + z * 0.007) * 0.62 +
    cos(z * 0.012 - x * 0.008) +
    sin(x * 0.019 + z * 0.017) * 0.52 +
    cos(x * 0.042 - z * 0.014) * 0.39 +
    sin(z * 0.045 + x * 0.049) * 0.13
  a += detail * (17 + max(a, 0) * 0.2)
  // Cut the valleys before sampling the mesh so slopes, collision and the map agree.
  for (const route of routes)
    for (let i = 1; i < route.points.length; i++) {
      const [u, h, v] = route.points[i],
        p = route.points[i - 1]
      if (abs(u - x) > 840 || abs(v - z) > 840) continue
      const dx = p[0] - u,
        dz = p[2] - v,
        k = clamp(((x - u) * dx + (z - v) * dz) / (dx * dx + dz * dz))
      const d = hypot(x - u - dx * k, z - v - dz * k)
      a = min(a, mix(h, p[1], k) - route.radius - 32 + max(0, d - 115) * 0.58)
    }
  for (const [u, v, h] of strips) {
    const d = max(abs(x - u) - 88, abs(z - v) - 384)
    a = mix(h, a, clamp(d / 115))
  }
  return a
}
for (let j = 0; j <= n; j++)
  for (let i = 0; i <= n; i++) data[j * sz + i] = sample((i - mid) * step, (j - mid) * step + 900)
export function elevation(x, z) {
  const u = x / step + mid,
    v = (z - 900) / step + mid,
    i = floor(u),
    j = floor(v)
  if (i < 0 || j < 0 || i >= n || j >= n) return -100
  const a = u - i,
    b = v - j,
    o = j * sz + i
  return a + b <= 1
    ? data[o] * (1 - a - b) + data[o + 1] * a + data[o + sz] * b
    : data[o + sz + 1] * (a + b - 1) + data[o + 1] * (1 - b) + data[o + sz] * (1 - a)
}
export const floorAt = (x, z) => max(0, elevation(x, z))
export function runway(x, z) {
  return strips.find(([u, v]) => abs(u - x) <= 29 && abs(v - z) <= 329)
}
export const fans = [],
  buoys = [],
  obstacles = []
export function collision(x, y, z) {
  for (const [cx, cz, r, h] of obstacles) if (y < h && abs(cx - x) < r && abs(cz - z) < r) return true
  return false
}

export function tools(tri) {
  function quad(c, a, b, d, e) {
    tri(c, a, b, d)
    tri(c, a, d, e)
  }
  function box(c, x, y, z, w, h, d) {
    const a = [x - w, y, z - d],
      b = [x + w, y, z - d],
      e = [x + w, y, z + d],
      g = [x - w, y, z + d]
    const A = [x - w, y + h, z - d],
      B = [x + w, y + h, z - d],
      E = [x + w, y + h, z + d],
      G = [x - w, y + h, z + d]
    quad(tint(c, 0.87), a, b, B, A)
    quad(tint(c, 0.94), g, a, A, G)
    quad(tint(c, 0.74), b, e, E, B)
    quad(tint(c, 0.8), e, g, G, E)
    quad(c, A, B, E, G)
  }
  function tube(c, x, y, z, r, h, s, k = 10) {
    let a = [x, y, z + r],
      b = [x, y + h, z + s]
    for (let i = 1; i <= k; i++) {
      const u = sin((tau * i) / k),
        v = cos((tau * i) / k),
        A = [x + u * r, y, z + v * r],
        B = [x + u * s, y + h, z + v * s]
      const shade = tint(c, 0.84 - 0.18 * u + 0.026 * v)
      if (s) quad(shade, a, b, B, A)
      else tri(shade, a, b, A)
      if (i > 1 && s) tri(c, b, B, [x, y + h, z])
      a = A
      b = B
    }
  }
  return { box, tube, quad }
}
export function landscape(tri) {
  const rand = rng(7319)
  const { box, quad, tube } = tools(tri)
  const surface = (a, b, c) => {
    if (min(a[1], b[1], c[1]) < 0) {
      water(a, b, c)
      surf(a, b, c)
    }
    if (max(a[1], b[1], c[1]) <= 0) return
    let h = (a[1] + b[1] + c[1]) / 3
    const ux = b[0] - a[0],
      uz = b[2] - a[2],
      vx = c[0] - a[0],
      vz = c[2] - a[2]
    const dx = ((b[1] - a[1]) * vz - (c[1] - a[1]) * uz) / (ux * vz - uz * vx)
    const dz = ((c[1] - a[1]) * ux - (b[1] - a[1]) * vx) / (ux * vz - uz * vx)
    const slope = hypot(dx, dz)
    const light = clamp((0.9 + dx * 0.5 - dz * 0.28) / sqrt(1 + dx * dx + dz * dz), 0.12, 1)
    const noise = rand()
    let col =
      h > 376 + noise * 60 + slope * 16
        ? blend('86a5c5', 'fffaf1', light)
        : slope > 0.65 + noise * 0.34 || h > 355 + noise * 120
          ? blend('345270', 'c5b495', light)
          : h < 9 + noise * 4
            ? blend('b89679', 'ffe4a5', light)
            : blend('1a635b', h > 170 ? '67a259' : h > 62 ? '87b958' : 'add361', light)
    col = tint(col, 0.928 + noise * 0.106)
    tri(col, a, b, c)
  }
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      let x = (i - mid) * step,
        z = (j - mid) * step + 900,
        o = j * sz + i
      const a = [x, data[o], z],
        b = [x + step, data[o + 1], z],
        c = [x, data[o + sz], z + step],
        d = [x + step, data[o + sz + 1], z + step]
      surface(a, b, c)
      surface(d, c, b)
    }
  // Only draw the water over submerged triangles. Small tiles also work with the software depth sort.
  function water(a, b, c) {
    if (min(a[1], b[1], c[1]) >= 0) return
    const p = (v) => [v[0], 0, v[2]]
    const deep = (v) => max(0, -v[1])
    tri([-1, deep(a), 0], p(a), p(b), p(c), [-1, deep(b), 0], [-1, deep(c), 0])
  }

  // Slivers of white surf where the triangles cross the tide line.
  function surf(a, b, c) {
    if (a[1] < 0 === b[1] < 0 && a[1] < 0 === c[1] < 0) return
    const knots = []
    for (const [v, w] of [
      [a, b],
      [b, c],
      [c, a],
    ])
      if (v[1] < 0 !== w[1] < 0) {
        const k = -v[1] / (w[1] - v[1])
        knots.push([mix(v[0], w[0], k), 0.36, mix(v[2], w[2], k)])
      }
    const [p, q] = knots,
      dx = q[0] - p[0],
      dz = q[2] - p[2],
      m = (2 + rand() * 5) / max(1, hypot(dx, dz))
    tri('c0f8e6', p, q, [p[0] + dx * 0.5 + dz * m, 0.35, p[2] + dz * 0.5 - dx * m])
    tri('aff5e4', p, q, [p[0] + dx * 0.5 - dz * m, 0.35, p[2] + dz * 0.5 + dx * m])
  }

  for (let i = 0; i < 11000; i++) {
    let x = rand() * 7800 - 3900,
      z = rand() * 7500 - 3000,
      h = elevation(x, z)
    if (h < 0) {
      if (h < -8)
        tri(
          rand() > 0.74 ? '6acabf' : '388fab',
          [x, 0.16, z],
          [x + 5 + rand() * 36, 0.16, z],
          [x + 9, 0.16, z + rand() * 4],
        )
      continue
    }
    if (h < 14 || h > 335 || strips.some(([a, b]) => abs(x - a) < 75 && abs(z - b) < 380)) continue
    const size = 8 + rand() * 22
    if (abs(elevation(x + 8, z) - h) > 6) continue
    // Two overlapping triangles form the chunky low-detail spruce sprites.
    const w = 0.27 * size,
      c = rand() > 0.33 ? '19635a' : '277c59',
      tip = [x, h + size, z]
    tri(c, [x - w, h - 1, z], [x + w, h - 1, z], tip)
    tri(tint(c, 0.77), [x, h - 1, z - w], [x, h - 1, z + w], tip)
    if (abs(x) < 2500 && z > -1500 && z < 3000) {
      for (let q = 0; q < 4; q++) {
        const t = (q * tau) / 4
        tri(
          tint(c, q === 2 ? 1.38 : 0.76 + q * 0.14),
          [x + w * cos(t), h + 0.22 * size, z + w * sin(t)],
          [x - w * sin(t), h + 0.22 * size, z + w * cos(t)],
          tip,
        )
      }
    }
  }
  function flat(c, x, y, z, w, d) {
    quad(c, [x - w, y, z - d], [x + w, y, z - d], [x + w, y, z + d], [x - w, y, z + d])
  }
  for (const [x, z, y] of strips) {
    flat('536272', x, y + 0.1, z, 30, 330)
    for (let j = -15; j <= 15; j++) flat('fff7d8', x, y + 0.25, z + j * 19, 1, 5.7)
    for (const sign of [-1, 1]) {
      flat('fff8e4', x + 28 * sign, y + 0.2, z, 0.68, 325)
      for (let i = 0; i < 9; i++) flat('fff5de', x - 20 + i * 5, y + 0.2, z + 310 * sign, 1.35, 12)
      for (let i = -11; i <= 11; i++) box('fff8db', x + sign * 32, y, z + 28 * i, 1, 1.5, 1)
      for (let i = -1; i <= 1; i++) box('eef5ed', x + sign * 92, y - 10, z + 38 * i, 18, 24, 16)
      box('385671', x + sign * 92, y + 1, z - 16, 15, 12, 1)
    }
    box('f1e4d7', x - 82, y - 9, z - 87, 7, 43, 7)
    box('20415b', x - 82, y + 29, z - 87, 13, 9, 13)
    box('ff6043', x - 82, y + 38, z - 87, 14, 2, 14)
  }
  function cottage(x, z, size) {
    let y = elevation(x, z)
    if (
      y < 7 ||
      y > 188 ||
      abs(elevation(x + 6, z) - y) > 4 ||
      strips.some(([u, v]) => abs(x - u) < 85 && abs(z - v) < 390)
    )
      return
    let w = size * 0.65,
      d = size * 0.48,
      h = y + size * 0.92
    box(rand() < 0.25 ? 'efc988' : 'fff2ce', x, y - 8, z, w, 8 + size * 0.92, d)
    let roof = rand() < 0.25 ? '355572' : rand() > 0.5 ? 'e95931' : 'bc3e2e'
    for (let s of [-1, 1]) {
      const a = [x - w - 1, h, z + s * (d + 1)],
        b = [x + w + 1, h, z + s * (d + 1)]
      quad(s > 0 ? roof : tint(roof, 0.86), a, b, [b[0], h + d, z], [a[0], h + d, z])
      const u = x + w * s
      tri('f5deb3', [u, h, z - d], [u, h, z + d], [u, h + d, z])
    }
    box('244362', x - w * 0.4, h - size * 0.56, z - d, 0.13 * size, 0.24 * size, 0.4)
    box('244362', x + w * 0.48, h - size * 0.56, z - d, 0.12 * size, 0.25 * size, 0.4)
  }
  for (const [x, z] of [
    [590, 414],
    [601, 920],
    [-510, 530],
    [-1220, 1690],
    [1640, 1810],
    [1260, 2310],
    [214, -800],
    [-2080, 860],
    [360, 405],
  ]) {
    for (let i = -4; i <= 4; i++)
      for (let j = -3; j <= 3; j++)
        if (rand() > 0.26) cottage(x + i * 29 + rand() * 6, z + j * 32 + rand() * 7, 11 + rand() * 8)
  }
  function lighthouse(x, z) {
    const y = floorAt(x, z)
    tube('5c6e7c', x, y - 20, z, 30, 24, 24)
    for (let i = 0; i < 5; i++)
      tube(i % 2 ? 'f34126' : 'fff9df', x, y + 4 + i * 14, z, 15 - i, 14, 14 - i, 12)
    tube('233950', x, y + 74, z, 16, 5, 16)
    tube('ffe294', x, y + 79, z, 9, 12, 9)
    tube('c13227', x, y + 91, z, 14, 11, 0)
    obstacles.push([x, z, 14, y + 102])
  }
  lighthouse(-184, 390)
  lighthouse(2170, 1890)
  for (const [x, z] of [
    [743, 774],
    [910, 835],
    [1080, 931],
    [-1460, 930],
    [-1200, 617],
    [1270, 2490],
  ]) {
    const y = floorAt(x, z)
    tube('fff4d8', x, y - 9, z, 5, 95, 2.4, 8)
    box('f8f6dd', x, y + 81, z, 4, 8, 7)
    fans.push([x, y + 85, z - 8])
    obstacles.push([x, z, 5, y + 85])
  }
  // A suspension bridge connects the headlands of the sound.
  const bz = 1390,
    by = 43
  for (let x = -695; x < 680; x += 55) box('bd4b35', x, by, bz, 27.56, 6, 13)
  for (const x of [-315, 315]) {
    for (const s of [-1, 1]) box('ee522a', x, -3, bz + 13 * s, 5, 126, 4)
    for (const h of [61, 92, 115]) box('dd512c', x, h, bz, 4, 5, 14)
    obstacles.push([x, bz, 14, 123])
    tube('7b5d5a', x, -8, bz, 21, 19, 19)
  }
  for (let i = -30; i < 30; i++) {
    let x = i * 21,
      fn = (t) => (abs(t) < 315 ? 60 + 59 * (t / 315) ** 2 : 119 - (abs(t) - 315) * 0.2)
    for (const s of [-1, 1]) {
      const y = fn(x),
        h = fn(x + 21),
        z = bz + s * 13
      quad('ffd58d', [x, y, z], [x, y + 2, z], [x + 21, h + 2, z], [x + 21, h, z])
      quad('a33b2a', [x, y, z], [x + 1, y, z], [x + 1, by, z], [x, by, z])
    }
  }
  for (let i = 0; i < 95; i++) {
    let x = rand() * 5300 - 2650,
      z = rand() * 5000 - 1800
    if (elevation(x, z) < -15) buoys.push([x, z, rand() * 8 + 10])
  }
}
