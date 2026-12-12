import { rgb, mix, clamp, abs, min, max, sqrt } from './math.js'

// Flat colored triangles. The fixed landscape lives in one immutable buffer.
export function mesh() {
  let a = new Float32Array(18 * 2048),
    n = 0
  function tri(color, p, q, r, c2, c3) {
    if (n + 18 > a.length) {
      const b = new Float32Array(a.length * 2)
      b.set(a)
      a = b
    }
    const base = rgb(color)
    for (const v of [p, q, r]) {
      const c = c2 ? (v === q ? c2 : v === r ? c3 : base) : base
      a[n++] = v[0]
      a[n++] = v[1]
      a[n++] = v[2]
      a[n++] = c[0]
      a[n++] = c[1]
      a[n++] = c[2]
    }
  }
  return { tri, reset: () => (n = 0), data: () => a.subarray(0, n) }
}

const vertex = `
attribute vec3 p,col;
uniform vec3 eye,right,up,forward,fog,tone;
uniform vec3 scale;
uniform float time;
varying vec3 color;
varying vec4 seaData;
void main(){
 vec3 v=p-eye;
 float z=dot(v,forward);
 gl_Position=vec4(dot(v,right)*scale.x,dot(v,up)*scale.y+scale.z*z,z*1.000019-0.18,z);
 float far=smoothstep(1400.,6300.,length(v.xz));
 seaData=vec4(0.);
 vec3 c=col;
 if(c.r<0.){
   float sea=clamp(1.-col.g*.024,0.,1.);
   seaData=vec4(p.xz,v.xz);
   c=mix(vec3(.032,.39,.61),vec3(.082,.83,.78),sea);
 }
 c=c*tone+vec3(.012,.017,.024)*(1.-tone.g);
 float mist=clamp(max(0.,z-130.)*.000125,0.,.44);
 color=mix(mix(c,fog*vec3(.51,.81,1.3),mist),fog,far);
}`
const fragment = `precision highp float;
uniform float time;
varying vec3 color;
varying vec4 seaData;
void main(){
 vec3 c=color;
 if(dot(seaData.zw,seaData.zw)>.01){
    vec2 p=seaData.xy;
    float dist=length(seaData.zw);
    float wave=sin(p.y*.59+.8*sin(p.x*.22+p.y*.23)+time*1.1)
              *sin(.17*p.x+.32*p.y+time*.72);
    float glint=smoothstep(.88,.96,wave);
    float reflection=max(0.,dot(normalize(seaData.zw),vec2(-.371,.928)));
    reflection=pow(reflection,30.);
    float k=1.-smoothstep(180.,850.,dist);
    c+=c.g*vec3(.75,.78,.62)*(glint*.49+(.84*glint+.23)*reflection+wave*.082)*k;
 }
 gl_FragColor=vec4(c,1.);
}`

function gpu(gl, terrain) {
  const program = gl.createProgram()
  for (const [type, src] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, src)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const p = gl.getAttribLocation(program, 'p'),
    c = gl.getAttribLocation(program, 'col')
  const loc = Object.fromEntries(
    ['eye', 'right', 'up', 'forward', 'scale', 'fog', 'tone', 'time'].map((k) => [
      k,
      gl.getUniformLocation(program, k),
    ]),
  )
  gl.enableVertexAttribArray(p)
  gl.enableVertexAttribArray(c)
  gl.enable(gl.DEPTH_TEST)
  gl.depthFunc(gl.LEQUAL)
  const fixed = gl.createBuffer(),
    stream = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, fixed)
  gl.bufferData(gl.ARRAY_BUFFER, terrain, gl.STATIC_DRAW)
  function draw(buffer, data) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    if (buffer === stream) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW)
    gl.vertexAttribPointer(p, 3, gl.FLOAT, false, 24, 0)
    gl.vertexAttribPointer(c, 3, gl.FLOAT, false, 24, 12)
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 6)
  }
  return (frame, dynamic, plane) => {
    const { pos, r, u, d, cx, cy, f, h, fog, tone } = frame
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(loc.time, frame.time)
    gl.uniform3fv(loc.eye, pos)
    gl.uniform3fv(loc.right, r)
    gl.uniform3fv(loc.up, u)
    gl.uniform3fv(loc.forward, d)
    gl.uniform3f(loc.scale, f / cx, (2 * f) / h, 1 - (2 * cy) / h)
    gl.uniform3fv(loc.fog, fog)
    gl.uniform3fv(loc.tone, tone)
    draw(fixed, terrain)
    draw(stream, dynamic)
    if (plane.length) draw(stream, plane)
  }
}

