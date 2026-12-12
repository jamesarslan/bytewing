// Standard Gamepad button layout. Keep ownership of the same slot until it
// disconnects, even if a controller appears earlier in the browser's list.
export function gamepad() {
  let slot = -1,
    previous = 0,
    blockBrake = false,
    denied = false
  const idle = [0, 0, 0, false]
  const usable = (p) => p?.mapping === 'standard' && p.connected !== false
  const axis = (v) => (Math.abs(v) > 0.16 ? (v - Math.sign(v) * 0.16) / 0.84 : 0)

  return function poll(s, mode, act) {
    if (denied) return idle
    let pads
    try {
      pads = navigator.getGamepads?.()
    } catch (error) {
      // Avoid a SecurityError every frame in a restricted iframe.
      denied = error.name === 'SecurityError'
    }
    const flying = s.phase === 'fly'
    if (slot < 0 && pads) slot = pads.findIndex(usable)
    const pad = pads?.[slot]
    if (!usable(pad)) {
      if (slot >= 0 && flying && !mode) act('pause')
      slot = -1
      previous = 0
      return idle
    }

    const held = pad.buttons.reduce((bits, b, i) => (b?.pressed ? bits | (1 << i) : bits), 0)
    const down = held & ~previous
    previous = held
    // Holding launch, restart or a menu press must not apply the air brake.
    blockBrake = !!(held & 1) && (blockBrake || !flying || !!mode)
    const start = down & (1 << 9)
    if (mode === 'end') {
      if (down & 3) act(down & 1 ? 'restart' : 'home')
    } else if (mode || s.phase === 'pause') {
      if (start || down & 2) act('resume')
    } else if (s.phase === 'ready' || flying) {
      if (start) act(flying ? 'pause' : 'options')
      else if (!flying && down & 1) act('start')
      else if (!flying && down & (3 << 14)) act(down & (1 << 14) ? 'prev' : 'next')
      else if (down & 4 && (s.route.points.length > 1 || s.index === 5)) act(flying ? 'switch' : 'guide')
      else {
        if (down & 8) act('view')
        if (flying) {
          const right = axis(pad.axes[0])
          const up = axis(-pad.axes[1])
          const delta = (pad.buttons[7]?.value || 0) - (pad.buttons[6]?.value || 0)
          const power = Math.abs(delta) > 0.04 ? delta : 0
          const brake = !!(held & 1) && !blockBrake
          if (s.guide && (right || up || power || brake)) act('manual')
          return [right, up, power, brake]
        }
      }
    }
    return idle
  }
}
