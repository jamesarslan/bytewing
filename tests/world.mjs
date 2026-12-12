import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import wabt from 'wabt'
import { sim, stepTime, clock } from '../src/game.js'
import {
  collision,
  floorAt,
  landscape,
  obstacles,
  routes,
  runway,
  strips,
  stars,
  allStars,
} from '../src/world.js'

// Use the browser's real flight engine and island collision data. Landscape
// construction registers the landmarks, even when no triangles are drawn.
const wat = await readFile(new URL('../src/flight.wat', import.meta.url), 'utf8')
const source = (await wabt()).parseWat('flight.wat', wat)
source.validate()
const { buffer } = source.toBinary({ write_debug_names: false })
source.destroy()
landscape(() => {})

function launch(name, guide = false) {
  const index = routes.findIndex((route) => route.name === name)
  assert.notEqual(index, -1, `Missing flight: ${name}`)
  const game = sim(buffer)
  game.reset(index)
  game.s.guide = game.s.assisted = guide
  game.start()
  return game
}

function fly({ s, tick }, seconds, up = 0) {
  for (let i = 0; i < Math.round(seconds / stepTime) && s.phase === 'fly'; i++) tick(0, up, 0, false)
}

const position = ({ x, y, z }) => [x, y, z]
const distance = ({ x, y, z }, [a, b, c]) => Math.hypot(x - a, y - b, z - c)
const courses = routes.filter((route) => route.points.length > 1)

test('three timed courses, clear gate centres and flat, unobstructed strips', () => {
  assert.equal(courses.length, 3)
  assert.equal(strips.length, 3)
  assert.ok(obstacles.length > 0)
  for (const [x, z, radius, height] of obstacles) {
    assert.ok(radius > 0 && collision(x, height - 1, z))
    assert.equal(collision(x, 2100, z), false)
  }
  for (const { points, radius } of courses) {
    for (const [x, y, z] of points.slice(1)) {
      assert.ok(y - radius > floorAt(x, z))
      assert.equal(collision(x, y, z), false)
    }
  }
  for (const strip of strips) {
    const [x, z, height] = strip
    for (const offset of [-320, -160, 0, 160, 320]) {
      assert.equal(runway(x, z + offset), strip)
      assert.ok(Math.abs(floorAt(x, z + offset) - height) < 1e-6)
      assert.equal(collision(x, height + 1.55, z + offset), false)
    }
    assert.equal(runway(x + 50, z), undefined)
  }
})

for (const course of courses) {
  test(`${course.name} autopilot clears all ${course.points.length - 1} gates in order`, () => {
    const { s, tick } = launch(course.name, true)
    assert.equal(s.gate, 1)
    let ticks = 0
    while (s.phase === 'fly' && ticks < 180 / stepTime) {
      const target = s.gate
      tick(0, 0, 0, false)
      ticks++
      if (s.gate !== target) {
        assert.equal(s.gate, target + 1)
        assert.ok(
          distance(s.fly, course.points[target]) <= course.radius,
          `Gate ${target} outside radius`,
        )
      }
    }
    assert.equal(s.phase, 'finish', `${s.reason || 'Timed out'} at gate ${s.gate}`)
    assert.equal(s.gate, course.points.length)
    assert.ok(Math.abs(s.elapsed - ticks * stepTime) < 1e-8)
    assert.equal(s.assisted, true)
    assert.equal(s.landings, 0)
  })
}

test('crossing the second ring after flying above the first earns no credit', () => {
  const game = launch('Sunbreak Bay')
  const { s } = game
  fly(game, 3.8, 0.6)
  fly(game, 3.6)
  fly(game, 3.2, -0.6)
  // The ring is angled along the line from its preceding to its following gate.
  const [, first, second, third] = s.route.points
  const side = () =>
    (s.fly.x - second[0]) * (third[0] - first[0]) + (s.fly.z - second[2]) * (third[2] - first[2])
  assert.ok(side() < 0)
  for (let i = 0; i < 5 / stepTime && side() < 0; i++) game.tick(0, 0, 0, false)
  assert.equal(s.phase, 'fly')
  assert.ok(distance(s.fly, second) < s.route.radius)
  assert.ok(side() >= 0)
  assert.equal(s.gate, 1)
  assert.equal(s.missed, true)
})

