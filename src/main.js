import { scene } from './scene.js'
import { fitGame } from './viewport.js'
import { gamepad } from './pad.js'
import { routes, stars, allStars } from './world.js'
import { sim, clock, stepTime } from './game.js'
import { hud, drawMap } from './hud.js'
import { max, min, clamp } from './math.js'

const el = (id) => document.getElementById(id)
const root = el('root')
const icons = {
  prev: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  close: 'M5 5l14 14m0-14L5 19',
  light:
    'M16.5 12a4.5 4.5 0 1 1-9 0 4.5 4.5 0 0 1 9 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  paint: 'M4 13L15 2l6 6-11 11-7 2zm9-9 6 6M5 13l6 6m-2-2-5 4',
  view: 'M3 7h4l2-3h6l2 3h4v13H3zm13 6a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2l-2 2v1m0 3v.2',
  options: 'M4 6h16M4 12h16M4 18h16',
  pause: 'M8 5v14M16 5v14',
  fly: 'M3 12l18-9-7 18-3-7zm8 2L21 3',
  map: 'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zm7-3v17m6-14v17',
  reset: 'M4 4v6h6M4 10a8.6 8.6 0 1 1 .6 6',
  full: 'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  down: 'M12 2v13m-5-5 5 5 5-5M4 16v5h16v-5',
  guide: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 16l2-6 6-2-2 6z',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  flag: 'M5 22V3h13l-2 5 2 5H5',
}
const icon = (id) =>
  '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="' +
  (id === 'pause' ? 4 : 2) +
  '" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
  icons[id] +
  '"/></svg>'
const btn = (a, label, img = a, cls = 'round') =>
  '<button type="button" class="' +
  cls +
  '" data-act="' +
  a +
  '" aria-label="' +
  label +
  '" title="' +
  label +
  '">' +
  (img ? icon(img) : '') +
  (cls.includes('txt') ? label : '') +
  '</button>'
root.innerHTML = `
 <canvas id="back"></canvas><canvas id="view" aria-label="Bytewing 3D flight"></canvas><canvas id="hud"></canvas>
 <div id="drag" aria-hidden="true"></div>
 <div class="brand"><svg viewBox="0 0 66 40" aria-hidden="true"><path d="M0 4h39l5 8H8zM13 16h26l-4 7H20zm13 11h7l-4 7z" fill="#fffdf3"/><path d="M44 4h22L38 37h-8l13-21H32z" fill="#ffd035"/></svg><h1>Bytewing</h1></div>
 <div class="tools">${btn('light', 'Change sky (L)')}${btn('paint', 'Change paint (V)')}${btn('view', 'Change camera (C)')}${btn('help', 'How to fly (H)')}${btn('options', 'Menu (Esc)')}${btn('pause', 'Pause (Esc)')}</div>
 <div id="flash" role="status"></div>
 <section id="launch">
   <div class="selector">${btn('prev', 'Previous flight')}
    <button id="course" data-act="map" title="Course map (M)"><strong id="courseName"></strong><small id="meta"></small></button>
    ${btn('next', 'Next flight')}
   </div>
   <div class="launchRow">
   ${btn('start', 'Fly now', 'fly', 'txt primary')}${btn('guide', 'Autopilot', 'guide', 'txt glass')}
   </div>
   <div id="best"></div>
 </section>
 <div id="timing"><span id="racing"></span><b id="timer"></b></div>
 <div id="air">
   <div class="progress" id="progress"></div>
   <div id="power"><button data-act="minus" aria-label="Reduce throttle">${icon('minus')}</button>
   <label>Throttle <output id="pc"></output><input id="throttle" aria-label="Throttle" type="range" min="0" max="100"></label>
   <button data-act="plus" aria-label="Increase throttle">${icon('plus')}</button>
   <button id="brake">Brake</button></div>
   <div id="stick" aria-label="Drag to steer"><i></i><div id="knob"></div></div>
   <button id="manual" data-act="manual">Take control</button>
   <button id="recover" data-act="recover">Retry gate +4s</button>
 </div>
 <dialog id="panel" aria-labelledby="dialogTitle"></dialog>
`
const html = el('panel')
// Older mobile WebViews lack native modal dialogs.
if (!html.showModal) {
  html.classList.add('sheet')
  html.showModal = () => {
    html.open = true
    html.setAttribute('open', '')
  }
  html.close = () => {
    html.open = false
    html.removeAttribute('open')
  }
}
let game
try {
  game = sim(Uint8Array.from(atob(FLIGHT), (x) => x.charCodeAt(0)))
} catch {
  root.innerHTML =
    '<section class="error"><h1>Bytewing</h1><p>This flight simulator needs WebAssembly. Open this file in a current browser with WebAssembly enabled.</p></section>'
}
if (game) run()

