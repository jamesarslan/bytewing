import { atan2, clamp, sin, cos, hypot, abs, max, min, wrap } from './math.js'
import { routes, runway, floorAt, collision, stars, allStars } from './world.js'

const fields = ['x', 'y', 'z', 'yaw', 'pitch', 'bank', 'speed', 'vy']
export const stepTime = 1 / 120
export function clock(t) {
  const cs = Math.round(t * 100)
  return Math.floor(cs / 6000) + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0')
}
export const heading = (t) =>
  String(((Math.round((t * 180) / Math.PI) % 360) + 360) % 360).padStart(3, '0')
export function sim(wasm) {
  const engine = new WebAssembly.Instance(new WebAssembly.Module(wasm), { math: Math }).exports
  let fly = {}
  function write(values) {
    for (const k of fields) engine[k].value = fly[k] = values[k] || 0
  }
  const s = {
    fly,
    stars: 0,
    phase: 'ready',
    orbit: 0,
    light: 0,
    paint: 0,
    view: 0,
    route: routes[0],
    burst: [],
    path: [],
  }
  function notify(text, n = 2) {
    s.notice = text
    s.noticeUntil = s.elapsed + n
  }
  function reset(index = 0) {
    const route = routes[index]
    const [x, y, z] = route.points[0]
    const ground = index === 4
    Object.assign(s, {
      route,
      index,
      phase: 'ready',
      elapsed: 0,
      gate: 1,
      right: 0,
      up: 0,
      throttle: ground ? 1 : index === 5 ? 0.46 : 0.7,
      assisted: false,
      guide: false,
      ground,
      orbit: 0,
      notice: '',
      noticeUntil: 0,
      airborne: !ground,
      landings: 0,
      missed: false,
      view: 0,
      path: [],
      burst: [],
      closest: Infinity,
      record: false,
      reason: '',
    })
    write({ x, y, z, speed: ground ? 0 : index === 5 ? 40 : 60 })
  }
  function start() {
    s.phase = 'fly'
    if (!s.elapsed) {
      if (s.ground) notify('Hold climb to lift off at 34 m/s', 5)
      else if (s.index === 5) notify('Descend gently · Touch down below 50 m/s', 4)
      else if (!s.guide)
        notify(
          s.index === 3
            ? s.stars === allStars
              ? 'Explore the islands · Land on any strip'
              : 'Find the gold stars · Check the map'
            : 'Fly through the gold rings',
          3.3,
        )
    }
  }
  function recover() {
    const a = s.route.points[s.gate - 1],
      b = s.route.points[s.gate]
    if (!b) return
    write({ x: a[0], y: a[1], z: a[2], speed: 60, yaw: atan2(b[0] - a[0], b[2] - a[2]) })
    Object.assign(s, {
      phase: 'fly',
      elapsed: s.elapsed + 4,
      missed: false,
      orbit: 0,
      throttle: 0.7,
      closest: Infinity,
      ground: false,
      burst: [],
    })
    notify('Back on course  +4 s')
  }
  function finish(reason, phase = 'crash') {
    s.phase = phase
    s.reason = reason
  }
  function pilot(point) {
    const [x, y, z] = point
    const dx = x - fly.x,
      dz = z - fly.z
    const err = wrap(atan2(dx, dz) - fly.yaw)
    const target = clamp(atan2(y - fly.y, max(42, hypot(dx, dz))), -0.38, 0.46)
    s.up = clamp((target + 0.025 * fly.bank ** 2) / 0.61, -1, 1)
    s.right = clamp(err * 3.3 - 0.18 * fly.bank, -0.94, 0.94)
    s.throttle = 0.64
  }
  function tick(right, up, power, brake) {
    if (s.phase !== 'fly') return
    const goal = s.route.points[s.gate]
    s.elapsed += stepTime
    s.throttle = clamp(s.throttle + power * 0.54 * stepTime)
    s.up = up
    s.right = right
    if (s.guide && goal) pilot(goal)
    if (s.guide && s.index === 5) {
      s.throttle = s.ground ? 0 : 0.434
      s.up = s.ground ? 0 : clamp((19.55 - fly.y) / max(100, -935 - fly.z) / 0.61, -0.19, -0.046)
      s.right = 0
      brake = s.ground
    }
    const { x: ox, z: oz } = fly
    engine.step(stepTime, s.right, s.up, s.throttle, +s.ground, +brake)
    for (const k of fields) fly[k] = engine[k].value
    const { x, y, z, yaw, bank, speed, vy } = fly
    if (!s.path.length || s.elapsed - s.path[s.path.length - 1][2] > 0.5) {
      s.path.push([x, z, s.elapsed])
      if (s.path.length > 800) s.path.shift()
    }
    if (abs(x) > 4500 || abs(z - 900) > 4490 || y > 2100) {
      finish('Outside the islands')
      return
    }
    if (collision(x, y, z) || (z >= 1376 && z <= 1404 && abs(x) < 695 && y > 40 && y < 52)) {
      finish('Clipped a landmark')
      return
    }
    const strip = runway(x, z)
    const height = floorAt(x, z)
    if (s.ground) {
      if (!strip) {
        finish('Left the runway')
        return
      }
      if (y > strip[2] + 1.551) {
        s.ground = false
        s.airborne = true
        notify('Airborne · Ease off to level out')
      }
    } else if (y <= height + 1.55) {
      if (strip && vy >= -6.2 && abs(bank) < 0.33 && speed < 50 && abs(sin(yaw)) < 0.32) {
        write({ ...fly, y: strip[2] + 1.55, pitch: 0, bank: 0, vy: 0 })
        s.ground = true
        s.landings++
        s.throttle = 0
        notify('Touchdown! Hold the brake', 4)
      } else {
        finish(
          !strip
            ? height < 0.001
              ? 'Splashdown'
              : 'Terrain contact'
            : speed >= 50
              ? 'Approach too fast'
              : abs(sin(yaw)) >= 0.32
                ? 'Align with the runway'
                : 'Hard landing',
        )
        return
      }
    }
    if (s.ground && s.airborne && speed < 0.1 && s.index >= 4) {
      finish('Wheels down', 'finish')
      return
    }
    if (s.index === 3 && s.stars !== allStars) {
      for (let i = 0; i < stars.length; i++) {
        if (s.stars & (1 << i)) continue
        const [a, b, c, name] = stars[i]
        if (hypot(a - x, b - y, c - z) > 44) continue
        s.stars |= 1 << i
        if (s.stars === allStars) s.paint = 3
        notify(s.stars === allStars ? 'All six! Aurora paint unlocked' : name + ' star found', 3)
        for (let j = 0; j < 52; j++) {
          const angle = j * 2.4
          s.burst.push([
            a,
            b,
            c,
            sin(angle) * 30,
            cos(angle) * 30,
            (j % 5) * 7 - 14,
            1.5,
            j % 2 ? 'ffdf53' : 'fff7c0',
          ])
        }
      }
    }
    if (goal) {
      const [a, b, c] = goal,
        p = s.route.points[s.gate - 1],
        q = s.route.points[s.gate + 1] || goal
      const angle = atan2(q[0] - p[0], q[2] - p[2]),
        sn = sin(angle),
        cs = cos(angle)
      const now = (x - a) * sn + (z - c) * cs,
        prev = (ox - a) * sn + (oz - c) * cs
      const distance = hypot(a - x, b - y, c - z)
      if ((now * prev <= 0 && distance <= s.route.radius) || distance < 6) {
        for (let i = 0; i < 60; i++) {
          const v = i * 2.4,
            r = s.route.radius
          s.burst.push([
            a + sin(v) * cs * r,
            b + cos(v) * r,
            c - sin(v) * sn * r,
            sin(v) * 13,
            cos(v) * 14,
            4,
            1.3,
            i % 2 ? 'ffde31' : 'fffbcb',
          ])
        }
        s.gate++
        s.missed = false
        s.closest = Infinity
        if (s.gate === s.route.points.length) {
          finish('Course complete', 'finish')
          return
        }
        notify('Gate ' + (s.gate - 1) + ' cleared', 1.25)
      } else {
        s.closest = min(distance, s.closest)
        s.missed = distance > s.closest + 90
      }
    }
    for (let i = s.burst.length - 1; i >= 0; i--) {
      const p = s.burst[i]
      for (let j = 0; j < 3; j++) p[j] += p[j + 3] * stepTime
      p[4] -= stepTime * 12
      if ((p[6] -= stepTime) <= 0) s.burst.splice(i, 1)
    }
  }
  reset()
  return { s, reset, start, recover, tick, notify }
}
