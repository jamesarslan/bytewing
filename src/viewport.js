// Each game owns its entire page. Keep one-finger scrolling in the help
// dialog and let simultaneous pointers reach the game controls.
export function fitGame(root) {
  const block = (e) => {
    if (e.cancelable && (!e.touches || e.touches.length > 1)) e.preventDefault()
  }
  for (const type of ['gesturestart', 'gesturechange', 'touchmove'])
    document.addEventListener(type, block, { passive: false })

  // WebKit can restore a pinch after reload or back navigation. The scale
  // is read-only. Center the stage in the visible area and undo the zoom.
  const v = window.visualViewport
  let scale = 1
  function fit() {
    if (!v.width || !v.height) return
    const w = root.clientWidth
    const h = root.clientHeight
    scale = v.scale > 1.001 ? Math.min(v.width / w, v.height / h) : 1
    const x = v.offsetLeft + (v.width - w) / 2
    const y = v.offsetTop + (v.height - h) / 2
    root.style.setProperty('--fit', scale === 1 ? '' : `translate(${x}px,${y}px) scale(${scale})`)
  }
  if (v) {
    v.addEventListener('resize', fit)
    v.addEventListener('scroll', fit)
    addEventListener('resize', fit)
    addEventListener('pageshow', fit)
    fit()
  }

  // Convert pointer deltas in viewport pixels to game pixels.
  return () => scale
}
