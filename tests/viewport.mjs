import test from 'node:test'
import assert from 'node:assert/strict'
import { fitGame } from '../src/viewport.js'

function page(t) {
  const view = Object.assign(new EventTarget(), {
    width: 390, height: 844, offsetLeft: 0, offsetTop: 0, scale: 1,
  })
  const win = Object.assign(new EventTarget(), { visualViewport: view })
  globalThis.window = win
  globalThis.document = new EventTarget()
  globalThis.addEventListener = win.addEventListener.bind(win)
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
    delete globalThis.addEventListener
  })
  const root = {
    clientWidth: 390,
    clientHeight: 844,
    style: { setProperty(key, value) { this[key] = value } },
  }
  return { view, root, win }
}

test('a restored pinch keeps the game centered after panning, rotating and zooming out', (t) => {
  const { win, view, root } = page(t)
  const scale = fitGame(root)
  assert.equal(scale(), 1)
  Object.assign(view, { width: 195, height: 422, offsetLeft: 45, offsetTop: 90, scale: 2 })
  win.dispatchEvent(new Event('pageshow'))
  assert.equal(root.style['--fit'], 'translate(-52.5px,-121px) scale(0.5)')
  assert.equal(30 / scale(), 60)
  view.offsetLeft = 100
  view.dispatchEvent(new Event('scroll'))
  assert.equal(root.style['--fit'], 'translate(2.5px,-121px) scale(0.5)')
  Object.assign(root, { clientWidth: 844, clientHeight: 390 })
  Object.assign(view, { width: 422, height: 195, offsetLeft: 0, offsetTop: 0 })
  win.dispatchEvent(new Event('resize'))
  assert.equal(root.style['--fit'], 'translate(-211px,-97.5px) scale(0.5)')
  Object.assign(view, { width: 844, height: 390, scale: 1 })
  view.dispatchEvent(new Event('resize'))
  assert.equal(root.style['--fit'], '')
  assert.equal(scale(), 1)
})

test('block pinch gestures but allow one-finger scrolling and multi-pointer controls', (t) => {
  const { root, win } = page(t)
  delete win.visualViewport
  assert.equal(fitGame(root)(), 1)
  const allowed = (type, n) => {
    const event = new Event(type, { cancelable: true })
    if (n) event.touches = Array(n)
    return document.dispatchEvent(event)
  }
  assert.ok(allowed('touchmove', 1))
  assert.ok(allowed('touchstart', 2))
  assert.ok(allowed('pointermove'))
  assert.ok(!allowed('touchmove', 2))
  assert.ok(!allowed('gesturestart'))
  assert.ok(!allowed('gesturechange'))
})
