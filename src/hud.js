import { PI, abs, sin, cos, hypot, atan2, clamp, tau, min, max, wrap, project } from './math.js'
import { floorAt, strips, stars } from './world.js'
import { cockpit } from './cockpit.js'
import { heading } from './game.js'

const gold = '#ffda47',
  white = '#fffef5',
  navy = '#102339',
  mint = '#78ffcd'
function text(c, x, y, label, size, color = white, family = 'Arial', weight = 700) {
  c.font = weight + ' ' + size + 'px ' + family
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = color
  c.fillText(label, x, y)
}
function line(c, x, y, a, b, color = white, w = 2) {
  c.beginPath()
  c.moveTo(x, y)
  c.lineTo(a, b)
  c.strokeStyle = color
  c.lineWidth = w
  c.stroke()
}
function flag(c, x, y, a, r, color) {
  c.save()
  c.translate(x, y)
  c.rotate(a)
  c.beginPath()
  c.moveTo(0, -r)
  c.lineTo(r * 0.8, r * 0.8)
  c.lineTo(0, 0.42 * r)
  c.lineTo(-0.8 * r, 0.8 * r)
  c.closePath()
  c.fillStyle = color
  c.fill()
  c.restore()
}
function dial(c, x, y, r, v, label, units, amt, warning, sub) {
  c.save()
  c.translate(x, y)
  c.scale(r / 70, r / 70)
  const start = 0.79 * PI,
    span = 1.42 * PI
  const fg = warning ? '#ff8b67' : gold
  function arc(radius, p, q, color, w) {
    c.beginPath()
    c.arc(0, 0, radius, start + span * p, start + span * q)
    c.strokeStyle = color
    c.lineWidth = w
    c.stroke()
  }
  c.shadowBlur = 0
  const wash = c.createRadialGradient(0, 0, 10, 0, 0, 76)
  wash.addColorStop(0, '#072338ad')
  wash.addColorStop(0.8, '#0c283fa6')
  wash.addColorStop(1, '#0c283f00')
  c.beginPath()
  c.arc(0, 0, 76, 0, tau)
  c.fillStyle = wash
  c.fill()
  arc(65, 0, 1, '#c7e4ea80', 2.4)
  arc(65, 0, clamp(amt), fg, 4.7)
  for (let i = 0; i <= 36; i++) {
    const a = start + (span * i) / 36,
      X = cos(a),
      Y = sin(a),
      L = i % 6 === 0 ? 49 : 55
    line(c, 60 * X, 60 * Y, L * X, L * Y, i % 6 === 0 ? white : '#ffffffae', i % 6 === 0 ? 2.5 : 1.35)
  }
  const a = start + span * clamp(amt)
  flag(c, 75 * cos(a), 75 * sin(a), a - PI / 2, 5, white)
  c.shadowBlur = 6
  text(c, 0, -23, label, 10, '#daeff3', 'Arial')
  text(c, 0, 2, String(v), v >= 1000 ? 30 : 37, white, 'Arial', 900)
  text(c, 0, 25, units, 11, white, 'Arial', 700)
  text(c, 0, 48, sub, 12, fg, 'monospace')
  c.restore()
}
let map
function chart() {
  const m = document.createElement('canvas'),
    k = 380
  m.width = m.height = k
  const c = m.getContext('2d')
  for (let j = 0; j < k; j += 2)
    for (let i = 0; i < k; i += 2) {
      let h = floorAt((i - 190) * 24, (190 - j) * 24 + 900)
      c.fillStyle =
        h > 425
          ? '#d9ece3'
          : h > 250
            ? '#92b9b5'
            : h > 125
              ? '#729e93'
              : h > 25
                ? '#467e72'
                : h > 0
                  ? '#99b786'
                  : '#143b51'
      c.fillRect(i, j, 2, 2)
    }
  for (let i = 0; i < k; i += 38) {
    line(c, i, 0, i, k, '#ffffff14', 1)
    line(c, 0, i, k, i, '#ffffff14', 1)
  }
  return m
}
export function drawMap(canvas, s) {
  const c = canvas.getContext('2d')
  const k = (canvas.width = canvas.height = 600)
  const X = (x) => 190 + x / 24,
    Y = (z) => 190 - (z - 900) / 24
  c.scale(k / 380, k / 380)
  c.drawImage((map ??= chart()), 0, 0)
  const points = s.route.points
  for (let i = 1; i < points.length; i++) {
    let p = points[i],
      a = points[i - 1]
    line(c, X(a[0]), Y(a[2]), X(p[0]), Y(p[2]), gold, 1.8)
    c.fillStyle = i < s.gate ? mint : gold
    c.beginPath()
    c.arc(X(p[0]), Y(p[2]), i === s.gate ? 5 : 3, 0, tau)
    c.fill()
  }
  c.beginPath()
  for (const [x, z] of s.path) c.lineTo(X(x), Y(z))
  c.strokeStyle = white
  c.lineWidth = 1.65
  c.stroke()
  for (const [x, z] of strips) {
    line(c, X(x), Y(z) - 13, X(x), Y(z) + 13, navy, 7)
    line(c, X(x), Y(z) - 13, X(x), Y(z) + 13, white, 3)
  }
  if (s.index === 3)
    stars.forEach(([x, y, z], i) => {
      text(c, X(x), Y(z), s.stars & (1 << i) ? '✓' : '★', 19, s.stars & (1 << i) ? mint : gold)
      text(c, X(x), Y(z) + 13, y + 'm', 9)
    })
  c.shadowColor = navy
  c.shadowBlur = 6
  flag(c, X(s.fly.x), Y(s.fly.z), s.fly.yaw, 10, '#ff6a46')
  text(c, 22, 18, 'N', 15)
  flag(c, 22, 42, 0, 10, white)
  text(c, 290, 359, '1 km', 12)
  line(c, 318, 359, 360, 359)
}
export function hud(canvas, s, frame) {
  const c = canvas.getContext('2d')
  const { cx, cy, h, f } = frame,
    w = cx * 2
  const small = w < 700,
    short = h <= 540 && w > h,
    ready = s.phase === 'ready'
  const { speed, y, x, z, yaw, pitch, bank, vy } = s.fly
  const height = y - floorAt(x, z)
  c.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0)
  c.clearRect(0, 0, w, h)
  const shade = c.createLinearGradient(0, 0, 0, h)
  shade.addColorStop(0, '#06274483')
  shade.addColorStop(0.24, '#11364c00')
  shade.addColorStop(0.7, '#10294100')
  shade.addColorStop(1, '#06223893')
  c.fillStyle = shade
  c.fillRect(0, 0, w, h)
  if (s.view === 1 && !ready) cockpit(c, s, frame)
  c.shadowColor = '#102a45ca'
  c.shadowBlur = 4
  c.shadowOffsetY = 1
  let goal = s.route.points[s.gate]
  if (!ready && s.index === 3) {
    let closest = Infinity
    stars.forEach((star, i) => {
      const dist = hypot(star[0] - x, star[1] - y, star[2] - z)
      if (!(s.stars & (1 << i)) && dist < closest) {
        goal = star
        closest = dist
      }
    })
  }
  const deg = (yaw * 180) / PI
  const compY = short ? 26 : small ? 76 : 38
  const compW = small ? min(95, cx * 0.62) : min(167, cx * 0.38)
  if (!short || w > 645) {
    for (let n = Math.round(deg / 5) - 9; n <= Math.round(deg / 5) + 9; n++) {
      let pct = (n * 5 - deg) / 43,
        x = cx + pct * compW
      if (abs(pct) > 1 || abs(x - cx) < 30) continue
      c.globalAlpha = clamp(1.7 - abs(pct))
      line(c, x, compY - 9, x, compY - (n % 3 === 0 ? -1 : 4), white, 1.6)
      if (n % 3 === 0)
        text(
          c,
          x,
          compY + 12,
          ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][(((n / 9) % 8) + 8) % 8] ??
            (((n * 5) % 360) + 360) % 360,
          small ? 9 : 11,
        )
    }
    c.globalAlpha = 1
    c.fillStyle = '#0c2438dd'
    c.beginPath()
    c.moveTo(cx - 27, compY - 14)
    c.lineTo(cx + 27, compY - 14)
    c.lineTo(cx + 27, compY + 11)
    c.lineTo(cx + 6, compY + 11)
    c.lineTo(cx, compY + 17)
    c.lineTo(cx - 6, compY + 11)
    c.lineTo(cx - 27, compY + 11)
    c.closePath()
    c.fill()
    text(c, cx, compY - 1, heading(yaw) + '°', 14, white, 'monospace')
    if (goal && !ready) {
      let beta = wrap(atan2(goal[0] - x, goal[2] - z) - yaw)
      flag(c, cx + clamp(beta / 0.75, -1, 1) * compW, compY + 25, 0, 5, gold)
    }
  }
  if (!ready) {
    let yAim = cy,
      xc = cx
    const p = project(frame, [
      x + sin(yaw) * cos(pitch) * 1e3,
      y + 1e3 * sin(pitch),
      z + cos(yaw) * cos(pitch) * 1e3,
    ])
    if (p[2] > 0 && abs(s.orbit) < 0.04) {
      c.save()
      c.translate(p[0], p[1])
      c.rotate(bank - frame.bank)
      c.globalAlpha = 0.87
      for (const dir of [-1, 1]) {
        line(c, dir * 8, 0, dir * 27, 0, white, 2)
        line(c, dir * 7, 0, dir * 4, 4, white, 2)
      }
      c.fillStyle = gold
      c.beginPath()
      c.arc(0, 0, 2.4, 0, tau)
      c.fill()
      c.restore()
    }
    if (goal) {
      const [a, b, d] = project(frame, goal)
      const range = hypot(goal[0] - x, goal[1] - y, goal[2] - z)
      if (d <= 5 || a < 25 || a > w - 25 || b < 65 || b > h - 65) {
        const theta =
          d <= 5
            ? wrap(atan2(goal[0] - x, goal[2] - z) - frame.yaw) > 0
              ? PI / 2
              : -PI / 2
            : atan2(a - cx, cy - b)
        xc = cx + min(cx - 36, 220) * sin(theta)
        yAim = cy - min(cy - 85, 160) * cos(theta)
        flag(c, xc, yAim, theta, 14, gold)
        text(c, xc, yAim + 25, Math.round(range) + ' m', 12)
      } else if (range > 100) {
        const ly = b - ((s.route.radius || 30) * f) / d - 35
        if (ly > 90)
          text(
            c,
            a,
            ly,
            Math.round(range) + ' m' + (s.index === 3 ? ' · ALT ' + goal[1] + ' m' : ''),
            14,
          )
      }
    }
    if (s.view === 1) {
      c.save()
      c.beginPath()
      c.rect(0, 0, w, h * 0.615)
      c.clip()
      c.translate(cx, cy)
      c.rotate(-bank)
      c.globalAlpha = 0.64
      for (let i = -6; i <= 6; i++) {
        const dy = f * Math.tan(pitch - (i * PI) / 18)
        if (abs(dy) > 0.23 * h) continue
        for (const dir of [-1, 1]) {
          line(c, 39 * dir, dy, 76 * dir, dy, i === 0 ? gold : white, 1.4)
          text(c, 94 * dir, dy, String(i * 10), 10)
        }
      }
      c.restore()
    }
  }
  const tiny = !ready && s.touch
  if ((short && (ready || s.view === 1)) || tiny || small) {
    let H = short ? 32 : 42
    const yy = ready ? (short ? h - 36 : 116) : short ? 81 : small ? 116 : 98
    const margin = short ? 58 : small ? 50 : 88
    if (!short || w > 660 || !ready) {
      for (let i = 0; i < 2; i++) {
        let x = i ? w - margin : margin
        text(c, x, yy - 6, String(Math.round(i ? y : speed)), short ? 21 : 25)
        text(c, x, yy + H * 0.39, i ? 'ALT · M' : 'SPD · M/S', 10, white)
      }
    }
  } else if (s.view !== 1 || ready) {
    const radius = min(w * 0.101, h * 0.106, 82),
      inset = max(34, 0.053 * w),
      yy = h - max(32, h * 0.061) - radius
    dial(
      c,
      inset + radius,
      yy,
      radius,
      Math.round(speed),
      'AIRSPEED',
      'M/S',
      speed / 100,
      speed < 25 && !s.ground,
      'PWR ' + Math.round(s.throttle * 100) + '%',
    )
    dial(
      c,
      w - inset - radius,
      yy,
      radius,
      Math.round(y),
      'ALTITUDE',
      'METERS',
      height / 500,
      height < 22 && !s.ground,
      (vy >= 0 ? '+' : '') + vy.toFixed(1) + ' m/s',
    )
  }
  if (!ready && s.phase === 'fly') {
    const alert =
      abs(x) > 4220 || abs(z - 900) > 4210 || y > 1960
        ? 'Turn back · Island boundary'
        : !s.ground && speed * speed * cos(bank) < 625
          ? 'Stall · Add power'
          : !s.ground && height < 24 && vy < -6
            ? 'Pull up'
            : s.missed
              ? 'Gate behind · Turn back'
              : s.elapsed < s.noticeUntil
                ? s.notice
                : ''
    if (alert) {
      const sy = short ? h * 0.76 : tiny ? min(h * 0.73, h - 207) : h * 0.735
      const size = small ? 12 : 14
      c.font = '700 ' + size + 'px Arial'
      const W = c.measureText(alert).width + 26
      c.fillStyle = '#0d2238dd'
      c.fillRect(cx - W / 2, sy - 15, W, 30)
      text(c, cx, sy, alert, size, s.elapsed < s.noticeUntil ? white : gold)
    }
  }
}