test('a crash stops time, retry restores the previous gate with a four-second penalty', () => {
  const game = launch('Sunbreak Bay')
  const { s } = game
  fly(game, 9)
  assert.equal(s.gate, 2)
  fly(game, 10, -1)
  assert.equal(s.phase, 'crash')
  const time = s.elapsed
  game.tick(1, 1, 1, true)
  assert.equal(s.elapsed, time)
  game.recover()
  assert.equal(s.phase, 'fly')
  assert.equal(s.elapsed, time + 4)
  assert.equal(s.gate, 2)
  assert.equal(s.missed, false)
  assert.deepEqual(position(s.fly), s.route.points[1])
  s.guide = s.assisted = true
  fly(game, 180)
  assert.equal(s.phase, 'finish')
  assert.equal(s.gate, s.route.points.length)
})

test('free flight passes through the race area without scoring or finishing', () => {
  const game = launch('Free flight')
  const { s } = game
  fly(game, 20)
  assert.equal(s.phase, 'fly')
  assert.equal(s.gate, 1)
  assert.equal(s.missed, false)
  assert.equal(s.route.points.length, 1)
  assert.ok(s.fly.z > 1100 && s.path.length > 1)
  assert.equal(s.fly.y, s.route.points[0][1])
  s.phase = 'pause'
  const before = { ...s.fly }
  game.tick(1, 1, -1, true)
  assert.deepEqual(s.fly, before)
})

test('free flight collects the first star, remembers it on reset and unlocks Aurora on the last', () => {
  const game = launch('Free flight')
  const { s } = game
  for (const [x, y, z] of stars) {
    assert.ok(y - floorAt(x, z) > 44)
    assert.ok(!collision(x, y, z))
  }
  fly(game, 10)
  assert.equal(s.stars, 1)
  game.reset(3)
  assert.equal(s.stars, 1)
  s.stars = allStars ^ 1
  game.start()
  fly(game, 10)
  assert.equal(s.stars, allStars)
  assert.equal(s.paint, 3)
  assert.equal(s.phase, 'fly')
})

test('timer rounds across minute boundaries without showing 60.00 seconds', () => {
  assert.equal(clock(59.999), '1:00.00')
  assert.equal(clock(65.129), '1:05.13')
})

test('North Field starts parked, rotates into flight and clears the runway', () => {
  const game = launch('North Field')
  const { s } = game
  assert.ok(s.ground && !s.airborne)
  assert.equal(s.fly.speed, 0)
  const initialY = s.fly.y
  fly(game, 4, 1)
  assert.ok(s.ground && s.fly.speed > 0)
  assert.equal(s.fly.y, initialY)
  fly(game, 2, 1)
  assert.ok(!s.ground && s.airborne)
  assert.ok(s.fly.speed >= 34 && s.fly.y > initialY)
  fly(game, 10)
  assert.equal(s.phase, 'fly')
  assert.equal(runway(s.fly.x, s.fly.z), undefined)
  assert.equal(s.landings, 0)
})

test('Final approach touches down once, then autopilot brakes to a stop on the strip', () => {
  const game = launch('Final approach', true)
  const { s } = game
  assert.ok(s.airborne && !s.ground)
  for (let i = 0; i < 45 / stepTime && !s.ground && s.phase === 'fly'; i++) game.tick(0, 0, 0, false)
  assert.equal(s.phase, 'fly', s.reason)
  assert.ok(s.ground && s.airborne)
  assert.equal(s.landings, 1)
  const strip = runway(s.fly.x, s.fly.z)
  assert.ok(strip)
  assert.equal(s.fly.y, strip[2] + 1.55)
  assert.equal(s.fly.vy, 0)
  assert.ok(s.fly.speed > 30 && s.fly.speed < 50)
  const contactZ = s.fly.z
  fly(game, 6)
  assert.equal(s.phase, 'finish', s.reason)
  assert.ok(s.fly.speed < 0.1 && s.fly.z > contactZ)
  assert.equal(s.landings, 1)
  assert.equal(runway(s.fly.x, s.fly.z), strip)
})
