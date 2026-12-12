import { sin, cos, min, max, clamp, tau } from './math.js'

// The dashboard coordinates are CSS pixels. Gauges use a common face of
// radius 64, so all graduations and their needles share a single scale.
export function cockpit(c, s, frame) {
  const { cx, h } = frame,
    w = cx * 2
  const { speed, y, bank, pitch, vy } = s.fly
  const large = w >= 700 && h >= 540 && !s.touch
  const [bright, base, shade, race] = [
    ['#fff48d', '#ffcb21', '#c8660b', '#e33628'],
    ['#ffb582', '#fb512d', '#a12b1c', '#fff0c4'],
    ['#bcffee', '#23c9c1', '#086668', '#163756'],
    ['#ebc8ff', '#9862f7', '#432989', '#72ffdb'],
  ][s.paint]
  const white = '#fff8e6',
    black = '#08141f',
    gold = '#ffd046',
    silver = '#a7c3ca',
    red = '#ff6749'
  const sides = [-1, 1]
  function gradient(x, y, u, v, ...colors) {
    const g = c.createLinearGradient(x, y, u, v)
    colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
    return g
  }
  function fill(color) {
    c.fillStyle = color
    c.fill()
  }
  function stroke(color, width) {
    c.strokeStyle = color
    c.lineWidth = width
    c.stroke()
  }
  function line(color, width, ...points) {
    c.beginPath()
    for (let i = 0; i < points.length; i += 2) c.lineTo(points[i], points[i + 1])
    stroke(color, width)
  }
  function circle(x, y, r, color) {
    c.beginPath()
    c.arc(x, y, r, 0, tau)
    fill(color)
  }
  function text(value, x, y, size, color = white) {
    c.font = 'bold ' + size + 'px Arial'
    c.fillStyle = color
    c.fillText(value, x, y)
  }
  function screw(x, y, r) {
    circle(x, y + 1, r + 1, black)
    circle(x, y, r, silver)
    line('#354654', 1, -r * 0.55 + x, y + r * 0.54, x + r * 0.55, y - r * 0.54)
  }
  function gauge(x, y, r, label, value = 0) {
    c.save()
    c.translate(x, y)
    c.scale(r / 64, r / 64)
    circle(0, 2, 65, black)
    circle(0, 0, 63, gradient(-42, -53, 43, 50, '#c7e1df', '#526778', '#0d1924', '#657d87'))
    circle(0, 0, 59, black)
    circle(0, 0, 55, gradient(0, -55, 0, 55, '#1b3141', '#08151f'))
    if (!label) {
      // The wings stay fixed while the world rolls and drops away on climb.
      c.save()
      c.clip()
      c.rotate(-bank)
      c.translate(0, pitch * 72)
      c.fillStyle = gradient(0, -69, 0, 0, '#1a668e', '#68c9e6')
      c.fillRect(-60, -128, 120, 128)
      c.fillStyle = gradient(0, 0, 0, 70, '#bd6635', '#67392d')
      c.fillRect(-60, 0, 120, 128)
      for (let j = -6; j <= 6; j++) {
        const d = j ? (j % 2 ? 7 : 15) : 60
        line(white, j ? 1.5 : 2, -d, j * tau * 2, d, j * tau * 2)
      }
      c.restore()
      for (const sign of sides) {
        for (const [color, width] of [
          [black, 6],
          [gold, 3.8],
        ]) {
          line(color, width, sign * 40, 0, sign * 17, 0, sign * 11, 8)
        }
      }
      circle(0, 0, 4, black)
      circle(0, 0, 2.4, gold)
      for (let i = -4; i <= 4; i++) {
        c.save()
        c.rotate((i * tau) / 24)
        line(white, 2, 0, -54, 0, i % 2 ? -49 : -46)
        c.restore()
      }
      c.save()
      c.rotate(-bank)
      line(gold, 4, -3, -40, 0, -45, 3, -40)
      c.restore()
    } else {
      const alt = label === 'ALT',
        air = label === 'SPEED'
      const tick = air ? 30 : 40
      const start = -tau * 0.303,
        range = tau * 0.606
      const norm = alt ? value / 2000 : air ? value / 120 : 0.5 + value / 200
      const stall = air && !s.ground && value * value * cos(bank) < 625
      function band(a, b, color) {
        c.beginPath()
        c.arc(0, 0, 55, start + range * a - tau / 4, start + range * b - tau / 4)
        stroke(color, 3)
      }
      if (air) {
        band(0, 25 / 120, red)
        band(25 / 120, 0.75, '#68e0b3')
        band(0.75, 1, gold)
      }
      for (let i = 0; i <= tick; i++) {
        const a = start + (range * i) / tick,
          x = sin(a),
          y = -cos(a),
          major = i % (air ? 5 : 10) === 0
        line(
          major ? white : silver,
          major ? 2.3 : 1.2,
          x * 51,
          y * 51,
          x * (major ? 43 : 48),
          y * (major ? 43 : 48),
        )
      }
      c.save()
      c.rotate(start + range * clamp(norm))
      line(black, 6, 0, 10, 0, -49)
      line(gold, 3, 0, 10, 0, -49)
      line(red, 4, 0, -41, 0, -49)
      c.restore()
      circle(0, 0, 6, silver)
      circle(0, 0, 3, black)
      for (let i = 0; i <= tick; i += air ? 5 : 10) {
        const angle = start + (range * i) / tick,
          x = 36 * sin(angle),
          y = -36 * cos(angle)
        const v = alt ? (i < 20 ? i * 50 : i / 20 + 'k') : air ? i * 4 : i * 5 - 100
        c.strokeStyle = black
        c.lineWidth = 2.5
        c.font = 'bold 10px Arial'
        c.strokeText(v, x, y)
        text(v, x, y, 10)
      }
      c.fillStyle = '#061320'
      c.fillRect(-24, 10, 48, 22)
      text(
        air || alt || Math.abs(value) >= 10 ? Math.round(value) : value.toFixed(1),
        0,
        21,
        20,
        stall ? red : white,
      )
      text(label + (alt ? ' M' : ' M/S'), 0, 39, 9.5, gold)
    }
    c.beginPath()
    c.arc(0, 0, 55, -2.61, -0.77)
    fill('#e5f7ff15')
    c.restore()
  }

  c.save()
  c.shadowBlur = 0
  c.shadowColor = 'transparent'
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.translate(cx, 0)
  const rim = h * (large ? 0.714 : 0.826)
  const span = min(cx * 0.65, h * 0.385)
  const rise = h * (large ? 0.096 : 0.118)
  const light = s.light === 2 ? 0.56 : s.light === 1 ? 0.83 : 1
  const time = frame.time
  const bob = 0.7 * sin(time * 29) * s.throttle + s.up * 1.6
  c.save()
  c.globalAlpha = 1
  for (const sign of sides) {
    // Laminated windscreen rails with a sliver of reflected sky.
    c.save()
    c.scale(sign, 1)
    const thickness = min(16, w * 0.012)
    const rail = (offset, color, k) => {
      c.beginPath()
      c.moveTo(cx * 1.04 + offset, h * 0.014)
      c.quadraticCurveTo(cx * 0.966 + offset, h * 0.51, cx * 0.77 + offset, rim + 56)
      stroke(color, thickness * k)
    }
    rail(0, black, 1.34)
    rail(0, '#40576a', 0.91)
    rail(thickness * 0.22, base, 0.25)
    rail(-thickness * 0.37, '#e0faf6', 0.085)
    c.restore()
  }

  // Painted cowling. The narrow cream stripe follows the foreshortened
  // curve of the nose rather than lying flat across the windscreen.
  c.translate(s.right * 3, rim - rise + bob)
  c.scale(span, rise)
  c.beginPath()
  c.moveTo(-1, 1.3)
  c.bezierCurveTo(-0.79, 0.05, -0.42, 0, 0, 0)
  c.bezierCurveTo(0.42, 0, 0.79, 0.05, 1, 1.3)
  c.closePath()
  fill(gradient(-1, 0, 1, 0, shade, base, bright, base, base, shade))
  c.clip()
  for (const [k, color] of [
    [0.115, white],
    [0.088, race],
  ]) {
    c.beginPath()
    c.moveTo(-k * 0.54, 0)
    c.lineTo(k * 0.54, 0)
    c.lineTo(k, 1.25)
    c.lineTo(-k, 1.25)
    fill(color)
  }
  for (const sign of sides) {
    c.save()
    c.scale(sign, 1)
    for (let i = 0; i < 3; i++) {
      const d = 0.39 + i * 0.06
      line('#1a2636', 0.029, d, 0.49, d + 0.036, 0.78)
    }
    c.restore()
  }
  c.beginPath()
  c.moveTo(-1, 1.04)
  c.quadraticCurveTo(0, -0.55, 1, 1.04)
  stroke('#3a291653', 0.012)
  c.beginPath()
  c.moveTo(-0.53, 0.125)
  c.lineTo(-0.18, 0.027)
  c.lineTo(-0.34, 0.081)
  c.lineTo(-0.51, 0.166)
  fill('#fffbd4b0')
  if (s.light) {
    c.fillStyle = s.light === 2 ? '#07173980' : '#c74a1835'
    c.fillRect(-1, -0.01, 2, 1.5)
  }
  c.restore()

  // Rolled metal lip, padded coaming and the recessed instrument panel.
  const curve = min(h * 0.104, 90)
  function fascia(offset, color) {
    c.beginPath()
    c.moveTo(-cx, rim + curve + offset)
    c.quadraticCurveTo(-cx * 0.59, rim + offset, 0, rim + offset)
    c.quadraticCurveTo(cx * 0.59, rim + offset, cx, rim + curve + offset)
    c.lineTo(cx, h + 30)
    c.lineTo(-cx, h + 30)
    fill(color)
  }
  fascia(-7, black)
  fascia(-4, light === 1 ? base : shade)
  fascia(1, gradient(0, rim, 0, rim + curve, '#5e7886', '#263a49', '#111e2c'))
  fascia(13, black)
  fascia(21, gradient(0, rim + 21, 0, h, '#354855', '#192c3d', '#101f2f'))
  if (large) {
    const paired = cx > 424
    const radius = paired ? min(h * 0.091, 95, (cx - 188) / 4.8) : min(h * 0.091, 75, (cx - 169) * 0.33)
    const offset = paired ? radius * 1.12 : 0
    const mid = cx * 0.46 + 89
    const gy = h - max(radius + 12, (h - rim) * 0.392)
    gauge(-mid - offset, gy, radius, 'SPEED', speed)
    gauge(mid + offset, gy, radius, 'ALT', y)
    if (paired) {
      gauge(-mid + offset, gy, radius)
      gauge(mid - offset, gy, radius, 'CLIMB', vy)
    }
    for (const dir of sides) {
      for (const n of [-1, 1]) screw(dir * (paired ? mid : mid - radius - 9), gy + n * radius * 0.75, 3)
    }
    if (h > 650 && !s.missed) {
      const center = h * 0.795
      text('L A R K   7', 0, center, 12, gold)
      for (const side of sides) {
        for (let i = 0; i < 3; i++) {
          const y = center - 5 + i * 5
          line(i === 0 ? gold : silver, 2.4, side * (42 + 2 * i), y, side * (83 - 9 * i), y)
        }
        screw(side * 98, center, 2.8)
      }
    }
  } else if (s.touch && !s.missed && !s.guide && w >= 338) {
    const short = h < 540
    gauge(
      short ? 0 : w <= 365 ? -18 : -8,
      h - (short ? 0.08 * h + 27 : 75),
      min(39, 0.073 * h, (w - 300) / 2),
    )
  }
  c.restore()
}
