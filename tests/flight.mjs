import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import wabt from 'wabt'

// Compile the actual game module in memory. No generated game bundle is needed.
const wat = await readFile(new URL('../src/flight.wat', import.meta.url), 'utf8')
const source = (await wabt()).parseWat('flight.wat', wat)
source.validate()
const module = new WebAssembly.Module(source.toBinary({}).buffer)
source.destroy()

const dt = 1 / 120
const state = ['x', 'y', 'z', 'yaw', 'pitch', 'bank', 'speed', 'vy']

function aircraft(initial) {
  const sim = new WebAssembly.Instance(module, { math: Math }).exports
  const read = () => Object.fromEntries(state.map((key) => [key, sim[key].value]))
  function reset(values) {
    for (const key of state) sim[key].value = values[key] ?? 0
  }
  function fly(seconds, { right = 0, up = 0, throttle = 0.7, ground = 0, brake = 0 } = {}) {
    const ticks = Math.round(seconds / dt)
    for (let i = 0; i < ticks; i++) sim.step(dt, right, up, throttle, ground, brake)
    return read()
  }
  reset(initial)
  return { fly, reset, read }
}

function near(actual, expected, tolerance = 1e-8) {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${actual} expected within ${tolerance} of ${expected}`,
  )
}

test('only two math imports and eight writable state values plus the six-input step', () => {
  assert.deepEqual(
    WebAssembly.Module.imports(module)
      .map((i) => i.module + '.' + i.name)
      .sort(),
    ['math.cos', 'math.sin'],
  )
  const sim = new WebAssembly.Instance(module, { math: Math }).exports
  assert.deepEqual(Object.keys(sim).sort(), [...state, 'step'].sort())
  for (const k of state) {
    sim[k].value = Math.PI
    assert.equal(sim[k].value, Math.PI)
  }
  assert.equal(sim.step.length, 6)
  assert.equal(sim.step(dt, 0, 0, 0, 0, 0), undefined)
})

test('wheels stay on the surface until rotation at about 34 m/s', () => {
  const y = 31.55
  const plane = aircraft({ y })
  const roll = { throttle: 1, ground: 1 }
  const taxi = plane.fly(6, roll)
  assert.ok(taxi.speed > 34)
  assert.equal(taxi.y, y)
  assert.equal(taxi.vy, 0)
  plane.reset({ y })
  for (let tick = 0; tick < 1200; tick++) {
    const s = plane.fly(dt, { ...roll, up: 1 })
    if (s.y > y) {
      near(s.speed, 34, 0.25)
      assert.ok(s.z > 65 && s.z < 110 && s.vy > 0)
      const climb = plane.fly(3, { throttle: 1, up: 1 })
      assert.ok(climb.y > y + 40 && climb.speed > s.speed)
      return
    }
    assert.equal(s.y, y)
    assert.equal(s.vy, 0)
  }
  assert.fail('Failed to take off')
})

test('ground steering needs motion, wheel brakes stop the roll and hold against thrust', () => {
  const plane = aircraft({ y: 1.55 })
  const parked = plane.fly(10, { throttle: 1, brake: 1, ground: 1, right: 1 })
  assert.equal(parked.speed, 0)
  assert.equal(parked.yaw, 0)
  const taxi = plane.fly(3, { throttle: 0.8, ground: 1, right: 1 })
  assert.ok(taxi.yaw > 0 && taxi.x > 0 && taxi.z > 0 && taxi.bank === 0)
  plane.reset({ y: 1.55, speed: 44, vy: -2 })
  const stop = plane.fly(5, { throttle: 0, ground: 1, brake: 1 })
  assert.ok(stop.z > 30 && stop.z < 100)
  assert.equal(stop.y, 1.55)
  assert.equal(stop.speed, 0)
  assert.deepEqual(plane.fly(1, { throttle: 0, ground: 1, brake: 1 }), stop)
})

test('cruise, maximum level speed and air brake', () => {
  const plane = aircraft({ y: 140, speed: 62, yaw: Math.PI / 2 })
  const cruise = plane.fly(60)
  near(cruise.speed, 60, 0.1)
  near(cruise.z, 0)
  near(cruise.y, 140)
  assert.ok(cruise.x > 3600 && cruise.x < 3650)
  near(plane.fly(60, { throttle: 1 }).speed, 86, 0.1)
  assert.ok(plane.fly(8, { brake: 1 }).speed < 45)
})

test('bank is smooth, turns are coordinated and left/right trajectories mirror', () => {
  const a = aircraft({ speed: 60 })
  const b = aircraft({ speed: 60 })
  const first = a.fly(dt, { right: 1 })
  assert.ok(first.bank > 0 && first.bank < 0.02)
  const start = a.fly(2 - dt, { right: 1 })
  const end = a.fly(1, { right: 1 })
  assert.ok(end.yaw - start.yaw > 0.3 && end.yaw - start.yaw < 0.45)
  const left = b.fly(3, { right: -1 })
  near(left.x, -end.x)
  near(left.yaw, -end.yaw)
  near(left.bank, -end.bank)
  near(left.z, end.z)
  assert.ok(left.x < 0 && end.x > 0 && end.z > 0)
  assert.ok(end.speed < 60 && end.y < 0)
  near(a.fly(3).bank, 0, 0.001)
})

test('a climb trades speed for height, a dive gains speed, releasing pitch trims level', () => {
  const plane = aircraft({ y: 140, speed: 60 })
  const climb = plane.fly(3, { up: 1 })
  near(climb.pitch, (35 * Math.PI) / 180, 0.01)
  assert.ok(climb.speed < 55 && climb.y > 185 && climb.vy > 0)
  const dive = plane.fly(4, { up: -1 })
  assert.ok(dive.speed > climb.speed && dive.y < climb.y && dive.vy < 0)
  const trim = plane.fly(4)
  near(trim.pitch, 0, 0.001)
  near(trim.vy, 0, 0.01)
})

test('slow flight loses lift, a steep turn raises stall speed, power restores control', () => {
  const plane = aircraft({ speed: 22 })
  const stall = plane.fly(4, { throttle: 0 })
  assert.ok(stall.pitch < 0 && stall.vy < -4 && stall.y < -15)
  const recovered = plane.fly(5, { throttle: 1 })
  assert.ok(recovered.speed > 50)
  near(recovered.vy, 0, 0.01)
  plane.reset({ speed: 31 })
  near(plane.fly(1, { throttle: 0 }).vy, 0)
  plane.reset({ speed: 31 })
  assert.ok(plane.fly(1, { throttle: 0, right: 1 }).vy < -5)
})

test('replays are deterministic from the exported state alone, including recovery from rest', () => {
  const plane = aircraft({ y: 500 })
  const replay = () => {
    let before = plane.read()
    for (let tick = 0; tick < 3600; tick++) {
      const s = plane.fly(dt, {
        right: Math.cos(tick / 99),
        up: Math.sin(tick / 70),
        throttle: tick < 120 ? 0 : 1,
      })
      assert.ok(Object.values(s).every(Number.isFinite))
      assert.ok(s.speed >= Math.abs(s.vy) && s.speed <= 110)
      near(Math.hypot(s.x - before.x, s.y - before.y, s.z - before.z), s.speed * dt)
      before = s
    }
    return before
  }
  const first = replay()
  assert.ok(first.speed > 40)
  plane.reset({ y: 500 })
  assert.deepEqual(replay(), first)
})
