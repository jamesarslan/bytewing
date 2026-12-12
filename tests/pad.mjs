import test from 'node:test'
import assert from 'node:assert/strict'
import { gamepad } from '../src/pad.js'

const idle = [0, 0, 0, false]
const device = () => ({
  mapping: 'standard',
  connected: true,
  axes: [0, 0, 0, 0],
  buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
})

function setup(t, phase = 'ready') {
  const pad = device()
  const devices = [null, pad]
  const original = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
  const browser = { getGamepads: () => devices }
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: browser })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'navigator', original)
    else delete globalThis.navigator
  })

  const s = { phase, guide: false, index: 0, route: { points: [[], []] } }
  const actions = []
  const poll = gamepad()
  const read = (mode = '') => poll(s, mode, (action) => actions.push(action))
  const press = (...indices) =>
    pad.buttons.forEach((b, i) => {
      b.pressed = indices.includes(i)
    })
  return { s, pad, browser, devices, actions, read, press }
}

test('unsupported, denied, disconnected and nonstandard devices are inert', (t) => {
  const { browser, pad, actions, read } = setup(t, 'fly')
  pad.connected = false
  assert.deepEqual(read(), idle)
  pad.connected = true
  pad.mapping = ''
  pad.axes[0] = 1
  assert.deepEqual(read(), idle)
  browser.getGamepads = () => {
    throw new Error('Blocked by permissions policy')
  }
  assert.deepEqual(read(), idle)
  delete browser.getGamepads
  assert.deepEqual(read(), idle)
  assert.deepEqual(actions, [])
})

test('the D-pad, camera and launch are edge-triggered and held launch does not brake', (t) => {
  const { s, actions, press, read } = setup(t)
  for (const button of [14, 15, 3, 0]) {
    press(button)
    assert.deepEqual(read(), idle)
    assert.deepEqual(read(), idle)
  }
  s.phase = 'fly'
  assert.deepEqual(read(), idle)
  press()
  assert.deepEqual(read(), idle)
  press(0)
  assert.deepEqual(read(), [0, 0, 0, true])
  assert.deepEqual(read(), [0, 0, 0, true])
  assert.deepEqual(actions, ['prev', 'next', 'view', 'start'])
})

test('stick drift and trigger noise are ignored, both axes and triggers retain fine control', (t) => {
  const { s, pad, read, actions } = setup(t, 'fly')
  s.guide = true
  pad.axes = [0.15, -0.1]
  pad.buttons[7].value = 0.02
  assert.deepEqual(read(), idle)
  assert.deepEqual(actions, [])
  pad.axes = [0.58, -0.58]
  pad.buttons[7].value = 0.75
  pad.buttons[6].value = 0.25
  const [right, up, power, brake] = read()
  assert.ok(Math.abs(right - 0.5) < 1e-8 && Math.abs(up - 0.5) < 1e-8)
  assert.equal(power, 0.5)
  assert.equal(brake, false)
  assert.deepEqual(actions, ['manual'])
  s.guide = false
  pad.axes = [-1, 1]
  pad.buttons[7].value = 0
  pad.buttons[6].value = 1
  assert.deepEqual(read(), [-1, -1, -1, false])
})

test('X only offers autopilot on supported flights', (t) => {
  const { s, actions, press, read } = setup(t)
  for (const [phase, index] of [
    ['ready', 0],
    ['fly', 2],
    ['ready', 3],
    ['fly', 4],
    ['ready', 5],
  ]) {
    s.phase = phase
    s.index = index
    s.route.points.length = index < 3 ? 2 : 1
    press()
    read()
    press(2)
    read()
    read()
  }
  assert.deepEqual(actions, ['guide', 'switch', 'guide'])
})

test('Start pauses and resumes, B backs out of dialogs, menus suppress all flight axes', (t) => {
  const { s, pad, actions, press, read } = setup(t, 'fly')
  pad.axes = [1, -1]
  press(9)
  assert.deepEqual(read(), idle)
  s.phase = 'pause'
  assert.deepEqual(read('pause'), idle)
  press(0, 2, 3, 14)
  assert.deepEqual(read('pause'), idle)
  press(9)
  assert.deepEqual(read('pause'), idle)
  press(1)
  assert.deepEqual(read('help'), idle)
  assert.deepEqual(actions, ['pause', 'resume', 'resume'])
})

test('A restarts without braking and B returns home on the results screen', (t) => {
  const { s, actions, press, read } = setup(t, 'finish')
  press(0)
  assert.deepEqual(read('end'), idle)
  s.phase = 'fly'
  assert.deepEqual(read(), idle)
  s.phase = 'crash'
  press(1)
  assert.deepEqual(read('end'), idle)
  assert.deepEqual(read('end'), idle)
  assert.deepEqual(actions, ['restart', 'home'])
})

test('a second controller never steals a flight and losing the current one pauses once', (t) => {
  const { devices, actions, read } = setup(t, 'fly')
  assert.deepEqual(read(), idle)
  devices[0] = device()
  devices[0].axes[0] = -1
  assert.deepEqual(read(), idle)
  devices[1] = null
  assert.deepEqual(read(), idle)
  assert.deepEqual(read('pause'), idle)
  assert.deepEqual(actions, ['pause'])
})

test('revoked gamepad permission pauses an active flight without repeatedly polling', (t) => {
  const { browser, actions, read } = setup(t, 'fly')
  read()
  let blockedCalls = 0
  browser.getGamepads = () => {
    blockedCalls++
    throw new DOMException('Denied', 'SecurityError')
  }
  assert.deepEqual(read(), idle)
  assert.deepEqual(read(), idle)
  assert.equal(blockedCalls, 1)
  assert.deepEqual(actions, ['pause'])
})