function run() {
  const { s, reset, start, recover, tick, notify } = game
  const world = scene(el('back'), el('view'))
  const touch = matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints > 0
  s.touch = touch
  const screenScale = fitGame(root)
  root.classList.toggle('touch', touch)
  const $ = (n) => root.querySelector('[data-act="' + n + '"]')
  const get = (k, d = 0) => {
    try {
      return Number(localStorage.getItem('bw1.' + k)) || d
    } catch {
      return d
    }
  }
  const store = (k, v) => {
    try {
      localStorage.setItem('bw1.' + k, v)
    } catch {}
  }
  const poll = gamepad()
  let found = (s.stars = get('stars') & allStars)
  const paints = ['Marigold', 'Tangerine', 'Lagoon', 'Aurora']
  s.paint = Math.floor(clamp(get('paint'), 0, s.stars === allStars ? 3 : 2))
  s.light = Math.floor(clamp(get('light'), 0, 2))
  const starCount = () =>
    stars.filter((_, i) => s.stars & (1 << i)).length + ' / ' + stars.length + ' stars'
  let w,
    h,
    quality = 1,
    frames = 0,
    frameTime = 0,
    flashtime = 0,
    mode = '',
    lastGate = 0,
    dirty = true,
    acc = 0,
    last = 0,
    t = 0,
    lastDraw = 0
  let keys = new Set(),
    braking = false,
    pointer = null,
    stickX = 0,
    stickY = 0
  const course = () => s.route.points.length > 1
  const guided = () => course() || s.index === 5
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const controls = ['Chase', 'Cockpit', 'Wide chase']
  const recordKey = () => 'best' + s.index
  const best = () => get(recordKey())
  function resize() {
    w = max(1, root.clientWidth)
    h = max(1, root.clientHeight)
    const d = min(devicePixelRatio || 1, 2),
      limit = world.webgl ? quality * min(d, Math.sqrt(2300000 / (w * h))) : min(1, 740 / max(w, h))

    for (const name of ['back', 'view', 'hud']) {
      const e = el(name),
        k = name === 'hud' ? d : limit
      const nx = max(1, Math.round(k * w)),
        ny = max(1, Math.round(k * h))
      if (e.width !== nx) e.width = nx
      if (e.height !== ny) e.height = ny
    }
    dirty = true
  }
  addEventListener('resize', resize)
  resize()
  function flash(str) {
    el('flash').textContent = str
    flashtime = performance.now() + 1550
  }
  function clearKeys() {
    keys.clear()
    braking = false
    stickX = stickY = 0
    pointer = null
    el('knob').style.transform = 'none'
    el('brake').classList.remove('held')
  }
  function sync() {
    root.dataset.phase = s.phase
    root.classList.toggle('guided', s.guide)
    el('courseName').textContent = s.route.name
    el('meta').textContent = course()
      ? s.route.level + ' · ' + (s.route.points.length - 1) + ' gates'
      : s.index === 3
        ? starCount()
        : s.route.level
    el('best').textContent =
      course() && best()
        ? 'Best ' + clock(best())
        : touch
          ? 'Menu · Controls'
          : 'Enter to fly  ·  H for controls'
    $('guide').hidden = !guided()
    el('progress').innerHTML = s.route.points
      .slice(1)
      .map(() => '<i></i>')
      .join('')
    lastGate = 0
    dirty = true
  }
  function modal(title, content, foot = '', sub = s.route.name) {
    html.innerHTML =
      '<header><div><small>' +
      sub +
      '</small><h2 id="dialogTitle">' +
      title +
      '</h2></div>' +
      btn('close', 'Close') +
      '</header>' +
      content +
      '<footer>' +
      foot +
      '</footer>'
    if (!html.open) html.showModal()
    html.scrollTop = 0
  }
  const row = (action, label, img, primary = false) =>
    btn(action, label, img, 'txt ' + (primary ? 'primary' : 'secondary'))
  function open(modeName) {
    if (s.phase === 'fly') s.phase = 'pause'
    mode = modeName
    clearKeys()
    sync()
    const home = s.phase === 'ready'
    const resume = row('resume', home ? 'Back to flights' : 'Resume', 'fly', true)
    const back = row('options', 'Menu', 'options')
    if (mode === 'map') {
      modal(
        'Flight chart',
        '<canvas id="chart"></canvas><p>Your plane is red. White strips mark the three runways.' +
          (course()
            ? ' Follow the gold course in order.'
            : s.index === 3
              ? ' Gold stars show the altitude to fly. Green checks mark stars you collected.'
              : '') +
          '</p>',
        resume + back,
      )
      drawMap(el('chart'), s)
    } else if (mode === 'help') {
      modal(
        'How to fly',
        `<div class="help">
     <p>Steer through the gold rings in order. Release the controls to level off. Hold a bank to turn.</p>
     <p><b>Touch or mouse</b> Drag on the launch screen to look around. In flight, drag up to climb, down to dive, left or right to bank. Use the throttle and brake on screen.</p>
     <dl><dt>Climb / dive</dt><dd>↑ ↓ · W S</dd>
     <dt>Bank or taxi</dt><dd>← → · A D</dd>
     <dt>Power down / up</dt><dd>Q E · − +</dd>
     <dt>Brake</dt><dd>Space</dd>
     <dt>Camera / map</dt><dd>C · M</dd>
     <dt>Sky / paint</dt><dd>L · V</dd>
     <dt>Restart / pause</dt><dd>R · P</dd></dl>
     <p><b>Gamepad</b> Steer with the left stick. LT and RT change power. A starts or brakes, Y changes camera, X toggles autopilot and Start pauses.</p>
     <p><b>Free flight</b> Find the six stars in any order to unlock Aurora paint. The compass points to the closest star. Open the map for altitudes.</p>
     <p><b>Takeoff</b> Hold climb at full power. Release once you clear the coast. Keep above 25 m/s and add power in steep turns.</p>
     <p><b>Landing</b> Line up with a runway. Approach at 35–45 m/s, level the wings and descend more slowly than 6 m/s. Brake after touchdown.</p>
     <p><b>Autopilot</b> Watch a whole course or landing. Take over at any moment. Only manual flights set records.</p>
     </div>`,
        resume + back,
        'Flight school',
      )
    } else if (mode === 'end') {
      const won = s.phase === 'finish'
      let info = course()
        ? Math.min(s.gate - 1, s.route.points.length - 1) +
          ' / ' +
          (s.route.points.length - 1) +
          ' gates'
        : s.landings + ' landings'
      modal(
        s.reason,
        '<div class="summary"><b>' +
          clock(s.elapsed) +
          '</b><p>' +
          info +
          (s.assisted ? ' · Autopilot used' : s.record ? ' · Personal best' : '') +
          '</p></div>',
        (!won && course() ? row('recover', 'Retry gate +4s', 'reset', true) : '') +
          row('restart', 'Fly again', 'fly', won || !course()) +
          row('home', 'Flights', 'options'),
      )
    } else {
      let full = document.fullscreenEnabled
        ? row('full', document.fullscreenElement ? 'Exit full screen' : 'Full screen', 'full')
        : ''
      modal(
        home ? 'Flight menu' : 'Paused',
        '<div class="menu">' +
          row('map', 'Flight chart', 'map') +
          row('help', 'Controls', 'help') +
          row('light', ['Daylight', 'Sunset', 'Twilight'][s.light], 'light') +
          row('view', controls[s.view], 'view') +
          row('paint', paints[s.paint], 'paint') +
          full +
          (!home && guided() ? row('switch', s.guide ? 'Fly manually' : 'Autopilot', 'guide') : '') +
          (!home ? row('restart', 'Restart', 'reset') : '') +
          '</div><div class="about"><a download="Bytewing.html" href="' +
          (location.protocol === 'file:' ? '#' : './index.html') +
          '">' +
          icon('down') +
          'Save offline</a><a href="https://github.com/jamesarslan/bytewing" target="_blank" rel="noopener noreferrer">Source code ↗</a></div>' +
          '<small>Bytewing · James Arslan · ' +
          (world.webgl ? 'WebGL' : 'Software 3D') +
          ' + WebAssembly</small>',
        resume + (!home ? row('home', 'Flights', 'options') : ''),
      )
    }
  }
  function close() {
    html.close()
    mode = ''
    clearKeys()
    if (s.phase === 'pause') s.phase = 'fly'
    else if (s.phase === 'finish' || s.phase === 'crash') reset(s.index)
    last = performance.now()
    sync()
  }
  function manual() {
    s.guide = false
    notify('You have control', 1.25)
    sync()
  }
  function act(id) {
    if (id === 'prev' || id === 'next') {
      reset((s.index + (id === 'prev' ? -1 : 1) + routes.length) % routes.length)
    } else if (['start', 'guide', 'restart'].includes(id)) {
      if (html.open) html.close()
      mode = ''
      clearKeys()
      if (id === 'restart') {
        const view = s.view
        reset(s.index)
        s.view = view
      }
      s.guide = s.assisted = id === 'guide'
      s.orbit = 0
      acc = 0
      last = performance.now()
      start()
    } else if (id === 'switch') {
      s.guide = !s.guide
      s.assisted = true
      close()
    } else if (id === 'manual') {
      manual()
    } else if (id === 'recover') {
      html.close()
      mode = ''
      clearKeys()
      recover()
    } else if (id === 'home') {
      html.close()
      mode = ''
      clearKeys()
      reset(s.index)
    } else if (id === 'resume' || id === 'close') {
      close()
    } else if (id === 'full') {
      const req = document.fullscreenElement
        ? document.exitFullscreen()
        : document.documentElement.requestFullscreen()
      req
        .then(() => {
          if (html.open) open('options')
        })
        .catch(() => {})
    } else if (id === 'light' || id === 'paint' || id === 'view') {
      s[id] = (s[id] + 1) % (id === 'paint' && s.stars === allStars ? 4 : 3)
      if (id !== 'view') store(id, s[id])
      if (mode) open('options')
      else flash({ view: controls, light: ['Daylight', 'Sunset', 'Twilight'], paint: paints }[id][s[id]])
    } else if (id === 'plus' || id === 'minus') {
      s.throttle = clamp(s.throttle + (id === 'plus' ? 0.1 : -0.1))
    } else return open(id)
    sync()
  }
  html.addEventListener('cancel', (e) => {
    e.preventDefault()
    close()
  })
  // A second finger can change power while the first one holds the stick.
  // Multi-touch gestures don't consistently synthesize click events.
  for (const id of ['plus', 'minus']) {
    $(id).onpointerdown = (e) => {
      if (e.button === 0) act(id)
    }
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]')
    if (!b) return
    if (e.detail) {
      b.blur()
      if (b.dataset.act === 'plus' || b.dataset.act === 'minus') return
    }
    act(b.dataset.act)
  })
  function pause() {
    if (s.phase === 'fly') open('pause')
    clearKeys()
  }
  addEventListener('blur', pause)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
    last = 0
  })
  const steering = [
    'ArrowUp',
    'ArrowDown',
    'ArrowLeft',
    'ArrowRight',
    'KeyW',
    'KeyS',
    'KeyA',
    'KeyD',
    'KeyE',
    'KeyQ',
    'Minus',
    'Equal',
    'Space',
  ]
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    const c = e.code
    if (html.open) {
      if (c === 'Escape') {
        e.preventDefault()
        close()
      } else if (c === 'KeyP' && s.phase === 'pause') close()
      else if (c === 'KeyR' && s.phase !== 'ready') act('restart')
      else if ((c === 'KeyM' && mode === 'map') || (c === 'KeyH' && mode === 'help')) close()
      else if (
        c === 'Enter' &&
        mode === 'end' &&
        document.activeElement === html.querySelector('button')
      )
        act('restart')
      return
    }
    if (
      (c === 'Space' || c === 'Enter') &&
      e.target.tagName === 'BUTTON' &&
      !(c === 'Space' && e.target.id === 'brake')
    )
      return
    if (c === 'Tab') return
    if (e.target.tagName === 'INPUT' && c.startsWith('Arrow')) return
    if (steering.includes(c) || c === 'Enter' || c === 'Escape') e.preventDefault()
    if (e.repeat) return
    const a = {
      KeyP: 'pause',
      Escape: 'options',
      KeyC: 'view',
      KeyL: 'light',
      KeyV: 'paint',
      KeyH: 'help',
      KeyM: 'map',
      KeyR: 'restart',
      KeyF: 'full',
    }[c]
    if (a) {
      if (a !== 'full' || document.fullscreenEnabled) act(a)
      return
    }
    if (s.phase === 'ready') {
      if (c === 'Enter' || c === 'Space') act('start')
      else if (c === 'ArrowLeft' || c === 'ArrowRight') act(c === 'ArrowLeft' ? 'prev' : 'next')
      else if (c === 'KeyG' && guided()) act('guide')
      return
    }
    if (s.phase !== 'fly') return
    if (steering.includes(c)) {
      if (s.guide) manual()
      keys.add(c)
    }
  })
  addEventListener('keyup', (e) => keys.delete(e.code))
  const throttle = el('throttle'),
    brake = el('brake'),
    stick = el('stick')
  throttle.oninput = () => {
    s.throttle = Number(throttle.value) * 0.01
  }
  throttle.onchange = () => throttle.blur()
  brake.onpointerdown = (e) => {
    braking = true
    brake.setPointerCapture(e.pointerId)
    brake.classList.add('held')
  }
  brake.onlostpointercapture = () => {
    braking = false
    brake.classList.remove('held')
  }
  for (const area of [stick, el('drag')]) {
    area.onpointerdown = (e) => {
      if (pointer || e.button !== 0) return
      if (s.phase === 'ready') {
        pointer = { id: e.pointerId, x: e.clientX, azimuth: s.orbit }
        area.setPointerCapture(e.pointerId)
        return
      }
      if (s.phase !== 'fly') return
      if (s.guide) manual()
      const box = stick.getBoundingClientRect()
      const fixed = area === stick
      pointer = {
        id: e.pointerId,
        x: fixed ? box.x + box.width / 2 : e.clientX,
        y: fixed ? box.y + box.height / 2 : e.clientY,
        r: fixed ? box.width * 0.36 : 75 * screenScale(),
      }
      area.setPointerCapture(e.pointerId)
      move(e)
    }
    function move(e) {
      if (!pointer || e.pointerId !== pointer.id) return
      if (pointer.azimuth !== undefined) {
        s.orbit = pointer.azimuth - ((e.clientX - pointer.x) * Math.PI * 2) / (min(820, w) * screenScale())
        dirty = true
        return
      }
      stickX = clamp((e.clientX - pointer.x) / pointer.r, -1, 1)
      stickY = clamp((pointer.y - e.clientY) / pointer.r, -1, 1)
      const k = 32 / max(1, Math.hypot(stickX, stickY))
      el('knob').style.transform = 'translate(' + stickX * k + 'px,' + -stickY * k + 'px)'
    }
    area.onpointermove = move
    area.onlostpointercapture = () => {
      pointer = null
      stickX = stickY = 0
      el('knob').style.transform = 'none'
    }
  }
  function step(delta, [gx, gy, gp, gb]) {
    const held = (...codes) => Number(codes.some((c) => keys.has(c)))
    const ctl = [
      held('ArrowRight', 'KeyD') - held('ArrowLeft', 'KeyA') || stickX || gx,
      held('ArrowUp', 'KeyW') - held('ArrowDown', 'KeyS') || stickY || gy,
      held('KeyE', 'Equal') - held('KeyQ', 'Minus') || gp,
      braking || keys.has('Space') || gb,
    ]
    acc += delta
    while (acc >= stepTime) {
      tick(...ctl)
      acc -= stepTime
      if (s.phase !== 'fly') {
        if (s.phase === 'finish' && course() && !s.assisted && (!best() || s.elapsed < best())) {
          s.record = true
          store(recordKey(), s.elapsed)
        }
        open('end')
        break
      }
    }
  }
  function status() {
    const i = s.gate,
      n = s.route.points.length - 1
    const pct = Math.round(s.throttle * 100)
    if (lastGate !== i || found !== s.stars) {
      if (found !== s.stars) {
        found = s.stars
        store('stars', found)
        if (found === allStars) store('paint', s.paint)
      }
      el('racing').textContent = s.guide
        ? 'Autopilot'
        : n
          ? 'Gate ' + i + ' / ' + n
          : s.index === 3
            ? starCount()
            : s.route.name
      for (const [j, pip] of Array.from(el('progress').children).entries())
        pip.className = j + 1 < i ? 'done' : j + 1 === i ? 'next' : ''
      lastGate = i
    }
    el('timer').textContent = clock(s.elapsed)
    if (el('pc').textContent !== pct + '%') el('pc').textContent = pct + '%'
    if (document.activeElement !== throttle && throttle.valueAsNumber !== pct) throttle.value = pct
    if (el('recover').hidden === s.missed) el('recover').hidden = !s.missed
  }
  function frame(now) {
    requestAnimationFrame(frame)
    if (document.hidden) return
    if (flashtime && now > flashtime) {
      el('flash').textContent = ''
      flashtime = 0
    }
    const pad = document.hasFocus() ? poll(s, mode, act) : [0, 0, 0, false]
    const playing = s.phase === 'fly',
      dt = last ? clamp((now - last) / 1000, 0, 0.12) : 0
    last = now
    if (playing) {
      step(dt, pad)
      // Only scale the world. The instruments and touch targets stay crisp.
      if (world.webgl) {
        frameTime += dt
        if (++frames === 60) {
          const q =
            frameTime > 2.25
              ? max(0.6, quality - 0.2)
              : frameTime < 1.17
                ? min(1, quality + 0.1)
                : quality
          if (quality !== q) {
            quality = q
            resize()
          }
          frames = frameTime = 0
        }
      }
    }
    if (!playing && s.phase !== 'ready' && !dirty) return
    if (!playing && !dirty && now - lastDraw < 31) return
    if (!playing && reduce.matches && !dirty) return
    dirty = false
    lastDraw = now
    t += playing ? dt : 0.032
    const camera = world.draw(s, t, w, h)
    hud(el('hud'), s, camera)
    if (playing) status()
  }
  sync()
  requestAnimationFrame(frame)
}
