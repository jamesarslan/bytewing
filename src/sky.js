import { sin, cos, rng, tau } from './math.js'

// Keep the last strip of sky identical to the terrain's distance fog.
export const haze = ['#f8cbac', '#ff9880', '#615b91']
const colors = [
  ['#093478', '#075495', '#1d96d3', '#5bcfe5', '#ade8e8', '#ffe4ba'],
  ['#261d55', '#422967', '#9561a4', '#e67594', '#ff9878', '#ffd48e'],
  ['#030a22', '#071232', '#152753', '#30427b', '#514e8d', '#745f99'],
]
const clouds = [
  ['#ad9dc4', '#e0b3b0', '#ffd7ae', '#fff0cc', '#fffbee'],
  ['#674c81', '#aa5879', '#ec7a73', '#ffad6e', '#ffe4a0'],
  ['#292c53', '#3c3e70', '#535285', '#7075aa', '#b5c5ee'],
]

// Bake a handful of irregular faceted cumulus banks, then instance them at
// different distances. No image requests, and no per-frame path tessellation.
function cloud(index, light) {
  const c = document.createElement('canvas')
  c.width = 960
  c.height = 400
  const pen = c.getContext('2d')
  const tint = clouds[light]
  const rand = rng(index * 5381 + 100)
  function face(i, ...p) {
    pen.fillStyle = tint[i]
    pen.beginPath()
    for (let k = 0; k < p.length; k += 2) pen.lineTo(p[k], p[k + 1])
    pen.fill()
  }
  function puff(x, y, r) {
    pen.save()
    pen.translate(x, y)
    pen.scale(r * (1.05 + rand() * 0.28), r)
    const tip = rand() * 0.36 - 0.24
    const flank = -0.5 + rand() * 0.28
    face(
      1,
      -1,
      0.07,
      -0.83,
      -0.44,
      -0.56,
      -0.8,
      tip,
      -1,
      0.53,
      -0.85,
      0.89,
      flank,
      1,
      0.12,
      0.5,
      0.4,
      -0.57,
      0.34,
    )
    face(
      2,
      -1,
      0.07,
      -0.83,
      -0.44,
      -0.56,
      -0.8,
      tip,
      -1,
      0.53,
      -0.85,
      0.89,
      flank,
      0.51,
      flank - 0.11,
      0.26,
      -0.04,
      -0.41,
      0.17,
    )
    face(
      3,
      -1,
      0.07,
      -0.83,
      -0.44,
      -0.56,
      -0.8,
      tip,
      -1,
      0.53,
      -0.85,
      0.21,
      flank,
      -0.18,
      flank - 0.14,
      -0.34,
      -0.16,
    )
    face(
      4,
      -0.93,
      -0.16,
      -0.83,
      -0.44,
      -0.56,
      -0.8,
      tip,
      -1,
      0.53,
      -0.85,
      tip,
      -0.84,
      -0.32,
      -0.65,
      -0.41,
      -0.39,
    )
    pen.restore()
  }
  const peak = 360 + rand() * 235
  puff(peak, 214, 142 + rand() * 62)
  puff(peak - 143, 234, 91 + rand() * 60)
  puff(peak + 138, 241, 97 + rand() * 52)
  face(1, 26, 341, 260, 226, 711, 223, 940, 344, 682, 370, 303, 364)
  for (let i = 0; i < 10; i++) {
    const r = 28 + sin(i * 0.35) * (65 + rand() * 47)
    puff(100 + 83 * i + rand() * 28, 334 - r * (0.3 + rand() * 0.4), r)
  }
  face(2, 0, 344, 178, 309, 293, 317, 402, 286, 508, 310, 672, 299, 960, 346, 603, 366, 282, 352)
  for (let i = 0; i < 6; i++) puff(192 + rand() * 577, 321, 27 + rand() * 60)
  face(1, 0, 344, 245, 327, 367, 342, 491, 319, 602, 343, 786, 330, 960, 346, 491, 379)
  face(0, 76, 349, 298, 347, 382, 353, 605, 341, 851, 351, 637, 373, 465, 382, 288, 370)
  face(2, 154, 381, 441, 375, 565, 382, 266, 388)
  return c
}

const rand = rng(990)
const stars = Array.from({ length: 1000 }, () => [tau * rand(), rand() ** 2 * 2.4, rand()])
let lastLight
const banks = []