// The CPU path uses the same camera and geometry. Group static triangles once
// so most of the island chain can be rejected without projecting its vertices.
function software(canvas, terrain) {
  const ctx = canvas.getContext('2d')
  const tiles = new Map()
  for (let i = 0; i < terrain.length; i += 18) {
    const x = Math.round(terrain[i] / 352) * 352,
      z = Math.round(terrain[i + 2] / 352) * 352
    const key = x * 1024 + z
    let tile = tiles.get(key)
    if (!tile) {
      tile = { x, y: terrain[i + 1], z, radius: 0, indices: [] }
      tiles.set(key, tile)
    }
    for (let j = i; j < i + 18; j += 6) {
      const dx = terrain[j] - x,
        dy = terrain[j + 1] - tile.y,
        dz = terrain[j + 2] - z
      tile.radius = max(tile.radius, dx * dx + dy * dy + dz * dz)
    }
    tile.indices.push(i)
  }
  for (const tile of tiles.values()) tile.radius = sqrt(tile.radius)

  let width, height, image, pixels, depth
  let closePixels = new Uint32Array(0),
    closeDepth = new Float32Array(0)
  const X = new Float64Array(7),
    Y = new Float64Array(7),
    Z = new Float64Array(7)
  const T = new Float64Array(7) // Water shallowness, interpolated as T/Z.
  let waterRed, waterGreen, waterBlue
  const near = 0.09
  const { ceil } = Math

  // Two edges per scanline. Reciprocal depth, unlike camera-space depth, is
  // affine after projection. A half-open fill rule shares edges without gaps.
  function raster(a, b, c, color, sea) {
    let temp
    if (Y[a] > Y[b]) {
      temp = a
      a = b
      b = temp
    }
    if (Y[b] > Y[c]) {
      temp = b
      b = c
      c = temp
    }
    if (Y[a] > Y[b]) {
      temp = a
      a = b
      b = temp
    }
    const first = max(0, ceil(Y[a])),
      last = min(height, ceil(Y[c]))
    if (first >= last || max(X[a], X[b], X[c]) < 0 || min(X[a], X[b], X[c]) >= width) return

    const dy = Y[c] - Y[a],
      dx = (X[c] - X[a]) / dy,
      dz = (Z[c] - Z[a]) / dy
    const across = X[b] - X[a] - (Y[b] - Y[a]) * dx
    if (!across) return
    const gradient = (Z[b] - Z[a] - (Y[b] - Y[a]) * dz) / across
    const dty = sea ? (T[c] - T[a]) / dy : 0
    const dtx = sea ? (T[b] - T[a] - (Y[b] - Y[a]) * dty) / across : 0
    const top = Y[b] === Y[a] ? 0 : (X[b] - X[a]) / (Y[b] - Y[a])
    const lower = Y[b] === Y[c] ? 0 : (X[c] - X[b]) / (Y[c] - Y[b])
    for (let y = first; y < last; y++) {
      const left = X[a] + (y - Y[a]) * dx
      const right = y < Y[b] ? X[a] + (y - Y[a]) * top : X[b] + (y - Y[b]) * lower
      const start = max(0, ceil(min(left, right)))
      const end = min(width, ceil(max(left, right)))
      let q = Z[a] + (y - Y[a]) * dz + (start - left) * gradient
      let light = sea ? T[a] + (y - Y[a]) * dty + (start - left) * dtx : 0
      for (let index = y * width + start, stop = y * width + end; index < stop; index++) {
        if (q >= depth[index]) {
          if (sea) {
            const s = clamp(light / q)
            pixels[index] =
              color +
              ((s * waterRed) | 0) +
              (((s * waterGreen) | 0) << 8) +
              (((s * waterBlue) | 0) << 16)
          } else pixels[index] = color
          depth[index] = q
        }
        q += gradient
        light += dtx
      }
    }
  }

  // Clip before dividing by Z. At most four corners survive a triangle
  // crossing the camera plane, even when the aircraft is at runway height.
  function clip() {
    let n = 3
    for (let i = 0, j = 2; i < 3; j = i++) {
      const a = Z[i] >= near,
        b = Z[j] >= near
      if (a !== b) {
        const t = (near - Z[i]) / (Z[j] - Z[i])
        X[n] = mix(X[i], X[j], t)
        Y[n] = mix(Y[i], Y[j], t)
        T[n] = mix(T[i], T[j], t)
        Z[n++] = near
      }
      if (a) {
        X[n] = X[i]
        Y[n] = Y[i]
        T[n] = T[i]
        Z[n++] = Z[i]
      }
    }
    return n
  }

  return (frame, dynamic, plane) => {
    if (!canvas.width || !canvas.height) return
    if (width !== canvas.width || height !== canvas.height) {
      width = canvas.width
      height = canvas.height
      image = ctx.createImageData(width, height)
      pixels = new Uint32Array(image.data.buffer)
      depth = new Float32Array(width * height)
    }
    pixels.fill(0)
    depth.fill(0)
    const { pos, r, u, d, cx, cy, f, h, fog, tone } = frame
    let rx = width / (2 * cx),
      ry = height / h
    let ox = width * 0.5 - 0.5,
      oy = cy * ry - 0.5
    const night = 1 - tone[1]

    function draw(a, indices) {
      const end = indices ? indices.length : a.length / 18
      for (let k = 0; k < end; k++) {
        const i = indices ? indices[k] : k * 18
        for (let j = 0, p = i; j < 3; j++, p += 6) {
          const x = a[p] - pos[0],
            y = a[p + 1] - pos[1],
            z = a[p + 2] - pos[2]
          X[j] = (x * r[0] + y * r[1] + z * r[2]) * f * rx
          Y[j] = -(x * u[0] + y * u[1] + z * u[2]) * f * ry
          Z[j] = x * d[0] + y * d[1] + z * d[2]
        }
        if (max(Z[0], Z[1], Z[2]) < near || min(Z[0], Z[1], Z[2]) > 9473) continue
        const z = (Z[0] + Z[1] + Z[2]) / 3
        const water = a[i + 3] < 0
        if (water) {
          T[0] = clamp(1 - a[i + 4] * 0.024)
          T[1] = clamp(1 - a[i + 10] * 0.024)
          T[2] = clamp(1 - a[i + 16] * 0.024)
        }
        const sea = water && (T[1] !== T[0] || T[2] !== T[0])
        const start = min(Z[0], Z[1], Z[2]) < near ? 3 : 0
        const count = start ? clip() : 3
        for (let j = start; j < count; j++) {
          Z[j] = 1 / Z[j]
          if (sea) T[j] *= Z[j]
          X[j] = ox + X[j] * Z[j]
          Y[j] = oy + Y[j] * Z[j]
        }
        // Approximate the GPU's haze at the face centre. Negative red marks
        // sea tiles. The green channel encodes depth at each corner.
        const x = (a[i] + a[i + 6] + a[i + 12]) / 3 - pos[0],
          w = (a[i + 2] + a[i + 8] + a[i + 14]) / 3 - pos[2]
        const t = clamp((sqrt(x * x + w * w) - 1400) / 4900)
        const far = t * t * (3 - 2 * t),
          mist = clamp((z - 130) * 0.000125, 0, 0.44)
        const direct = (1 - mist) * (1 - far),
          haze = mist * (1 - far)
        let R = a[i + 3],
          G = a[i + 4],
          B = a[i + 5]
        if (water) {
          const s = sea ? 0 : T[0]
          R = 0.032 + 0.05 * s
          G = 0.39 + 0.44 * s
          B = 0.61 + 0.17 * s
          if (sea) {
            waterRed = 12.75 * tone[0] * direct
            waterGreen = 112.2 * tone[1] * direct
            waterBlue = 43.35 * tone[2] * direct
          }
        }
        const red = (R * tone[0] + 0.012 * night) * direct + fog[0] * (0.51 * haze + far)
        const green = (G * tone[1] + 0.017 * night) * direct + fog[1] * (0.81 * haze + far)
        const blue = (B * tone[2] + 0.024 * night) * direct + fog[2] * (1.3 * haze + far)
        const color =
          0xff000000 |
          (clamp(red) * 255 + 0.5) |
          ((clamp(green) * 255 + 0.5) << 8) |
          ((clamp(blue) * 255 + 0.5) << 16)
        if (sea) waterBlue = min(waterBlue, 255 - ((color >>> 16) & 255))
        raster(start, start + 1, start + 2, color, sea)
        if (count === 7) raster(3, 5, 6, color, sea)
      }
    }

    const side = cx / f,
      above = cy / f,
      below = (h - cy) / f
    for (const tile of tiles.values()) {
      const x = tile.x - pos[0],
        y = tile.y - pos[1],
        z = tile.z - pos[2]
      const radius = tile.radius,
        q = x * d[0] + y * d[1] + z * d[2]
      if (q + radius < near || q - radius > 9473) continue
      if (abs(x * r[0] + y * r[1] + z * r[2]) > q * side + radius * sqrt(1 + side * side)) continue
      const v = x * u[0] + y * u[1] + z * u[2]
      if (
        v > q * above + radius * sqrt(1 + above * above) ||
        -v > q * below + radius * sqrt(1 + below * below)
      )
        continue
      draw(terrain, tile.indices)
    }
    draw(dynamic)

    // Supersample only the aircraft's screen rectangle. Each of the four
    // samples starts at the terrain depth, so trees and the gates still occlude it.
    function player() {
      let left = width,
        right = 0,
        top = height,
        bottom = 0
      for (let i = 0; i < plane.length; i += 6) {
        const x = plane[i] - pos[0],
          y = plane[i + 1] - pos[1],
          z = plane[i + 2] - pos[2]
        const q = x * d[0] + y * d[1] + z * d[2]
        if (q < near) return draw(plane)
        const px = ox + ((x * r[0] + y * r[1] + z * r[2]) * f * rx) / q
        const py = oy - ((x * u[0] + y * u[1] + z * u[2]) * f * ry) / q
        left = min(left, px)
        right = max(right, px)
        top = min(top, py)
        bottom = max(bottom, py)
      }
      left = max(0, ceil(left - 0.5))
      top = max(0, ceil(top - 0.5))
      const w = min(width, ceil(right + 0.5)) - left,
        h = min(height, ceil(bottom + 0.5)) - top
      if (w <= 0 || h <= 0) return
      const size = 4 * w * h
      if (size > 768000) return draw(plane)
      if (size > closePixels.length) {
        closePixels = new Uint32Array(size * 2)
        closeDepth = new Float32Array(size * 2)
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const src = (top + y) * width + left + x,
            k = y * w * 4 + x * 2,
            j = k + 2 * w
          closeDepth[k] = closeDepth[k + 1] = closeDepth[j] = closeDepth[j + 1] = depth[src]
          closePixels[k] = closePixels[k + 1] = closePixels[j] = closePixels[j + 1] = pixels[src]
        }
      }
      const oldDepth = depth,
        oldPixels = pixels
      pixels = closePixels
      depth = closeDepth
      width = w * 2
      height = h * 2
      rx *= 2
      ry *= 2
      ox = (ox - left) * 2 + 0.5
      oy = (oy - top) * 2 + 0.5
      draw(plane)
      width = canvas.width
      height = canvas.height
      depth = oldDepth
      pixels = oldPixels
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const dst = (top + y) * width + left + x,
            k = y * w * 4 + x * 2,
            j = k + 2 * w
          const a = closePixels[k],
            b = closePixels[k + 1],
            c = closePixels[j],
            d = closePixels[j + 1]
          if (a === b && b === c && c === d) {
            pixels[dst] = a
            continue
          }
          // Sky pixels are transparent, so average only covered sample colours.
          const n = (a >>> 31) + (b >>> 31) + (c >>> 31) + (d >>> 31)
          const red = ((a & 255) + (b & 255) + (c & 255) + (d & 255)) / n
          const green = (((a >> 8) & 255) + ((b >> 8) & 255) + ((c >> 8) & 255) + ((d >> 8) & 255)) / n
          const blue =
            (((a >> 16) & 255) + ((b >> 16) & 255) + ((c >> 16) & 255) + ((d >> 16) & 255)) / n
          pixels[dst] = red | (green << 8) | (blue << 16) | ((n * 63.75 + 0.5) << 24)
        }
      }
    }
    if (plane.length) player()
    ctx.putImageData(image, 0, 0)
  }
}

export function renderer(canvas, ground) {
  const gl = canvas.getContext('webgl', { alpha: true, antialias: true, powerPreference: 'low-power' })
  let draw = gl ? gpu(gl, ground) : software(canvas, ground)
  if (gl) {
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault())
    canvas.addEventListener('webglcontextrestored', () => (draw = gpu(gl, ground)))
  }
  return { webgl: !!gl, draw: (...args) => draw(...args) }
}
