// Lark 7. Coordinates are in the aircraft's local frame, looking along +Z.
// Each paint has its own sunlit enamel, shadow colours, trim and pinstripe.
const paints = [
  ['#ffd339', '#ffbe1f', '#ec9318', '#b45b18', '#e83a2f', '#9f2527', '#fff6cf'],
  ['#ff6743', '#ed4827', '#c93223', '#92271e', '#fff2c9', '#e1b481', '#ffdeb0'],
  ['#4cddd0', '#23c5bc', '#119497', '#166474', '#15385a', '#102339', '#fff7dc'],
  ['#bc8aff', '#9862f7', '#7144d2', '#432989', '#72ffdb', '#19a6c4', '#fff4d5'],
]
const ink = '#14243c',
  dark = '#0b172a',
  metal = '#91a5b0',
  ivory = '#fff9e6'
const tau = 2 * Math.PI
const { cos, sin } = Math
const sides = [-1, 1]
const airframes = []

function build(paint) {
  const [sun, body, shade, deep, flash, shadow, trim] = paints[paint]
  const faces = [],
    controls = [],
    prop = []
  const tri = (color, a, b, c) => faces.push([color, a, b, c])
  function quad(color, a, b, c, d) {
    tri(color, a, b, c)
    tri(color, a, c, d)
  }
  function hinge(p, channel, offset, arm) {
    if (offset) controls.push([p, channel, p[channel === 2 ? 0 : 1], offset, p[2], arm])
    return p
  }

  // Loft the fuselage from a sharp tailcone to the front of the cowling.
  const stations = [
    [-4.56, 0.055, 0.11, 0.08],
    [-4.23, 0.16, 0.22, 0.07],
    [-3.13, 0.3, 0.34, 0.06],
    [-1.4, 0.53, 0.49, 0.032],
    [-0.35, 0.72, 0.61, 0.006],
    [0.96, 0.79, 0.675, 0],
    [1.95, 0.74, 0.66, 0.01],
    [2.65, 0.71, 0.64, 0.04],
    [2.92, 0.68, 0.62, 0.045],
    [3.19, 0.565, 0.54, 0.055],
    [3.25, 0.515, 0.5, 0.055],
  ]
  for (const s of sides) {
    const skin = [
      [0, 1],
      [0.6, 0.89],
      [0.94, 0.49],
      [1, 0.09],
      [0.99, -0.015],
      [0.951, -0.185],
      [0.73, -0.69],
      [0, -1],
    ]
    const hull = stations.map(([z, w, h, y]) => skin.map(([u, v]) => [s * u * w, y + h * v, z]))
    for (let i = 1; i < hull.length; i++) {
      const a = hull[i - 1],
        b = hull[i],
        band = i === 8
      const tones = [sun, s < 0 ? body : shade, band ? flash : shade, trim, flash, ink, dark]
      for (let j = 0; j < a.length - 1; j++) {
        const color = i === 10 ? ink : band && j < 3 ? flash : tones[j]
        quad(color, a[j], b[j], b[j + 1], a[j + 1])
      }
    }
    for (const i of [0, hull.length - 1]) {
      const section = hull[i]
      for (let j = 1; j < section.length - 1; j++) tri(ink, section[0], section[j], section[j + 1])
    }
    // Cooling louvres.
    for (let i = 0; i < 4; i++) {
      const z = 2.05 + i * 0.13,
        x = s * (0.748 - i * 0.006)
      quad(
        ink,
        [x, 0.14, z],
        [x, 0.14, z + 0.06],
        [x * 0.97, 0.31, z + 0.1],
        [x * 0.97, 0.31, z + 0.045],
      )
    }
  }

  // The canopy carries a dark artificial horizon, offset skylights and
  // two metal bows. The nonuniform section spacing keeps the sun glint fine.
  const dome = [
    [-1.64, 0.24, 0.455, 0.472],
    [-1.19, 0.47, 0.37, 0.866],
    [-0.78, 0.57, 0.337, 1.176],
    [-0.707, 0.585, 0.338, 1.21],
    [0.54, 0.663, 0.345, 1.345],
    [0.62, 0.66, 0.345, 1.335],
    [0.95, 0.638, 0.35, 1.255],
    [1.58, 0.555, 0.38, 0.736],
    [1.71, 0.455, 0.423, 0.614],
  ]
  for (const s of sides) {
    const glass = dome.map(([z, r, y, h]) =>
      [
        [1, 0],
        [0.994, 0.23],
        [0.915, 0.545],
        [0.725, 0.796],
        [0.46, 0.94],
        [0, 1],
      ].map(([u, v]) => [u * s * r, y + (h - y) * v, z]),
    )
    const rear = ['#0f263e', '#153451', '#1d4b68', '#307899', '#499fc0']
    for (let i = 1; i < glass.length; i++) {
      const a = glass[i - 1],
        b = glass[i]
      const bow = i === 3 || i === 5 || i === 8
      const reflections =
        s < 0
          ? ['#102839', '#134563', '#197fa4', '#bdeff7', '#4cbee5']
          : ['#0a1f35', '#103955', '#145b7b', '#439fc3', '#77d2e7']
      for (let j = 0; j < 5; j++) {
        const color = bow ? [ink, body, sun, trim, trim][j] : i === 1 ? rear[j] : reflections[j]
        quad(color, a[j], b[j], b[j + 1], a[j + 1])
      }
    }
    // Light reflected in the rear bubble and the sliding portion of the hood.
    function glint(i, j, u, v, w) {
      const a = glass[i - 1],
        b = glass[i]
      const at = (d, e) =>
        a[j].map(
          (p, k) =>
            p +
            (b[j][k] - p) * d +
            (b[j + 1][k] - b[j][k]) * e +
            (k === 0 ? s * 0.012 : k === 1 ? 0.013 : i < 4 ? -0.01 : 0.001),
        )
      tri(s === -1 ? '#e7fcff' : '#8bdcf7', at(u, 0.018), at(v, 0.018), at(v, w))
    }
    glint(1, 3, 0.18, 0.96, 0.8)
    glint(2, 3, 0.04, 0.94, 0.54)
    glint(4, 2, 0.29, 0.89, 0.73)
    glint(4, 3, 0.12, 0.87, 0.39)
    glint(6, 3, 0.03, 0.87, 0.65)
    const metalLip = glass[3][0]
    const rearLip = glass[4][0]
    const rim = ([x, y, z]) => [x + s * 0.016, y + 0.036, z]
    quad(metal, metalLip, rim(metalLip), rim(rearLip), rearLip)
  }

  for (const s of sides) {
    // Normalized chord t goes from the leading edge to the trailing edge.
    // The aft surface pivots from its hinge. Port and starboard ailerons
    // deflect in opposite directions, and the two elevators move together.
    function wing(u, t, h = 0, outer = false) {
      const x = u + (u >= 3.65 && u <= 5.2 ? (t - 0.45) * 0.38 : 0)
      const tip = Math.max(0, x - 5.56)
      const y = -0.245 + 0.073 * x + 0.185 * tip + h * (1 - x * 0.068)
      const z = 1.665 - 0.113 * x - t * (2.62 - 0.147 * x) + tip * tip * (t - 0.5) * 5.8
      return hinge(
        [s * x, y, z],
        0,
        outer ? s * 0.76 * Math.max(0, t - 0.75) : 0,
        (2.62 - 0.147 * x) * 0.25,
      )
    }
    function tail(x, t, h = 0, moving = false) {
      const z = -2.965 - 0.334 * x - t * (1.585 - 0.318 * x) + Math.max(0, x - 2.11) * (t - 0.5) * 1.6
      return hinge(
        [s * x, 0.057 + 0.055 * x + h, z],
        1,
        moving ? 0.5 * Math.max(0, t - 0.65) : 0,
        (1.585 - 0.318 * x) * 0.35,
      )
    }
    const foil = [
      [0, 0],
      [0.046, 0.1],
      [0.192, 0.18],
      [0.73, 0.093],
      [0.75, 0.074],
      [1, 0],
      [0.75, -0.04],
      [0.32, -0.091],
    ]
    const fin = [
      [0, 0],
      [0.152, 0.071],
      [0.63, 0.045],
      [0.65, 0.04],
      [1, 0],
      [0.65, -0.021],
      [0.27, -0.036],
    ]
    function panels(fn, profile, cuts, colors, start, end) {
      for (let i = 0; i < cuts.length - 1; i++) {
        const outer = cuts[i] >= start && cuts[i + 1] <= end
        const row = (x) =>
          profile.map(([t, h]) => {
            const offset = outer && t === 1 ? (x === start ? 0.009 : x === end ? -0.009 : 0) : 0
            return fn(x + offset, t, h, outer)
          })
        const a = row(cuts[i]),
          b = row(cuts[i + 1]),
          m = a.length
        const clr = colors[i]
        for (let j = 0; j < m; j++) {
          const k = (j + 1) % m
          const color =
            j >= m - 3
              ? j === m - 1
                ? ink
                : dark
              : j === m - 5
                ? deep
                : j === 0
                  ? clr === body
                    ? shade
                    : clr
                  : j === 1 && clr === body
                    ? sun
                    : j === m - 4
                      ? clr === flash
                        ? shadow
                        : clr === body
                          ? shade
                          : clr
                      : clr
          quad(color, a[j], b[j], b[k], a[k])
        }
        // Close exposed ends and the sides of each moving surface.
        if (i === cuts.length - 2) {
          for (let j = 1; j < m - 1; j++) tri(ink, b[0], b[j], b[j + 1])
        }
        for (const [x, p] of [
          [cuts[i], a],
          [cuts[i + 1], b],
        ]) {
          if (x === start || x === end) tri(ink, p[m - 4], p[m - 3], p[m - 2])
        }
      }
    }
    panels(
      wing,
      foil,
      [0.48, 1.03, 3.54, 3.86, 3.99, 4.19, 4.66, 4.8, 5.56, 5.86, 6],
      [body, body, body, flash, trim, flash, trim, body, flash, flash],
      3.54,
      5.56,
    )
    panels(tail, fin, [0.043, 1.63, 1.76, 2.11, 2.28], [body, trim, flash, flash], 0.043, 2.11)

    // Narrow streaks of sunlight break along the rounded leading edge.
    for (const [u, v] of [
      [0.91, 3.54],
      [4.92, 5.48],
    ]) {
      const bright = s < 0 ? ivory : trim
      quad(
        bright,
        wing(u, 0.061, 0.126),
        wing(v, 0.061, 0.126),
        wing(v, 0.073, 0.131),
        wing(u, 0.091, 0.143),
      )
    }

    // The racing plate lies on the broad, nearly flat top of the airfoil.
    function mark(dx, dz, lift = 0.015) {
      const x = 2.495 + dx
      const t = 0.46 - dz / (2.62 - 0.147 * x)
      return wing(x, t, 0.18 - (t - 0.192) * 0.162 + lift)
    }
    const center = mark(0, 0)
    const ring = (i) => mark(0.548 * cos((i * tau) / 16), 0.548 * sin((i * tau) / 16))
    for (let j = 0; j < 16; j++) tri(ivory, center, ring(j), ring(j + 1))
    const digit = (x, z) => mark(x * s, z, 0.045)
    quad(ink, digit(-0.26, 0.288), digit(0.299, 0.288), digit(0.263, 0.126), digit(-0.3, 0.126))
    quad(ink, digit(0.06, 0.126), digit(0.263, 0.126), digit(-0.02, -0.344), digit(-0.216, -0.344))
    for (let i = 0; i < 2; i++) {
      const h = 0.053 - i * 0.166,
        u = 1.135 + 0.36 * i
      quad(trim, mark(u - 2.49, h), mark(-0.573, h), mark(-0.573, h - 0.086), mark(u - 2.49, h - 0.031))
    }
    // Access panels and fasteners.
    for (let i = 0; i < 12; i++) {
      const x = 1.15 + 0.185 * i
      tri(deep, wing(x, 0.695, 0.113), wing(x + 0.035, 0.695, 0.113), wing(x + 0.018, 0.717, 0.113))
    }
    for (const u of [1.04, 3.49, 5.52]) {
      quad(
        deep,
        wing(u, 0.205, 0.19),
        wing(u + 0.015, 0.205, 0.19),
        wing(u + 0.015, 0.727, 0.11),
        wing(u, 0.727, 0.11),
      )
    }
  }

  // Vertical stabilizer and a separately hinged rudder.
  const profile = [
    [0.096, -2.36, -4.25, -4.69, 0.118],
    [0.494, -3.15, -4.21, -4.76, 0.103],
    [0.827, -3.44, -4.19, -4.768, 0.09],
    [0.938, -3.53, -4.18, -4.75, 0.084],
    [1.29, -3.76, -4.145, -4.678, 0.073],
    [1.5, -3.874, -4.12, -4.572, 0.06],
    [1.604, -4.062, -4.11, -4.41, 0.039],
  ]
  const sections = profile.map(([y, front, joint, aft, r]) => {
    const row = (s) =>
      [
        [0, front],
        [r, front + (joint - front) * 0.32],
        [r * 0.72, joint],
        [r * 0.7, joint - 0.028],
        [0.018, aft],
      ].map(([x, z]) =>
        hinge([x * s, y, z], 2, z < joint - 0.04 ? 0.31 * (joint - aft) : 0, joint - aft),
      )
    return [row(-1), row(1)]
  })
  for (let i = 1; i < sections.length; i++) {
    const color = [ink, body, sun, trim, flash, body, flash][i]
    for (let s = 0; s < 2; s++) {
      const a = sections[i - 1][s],
        b = sections[i][s]
      for (let j = 0; j < 4; j++)
        quad(j === 2 ? ink : j === 0 && color === body ? shade : color, a[j], a[j + 1], b[j + 1], b[j])
    }
    const [a, b] = sections[i - 1],
      [c, d] = sections[i]
    quad(color === flash ? shadow : shade, a[4], b[4], d[4], c[4])
  }
  const [l, r] = sections[sections.length - 1]
  tri(sun, l[0], l[1], r[1])
  for (let j = 1; j < 4; j++) quad(sun, l[j], l[j + 1], r[j + 1], r[j])

  for (const s of sides) {
    const number = (z, y) => [s * (0.147 - 0.052 * y), y, s > 0 ? -7.914 - z : z]
    quad(ink, number(-4.097, 1.235), number(-3.82, 1.235), number(-3.818, 1.158), number(-4.08, 1.158))
    quad(ink, number(-4.08, 1.158), number(-3.98, 1.158), number(-3.821, 0.995), number(-3.916, 0.995))
  }
  // Navigation lamps, with a white hotspot set into each lens.
  function lamp(x, y, z, d, color) {
    const crown = [x, y + d, z],
      foot = [x, y - d, z]
    const point = (i) => [x + cos((i * tau) / 5) * d, y, z + sin((i * tau) / 5) * d]
    for (let i = 0; i < 5; i++) {
      tri(i === 3 ? ivory : color, crown, point(i), point(i + 1))
      tri(color, foot, point(i), point(i + 1))
    }
  }
  lamp(0, 1.64, -4.23, 0.063, '#ff4539')
  lamp(0, 0.074, -4.564, 0.047, ivory)
  for (const s of sides) lamp(s * 5.976, 0.367, 0.393, 0.097, s < 0 ? '#ff1624' : '#3bffb0')

  // Fixed tricycle gear. Each wheel has a bevelled tyre, recessed dark hub
  // and a coloured axle nut. The tangent at index zero is the runway.
  function strut(x, y, z, u, v, w, r) {
    const square = (a, b, c) =>
      [
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ].map(([i, j]) => [a + i, b, c + j])
    const a = square(x, y, z),
      b = square(u, v, w)
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4
      quad([metal, '#475871', ink, '#cedee0'][i], a[i], b[i], b[j], a[j])
    }
  }
  function wheel(x, z, r, d) {
    const count = x ? 10 : 8
    const ring = (w, f) =>
      Array.from({ length: count }, (_, i) => [
        x + w * d,
        -1.55 + r * (1 - cos((i * tau) / count) * f),
        z + sin((i * tau) / count) * r * f,
      ])
    const a = ring(-0.7, 1),
      b = ring(0.7, 1)
    for (const s of sides) {
      const wall = ring(s, 0.765),
        tread = s < 0 ? a : b,
        rim = ring(s * 1.03, 0.453)
      const axle = [x + s * d * 1.085, -1.55 + r, z]
      const visible = x === 0 || x * s > 0
      for (let i = 0; i < count; i++) {
        const j = (i + 1) % count
        if (s < 0) quad(i < 3 || i > 7 ? '#0c1421' : '#202d3f', a[i], a[j], b[j], b[i])
        quad(i < 3 ? '#131a25' : '#283344', wall[i], wall[j], tread[j], tread[i])
        if (visible) {
          quad('#101827', wall[i], wall[j], rim[j], rim[i])
          tri(i < 3 ? '#698192' : metal, rim[i], rim[j], axle)
        } else tri(dark, wall[i], wall[j], axle)
      }
      if (visible) {
        const bolt = ring(s * 1.11, 0.203)
        for (let i = 1; i < count - 1; i++) tri(flash, bolt[0], bolt[i], bolt[i + 1])
      }
    }
  }
  for (const s of sides) {
    strut(s * 0.57, -0.19, 0.25, s * 1.24, -1.17, -0.436, 0.078)
    strut(s * 0.95, -0.22, -0.641, s * 1.24, -1.17, -0.436, 0.047)
    wheel(s * 1.361, -0.436, 0.39, 0.148)
    strut(s * 0.118, -0.49, 2.38, s * 0.118, -1.29, 2.27, 0.039)
  }
  wheel(0, 2.27, 0.286, 0.106)

  // A swept two-blade propeller behind the polished nose cone.
  const circles = [
    [3.243, 0.247],
    [3.467, 0.316],
    [3.752, 0.22],
    [3.901, 0.081],
  ]
  for (let i = 0; i < 10; i++) {
    const ring = (j) =>
      circles.map(([z, r]) => [sin((j * tau) / 10) * r, 0.055 + cos((j * tau) / 10) * r, z])
    const a = ring(i),
      b = ring(i + 1)
    for (let j = 0; j < 3; j++) {
      quad(
        j === 0 ? dark : j === 1 ? (i > 6 ? sun : shade) : i > 5 ? flash : shadow,
        a[j],
        a[j + 1],
        b[j + 1],
        b[j],
      )
    }
    tri(trim, a[3], b[3], [0, 0.055, 3.951])
  }
  for (const s of sides) {
    function blade(x, y, z) {
      const p = [0, 0, 3.374 + z]
      prop.push([p, x * s, y * s])
      return p
    }
    const widths = [
      [0.15, -0.084, 0.071],
      [0.719, -0.103, 0.144],
      [1.224, -0.075, 0.114],
      [1.292, -0.061, 0.097],
      [1.377, -0.037, 0.04],
    ]
    const edges = widths.map(([y, a, b]) => [blade(a, y, -0.04), blade(b, y, 0.04)])
    for (let i = 1; i < edges.length; i++) {
      const [a, b] = edges[i - 1],
        [c, d] = edges[i]
      quad([ink, dark, ink, trim, flash][i], a, b, d, c)
      tri('#415367', a, c, blade(0.001, widths[i][0], -0.06))
    }
  }
  return { faces, controls, prop }
}

export function plane(tri, time, roll, pitch, throttle, paint = 0) {
  const mesh = (airframes[paint] ??= build(paint))
  for (const [p, channel, at, delta, z, arm] of mesh.controls) {
    const offset = delta * (channel === 1 ? pitch : roll)
    p[channel === 2 ? 0 : 1] = at + offset
    p[2] = z + arm - Math.sqrt(Math.max(0, arm * arm - offset * offset))
  }
  const a = time * (5 + 19 * throttle),
    c = cos(a),
    s = sin(a)
  for (const [p, x, y] of mesh.prop) {
    p[0] = x * c - y * s
    p[1] = 0.055 + y * c + x * s
  }
  for (const [color, a, b, c] of mesh.faces) tri(color, a, b, c)
}