export function sky(ctx, w, h, frame, time, light) {
  if (lastLight !== light) {
    banks.length = 0
    lastLight = light
  }
  const { yaw, pitch, bank, f, cy } = frame
  const sp = sin(pitch),
    cp = cos(pitch)
  const horizon = (f * sp) / cp
  const edge = w + h
  ctx.save()
  ctx.translate(frame.cx ?? w / 2, cy)
  ctx.rotate(-bank)
  const wash = ctx.createLinearGradient(0, horizon - f / cp, 0, horizon)
  colors[light].forEach((color, i) => wash.addColorStop([0, 0.52, 0.69, 0.84, 0.93, 0.98][i], color))
  wash.addColorStop(1, haze[light])
  ctx.fillStyle = wash
  ctx.fillRect(-edge, -edge, edge * 2, edge * 2)

  // Directions on a cylindrical sky. Screen-space derivatives below preserve
  // the change in scale and slant of the cloud bases in a pitched, banked view.
  let x, y, d, s, c
  function project(angle, height) {
    s = sin(angle - yaw)
    c = cos(angle - yaw)
    d = cp * c + sp * height
    x = (f * s) / d
    y = (f * (sp * c - cp * height)) / d
    return d > 0.1
  }
  const night = light === 2
  if (night) {
    ctx.fillStyle = '#e6fbff'
    for (const [a, b, size] of stars) {
      if (project(a, b) && x * x + y * y < edge * edge) {
        ctx.globalAlpha = (0.67 + 0.3 * sin(time * 1.6 + a * 50)) * Math.min(1, b * 6)
        const r = 0.65 + size * 1.3
        ctx.fillRect(x, y, r, r)
        if (size > 0.94) {
          ctx.fillRect(x - 2, y + 0.5, 6, 1)
          ctx.fillRect(x + 0.5, y - 2, 1, 6)
        }
      }
    }
    ctx.globalAlpha = 1
  }

  if (project(-0.345, light === 1 ? 0.13 : 0.16) && x * x + y * y < edge * edge) {
    const r = (f * (night ? 0.044 : 0.057)) / d
    const glow = ctx.createRadialGradient(x, y, r * 0.8, x, y, r * 5)
    const tone = night ? '#afceff' : '#ffca68'
    glow.addColorStop(0, tone + 'f0')
    glow.addColorStop(0.21, tone + '65')
    glow.addColorStop(1, tone + '00')
    ctx.fillStyle = glow
    ctx.fillRect(x - r * 5, y - r * 5, r * 10, r * 10)
    const sun = ctx.createLinearGradient(x, y - r, x, y + r)
    sun.addColorStop(0, '#fffefa')
    sun.addColorStop(1, night ? '#bbdafd' : '#ffe98d')
    ctx.fillStyle = sun
    ctx.beginPath()
    ctx.arc(x, y, r, 0, tau)
    ctx.fill()
    if (night) {
      ctx.fillStyle = '#6993db2a'
      for (const [a, b, size] of [
        [0.45, -0.25, 0.25],
        [0.52, 0.25, 0.13],
        [-0.52, 0.39, 0.18],
        [-0.19, 0.47, 0.09],
      ]) {
        ctx.beginPath()
        ctx.arc(x + r * a, y + r * b, r * size, 0, tau)
        ctx.fill()
      }
    }
  }

  function layer(a, b, scale, height, index, alpha) {
    if (frame.pos) {
      const [px, py, pz] = frame.pos
      const distance = index < 0 ? 18000 : alpha < 1 ? 54000 : 28000
      a += (pz * sin(a) - px * cos(a)) / distance
      b -= Math.min(0.06, (py - 155) / distance)
    }
    if (!project(a, b) || d < 0.24 || Math.abs(x) > edge + (scale * f) / d) return
    // Limit affine stretch as the centre passes out of view.
    const factor = (scale * f) / (d * Math.max(0.64, d))
    ctx.save()
    ctx.globalAlpha = alpha * Math.min(1, (d - 0.24) * 5)
    ctx.transform(
      (cp + sp * b * c) * factor,
      -s * b * factor,
      sp * s * height * factor,
      c * height * factor,
      x,
      y,
    )
    if (index < 0) {
      ctx.fillStyle = clouds[light][4]
      ctx.beginPath()
      ctx.moveTo(-0.5, 0)
      ctx.lineTo(-0.1, -0.026)
      ctx.lineTo(0.5, 0)
      ctx.lineTo(0.19, 0.013)
      ctx.fill()
    } else {
      if (!banks[index]) banks[index] = cloud(index, light)
      ctx.drawImage(banks[index], -0.5, -0.36, 1, 400 / 960)
    }
    ctx.restore()
  }
  // Different wind speeds across three depths, wrapped by the projection.
  for (let i = 0; i < 40; i++) {
    layer((i * tau) / 40 + time * 0.002, 0.36 + 0.31 * sin(i * 5), 0.18 + 0.09 * cos(i * 3), 1, -1, 0.36)
  }
  for (let i = 0; i < 15; i++) {
    layer(
      (i * tau) / 15 + time * 0.0007 - 0.19,
      0.032 + 0.016 * sin(i * 4),
      0.31 + 0.12 * cos(i * 3),
      0.42,
      i % 4,
      0.58,
    )
  }
  for (let i = 0; i < 6; i++) {
    layer(
      (i * tau) / 6 + time * 0.0015 + 0.52 + 0.08 * sin(i * 2.25),
      0.083 + 0.025 * sin(i * 3.4),
      0.48 + 0.086 * cos(i * 3),
      0.81 + 0.16 * cos(i * 3),
      i % 4,
      1,
    )
  }
  ctx.restore()
}
