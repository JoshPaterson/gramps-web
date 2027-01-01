// Draws everyone in the tree on a canvas, one dot per person, from a layout that
// was computed beforehand. See GrampsjsEveryoneChart.js for the data.

const FONT = 'Inter, system-ui, sans-serif'

export function createEveryoneDrawing({
  canvas: c,
  data,
  onHover,
  onSelect,
  onDeselect = () => {},
}) {
  const g = c.getContext('2d')
  const P = data.people
  const Fm = data.families
  const E = data.links
  const BR = data.layout

  // people: id, name, born, died, generation, branch, direct ancestor, next step toward the center, then birth year (estimated where born is empty), then the likely range [from, to] of an estimated birth year or the year when it is recorded as approximate, then surname, then what goes before the year of death (c., before, after)
  const n = P.length
  const CENTER = P.findIndex(p => p[0] === data.center)
  const SURNAMES = data.branches
  const Y1 = 2000
  // BR grows like a tree from the center and their brothers and sisters: limbs are as thick as the number of people beyond them; time only pulls gently.
  // Its up list holds the few people whose line runs a different way there, so that nothing has to cross
  // next step toward the center. In the drawing every couple stays together, and where families connect twice a line to a child is left out
  const UP0 = [...P.map(p => p[7]), ...Fm.map(f => f[1])]
  const UP1 = UP0.slice()
  for (const [i, u] of BR.up) UP1[i] = u
  let UP = UP0
  const up = i => UP[i]
  const branch = i => (i < n ? P[i][5] : Fm[i - n][0])
  // The center, brothers and sisters all get the same weight
  // half brothers and sisters too
  const PARENTS = new Set()
  for (const e of E)
    if (e[2] && e[1] === CENTER)
      for (const q of E) if (!q[2] && q[1] === e[0]) PARENTS.add(q[0])
  const HOME = new Set(E.filter(e => !e[2] && PARENTS.has(e[0])).map(e => e[1]))
  for (const e of E) if (e[2] && e[1] === CENTER) HOME.add(e[0])
  const SIBS = new Set(E.filter(e => e[2] && HOME.has(e[0])).map(e => e[1]))
  const direct = i => i < n && (P[i][6] === 1 || SIBS.has(i))
  let isDark = false
  // the color of the page, which mixes with the pale colors
  let page = ''
  const dark = () => isDark
  const est = i => P[i][2] === null
  // everyone whose line to the center runs through this person's parents, plus the person
  const kin = data.kin
    .slice(0, 3)
    .map(([id, name, main]) => {
      const r = P.findIndex(p => p[0] === id)
      return {
        name,
        main: !!main,
        r,
        L:
          r < 0
            ? []
            : P.map((p, i) => i).filter(i => {
                for (let j = i, c = 0; j >= 0 && c++ < 200; j = up(j))
                  if (j === r) return true
                return false
              }),
      }
    })
    .filter(q => q.L.length)
  let age = false
  // a family is on the direct line when one of its children is
  const famDirect = new Set(E.filter(e => e[2] && direct(e[1])).map(e => e[0]))
  const heavy = e => {
    const f = e[2] ? e[0] : e[1]
    const p = e[2] ? e[1] : e[0]
    return direct(p) && famDirect.has(f)
  }
  const by = [0, 1, 2, 3, 4, 5].map(b =>
    P.map((p, i) => i).filter(i => P[i][5] === b)
  )
  // the named branch each person or family belongs to; hovering lights up one of these
  const GROUPS = [...SURNAMES, ...kin.map(q => q.name)].concat('')
  const CLOSE = GROUPS.length - 1
  const grp = groupOf()
  const members = GROUPS.map((_, v) =>
    P.reduce((s, _, i) => s + (grp[i] === v), 0)
  )
  const far = e => (up(e[0]) === e[1] ? e[0] : e[1])
  function groupOf() {
    const o = []
    const kinFamilies = {}
    for (const {r} of kin)
      kinFamilies[r] = new Set(
        E.filter(e => !e[2] && e[0] === r).map(e => e[1])
      )
    for (let i = 0; i < n + Fm.length; i++) {
      let v = branch(i)
      if (v === 4) {
        v = CLOSE
        for (let j = i, c = 0; j >= 0 && c++ < 200; j = up(j)) {
          const q = kin.findIndex(z => z.r === j)
          if (q >= 0) {
            v = 4 + q
            break
          }
        }
        // children of such a person, with their partners and descendants
        for (let j = i; v === CLOSE && j >= 0; j = up(j)) {
          const q = kin.findIndex(z => j < n && kinFamilies[z.r]?.has(up(j)))
          if (q >= 0) v = 4 + q
        }
      } else if (v > 4) v = -1
      o.push(v)
    }
    return o
  }
  // every sub-branch: the people whose line to the center runs through one person. t0..t1 numbers each one as a range
  const N = n + Fm.length
  const kids = Array.from({length: N}, () => [])
  const t0 = new Int32Array(N).fill(-1)
  const t1 = new Int32Array(N)
  const count = new Int32Array(N)
  const mixed = new Uint8Array(N)
  function measure() {
    for (const q of kids) q.length = 0
    mixed.fill(0)
    t0.fill(-1)
    for (let i = 0; i < N; i++) if (up(i) >= 0) kids[up(i)].push(i)
    const order = []
    const st = [CENTER]
    while (st.length) {
      const i = st.pop()
      t0[i] = order.length
      order.push(i)
      st.push(...kids[i])
    }
    for (const i of order.reverse()) {
      count[i] = i < n ? 1 : 0
      t1[i] = t0[i] + 1
      for (const c of kids[i]) {
        count[i] += count[c]
        t1[i] = Math.max(t1[i], t1[c])
        if (mixed[c] || grp[c] !== grp[i]) mixed[i] = 1
      }
    }
  }
  // only lines to children are drawn, since couples touch.
  // brothers and sisters whose parents aren't known: join them to each other, so no line ends at an empty spot
  const known2 = new Set(E.filter(e => !e[2]).map(e => e[1]))
  function tidyLines(L) {
    const o = []
    const m = {}
    for (const e of L) known2.has(e[0]) ? o.push(e) : (m[e[0]] ??= []).push(e)
    for (const f in m) {
      const q = m[f]
      const a = q[0][1]
      for (const e of q.slice(1)) o.push([a, e[1], 1, 0])
    }
    return o
  }
  UP = UP1
  measure()
  const tree = tidyLines(
    E.filter(e => e[2] && (up(e[0]) === e[1] || up(e[1]) === e[0]))
  )
  for (const q of kin)
    q.S = q.L.filter(i => {
      if (i === q.r && q.L.length > 1) return false
      for (let j = i, c = 0; j >= 0 && c++ < 200; j = up(j))
        if (j === q.r) return true
      return false
    })
  // couples as touching dots: from the layout take only the middle of each group of partners and the direction from one to the next
  const groups = (() => {
    const f = {}
    const of = {}
    for (const e of E)
      if (!e[2]) {
        ;(f[e[1]] ??= []).push(e[0])
        ;(of[e[0]] ??= []).push(e[1])
      }
    const seen = new Set()
    const o = []
    for (const p of Object.keys(of)
      .map(Number)
      .sort((a, b) => of[b].length - of[a].length)) {
      if (seen.has(p)) continue
      const q = {a: p, all: [p], steps: []}
      const st = [p]
      seen.add(p)
      while (st.length) {
        const a = st.shift()
        for (const j of of[a]) {
          if (seen.has(j)) continue
          seen.add(j)
          const b = f[j].find(x => x !== a)
          q.steps.push([a, b !== undefined && !seen.has(b) ? b : -1, j])
          if (b !== undefined && !seen.has(b)) {
            seen.add(b)
            q.all.push(b)
            st.push(b)
          }
        }
      }
      o.push(q)
    }
    return o
  })()
  // lines meet only at parents, so a parent's dot is always solid and large enough to see
  const parent = new Uint8Array(N)
  {
    const h = new Set(E.filter(e => e[2]).map(e => e[0]))
    for (const e of E) if (!e[2] && h.has(e[1])) parent[e[0]] = 1
  }
  const meet = () => Math.max(1.45, Math.min(9, 4 * k))
  let snap = null
  let snapKey = ''
  const sizes = () => [
    Math.max(1.1, Math.min(9, 4 * k)),
    Math.max(1.9, Math.min(12, 6 * k)),
  ]
  function settle() {
    if (snap && snapKey === k + '') return
    snapKey = k + ''
    const [rs, ra] = sizes()
    const r = i => (direct(i) ? ra : parent[i] ? meet() : rs)
    snap = pos.map(p => [p[0] * k, p[1] * k])
    for (const q of groups) {
      if (q.steps.length === 1 && q.steps[0][1] < 0) {
        snap[q.steps[0][2]] = snap[q.a]
        continue
      }
      let mx = 0
      let my = 0
      for (const i of q.all) {
        mx += (pos[i][0] * k) / q.all.length
        my += (pos[i][1] * k) / q.all.length
      }
      for (const [a, b, j] of q.steps) {
        const A = snap[a]
        if (b < 0) {
          snap[j] = [A[0], A[1]]
          continue
        }
        let dx = pos[b][0] - pos[a][0]
        let dy = pos[b][1] - pos[a][1]
        const l = Math.hypot(dx, dy) || 1
        dx /= l
        dy /= l
        snap[j] = [A[0] + dx * r(a), A[1] + dy * r(a)]
        snap[b] = [A[0] + dx * (r(a) + r(b)), A[1] + dy * (r(a) + r(b))]
      }
      let x = 0
      let y = 0
      for (const i of q.all) {
        x += snap[i][0] / q.all.length
        y += snap[i][1] / q.all.length
      }
      for (const i of [...q.all, ...q.steps.map(t => t[2])])
        snap[i] = [snap[i][0] + mx - x, snap[i][1] + my - y]
    }
  }
  // the sub-branch to light up for person i: small ones once zoomed in, larger ones from far out
  function subOf(i) {
    if (grp[i] < 0 || mixed[i] || SIBS.has(i)) return -1
    const T = Math.max(6, Math.min(30, 30 * (fitT()[0] / k) ** 1.5))
    let c = i
    while (count[c] < T) {
      let q = up(c)
      while (q >= n) q = up(q)
      if (q < 0 || mixed[q] || grp[q] !== grp[c]) break
      if (count[q] > 400 && count[c] >= 5) break
      c = q
    }
    return grp[c] === CLOSE && count[c] < 5 ? -1 : c
  }
  // who gets which color: the four surnames, the three other named branches, then close family and anyone unlinked
  const close = by[4].filter(i => grp[i] === CLOSE)
  const kinBy = kin.map((_, j) => by[4].filter(i => grp[i] === 4 + j))
  const sets = () => [
    ...[0, 1, 2, 3].map(b => [by[b], col.c[b], b]),
    ...kinBy.map((L, j) => [L, col.kin[j], 4]),
    [close, col.c[4], 4],
    [by[5], col.c[5], 5],
  ]
  let lit = -1
  let sub = -1
  const layers = {}
  const spots = {}
  // finding the clearest spots for the branch names takes long, so while the view moves the names just follow their branches
  let moving = false
  let rest = 0
  function move() {
    moving = true
    clearTimeout(rest)
    rest = setTimeout(() => {
      moving = false
      draw()
    }, 150)
    draw()
  }
  let k = 1
  let tx = 0
  let ty = 0
  let sel = -1
  let hov = -1
  let path = new Set()
  let route = []
  let W = 0
  let H = 0
  let raf = 0
  let col
  const pos = BR.xy
  // neighbors around the tree get colors that stay apart, also for color-blind eyes.
  function theme() {
    const d = dark()
    col = {
      kin: d
        ? ['#9584ee', '#ee5f68', '#c08f1e']
        : ['#7353d8', '#cf2f3c', '#c98a00'],
      c: d
        ? ['#3a8eea', '#19a585', '#e76f2c', '#d251a2', '#dcdcdc', '#8c8c8c']
        : ['#257de0', '#12876b', '#e8601c', '#b52f86', '#333', '#8c8c8c'],
      ink: d ? '#efefef' : '#191919',
      bg: page || (d ? '#191919' : '#fff'),
      line: d ? '#555' : '#bcbcbc',
      mut: d ? '#a8a8a8' : '#5c5c5c',
    }
    pale = {}
  }
  // lighter version of a branch color, for everyone who is not on a line of direct ancestors
  let pale = {}
  const soft = h =>
    (pale[h] ??= (() => {
      const x = v =>
        [1, 3, 5].map(i =>
          parseInt(
            v.length < 5 ? v[(i + 1) / 2].repeat(2) : v.slice(i, i + 2),
            16
          )
        )
      const a = x(h)
      const b = x(col.bg)
      const t = dark() ? 0.5 : 0.42
      return (
        '#' +
        a
          .map((v, i) =>
            Math.round(v * t + b[i] * (1 - t))
              .toString(16)
              .padStart(2, '0')
          )
          .join('')
      )
    })())
  theme()
  const B = (() => {
    let a = 1e9
    let b = -1e9
    let d = 1e9
    let e = -1e9
    for (const [x, y] of pos) {
      a = Math.min(a, x)
      b = Math.max(b, x)
      d = Math.min(d, y)
      e = Math.max(e, y)
    }
    return [a, b, d, e]
  })()
  // The whole tree, within what is left free by the controls, the selected
  // person, the search box and the list of people on the line
  function fitT() {
    const [a, b, d, e] = B
    const narrow = W < 700
    const left = 24
    const right = W > 1000 ? 282 : 24
    const top = 122
    const bottom = narrow ? Math.min(200, H * 0.35) : 28
    const width = W - left - right
    const height = Math.max(80, H - top - bottom)
    const s = Math.min(width / (b - a), height / (e - d))
    return [
      s,
      left + (width - (b - a) * s) / 2 - a * s,
      top + (height - (e - d) * s) / 2 - d * s,
    ]
  }
  const fit = () => {
    ;[k, tx, ty] = fitT()
    draw()
  }
  const sx = i => (snap ? snap[i][0] : pos[i][0] * k) + tx
  const sy = i => (snap ? snap[i][1] : pos[i][1] * k) + ty
  const draw = () => {
    if (!raf) raf = requestAnimationFrame(paint)
  }
  const died = p => (p[11] || '') + p[3]
  const life = p =>
    p[2] && p[3]
      ? `${p[2]}–${died(p)}`
      : p[2]
      ? `born ${p[2]}`
      : p[3]
      ? `died ${died(p)}`
      : ''
  // someone whom the user may not see has no year, and takes the color of the
  // next person toward the center
  const yearOf = i => {
    for (let j = i; j >= 0; j = up(j)) if (j < n && P[j][8]) return P[j][8]
    return 2000
  }
  // coloring by age: one step per 25 years from the earliest person to 2000. The older, the farther from the background, light or dark;
  // before about 1500, where that can't go any further, the color turns toward green instead
  const Y0 =
    data.firstYear ??
    Math.floor(P.reduce((a, p) => Math.min(a, p[8] ?? 2000), 2000) / 25) * 25
  const STEPS = (Y1 - Y0) / 25
  const step = y => Math.max(0, Math.min(STEPS, Math.round((y - Y0) / 25)))
  const ages = Array.from({length: STEPS + 1}, () => [])
  P.forEach((p, i) => ages[step(yearOf(i))].push(i))
  const RY = [Y0, 1350, 1500, 1600, 1700, 1800, 1900, 2000]
  const RAMP = {
    light: [
      '#00604f',
      '#044a72',
      '#1a1566',
      '#4b1a80',
      '#8a2479',
      '#c8405f',
      '#e8744a',
      '#f0b97c',
    ],
    dark: [
      '#6ff0d8',
      '#c4f7c0',
      '#fff3b4',
      '#fdc765',
      '#f58f4e',
      '#dc5768',
      '#9c3a78',
      '#54408c',
    ],
  }
  const ageCol = q => {
    const R = RAMP[dark() ? 'dark' : 'light']
    const y = Y0 + q * 25
    let i = 0
    while (i < RY.length - 2 && y >= RY[i + 1]) i++
    const t = (y - RY[i]) / (RY[i + 1] - RY[i])
    const h = (c, j) => parseInt(c.slice(j, j + 2), 16)
    return (
      '#' +
      [1, 3, 5]
        .map(j =>
          Math.round(h(R[i], j) + (h(R[i + 1], j) - h(R[i], j)) * t)
            .toString(16)
            .padStart(2, '0')
        )
        .join('')
    )
  }
  function text(s, x, y, color, align = 'left') {
    g.textAlign = align
    g.lineJoin = 'round'
    g.lineWidth = 4
    g.strokeStyle = col.bg
    g.strokeText(s, x, y)
    g.fillStyle = color
    g.fillText(s, x, y)
  }
  function lines(L, style, w, al = 1) {
    g.strokeStyle = style
    g.lineWidth = w
    g.globalAlpha = al
    g.beginPath()
    for (const e of L) {
      g.moveTo(sx(e[0]), sy(e[0]))
      g.lineTo(sx(e[1]), sy(e[1]))
    }
    g.stroke()
    g.globalAlpha = 1
  }
  function dots(L, style, r, al) {
    g.fillStyle = style
    g.globalAlpha = al
    g.beginPath()
    for (const i of L) {
      const x = sx(i)
      const y = sy(i)
      if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue
      g.moveTo(x + r, y)
      g.arc(x, y, r, 0, 7)
    }
    g.fill()
    g.globalAlpha = 1
  }
  const hue = v =>
    v < 0 || v === CLOSE ? col.c[5] : v < 4 ? col.c[v] : col.kin[v - 4]
  // a wide band in a pale tint of the branch's own color
  function glow(L, D, v) {
    const c = age
      ? `color-mix(in srgb, ${col.ink} ${dark() ? 28 : 18}%, ${col.bg})`
      : `color-mix(in srgb, ${hue(v)} ${dark() ? 46 : 34}%, ${col.bg})`
    const w = Math.max(9, Math.min(26, 16 * k))
    g.lineCap = 'round'
    lines(L, c, w)
    dots(D, c, w / 2, 1)
    g.lineCap = 'butt'
  }
  // every line is a limb, wider when more people lie beyond it. The widest has the same width in every tree, and each doubling of the people adds the same share, up to twice as fast as in the tree that the widths were chosen for
  // the layout keeps dots clear of limbs this wide; zooming in makes them grow slower than the tree, zooming out shrinks both together
  const people = e => (e[2] && HOME.has(e[0]) ? 6 : count[far(e)])
  const doublings = s => Math.round(Math.log2(Math.max(1, s)) * 2) / 2
  const WIDEST = 13
  const RATE =
    0.32 *
    Math.min(
      2,
      WIDEST / tree.reduce((m, e) => Math.max(m, doublings(people(e))), 1)
    )
  // the zoom at which the widths start to grow slower: about the same view of the tree, whatever its size. In steps, so that it stays the same while a tree grows a little
  const SIZE = Math.max((B[1] - B[0]) / 1.6, B[3] - B[2]) || 1
  const KREF = 0.0864 * 2 ** (Math.round(Math.log2(8230 / SIZE) * 4) / 4)
  const limbW = s =>
    0.45 *
    2 ** (doublings(s) * RATE) *
    (k < KREF ? k / KREF : Math.min(2.2, (k / KREF) ** 0.35))
  function limbs(okE) {
    const m = new Map()
    for (const e of tree) {
      if (!okE(e)) continue
      const i = far(e)
      const q = doublings(people(e)) * 2
      const v = grp[i]
      const a = heavy(e) ? 1 : 0
      const h0 =
        v >= 4 && v < 4 + kin.length
          ? col.kin[v - 4]
          : col.c[Math.max(0, Math.min(4, v >= 4 ? 4 : v))]
      const h = age ? ageCol(step(yearOf(e[1]))) : a ? h0 : soft(h0)
      const K = q + '|' + h + a
      ;(m.get(K) || m.set(K, [q, h, [], a]).get(K))[2].push(e)
    }
    g.lineCap = 'round'
    for (const [q, h, L, a] of [...m.values()].sort(
      (a, b) => a[3] - b[3] || a[0] - b[0]
    )) {
      const s = 2 ** (q / 2)
      const w = limbW(s)
      lines(L, h, Math.max(a ? 1.3 : 0.6, w), 1)
    }
    g.lineCap = 'butt'
  }
  function paint() {
    raf = 0
    settle()
    const r = devicePixelRatio || 1
    g.setTransform(r, 0, 0, r, 0, 0)
    g.fillStyle = col.bg
    g.fillRect(0, 0, W, H)
    const f = FONT
    const [rs, ra] = sizes()
    const body = ok => {
      limbs(e => ok(far(e)))
      // everyone is a solid dot; an estimated birth year is named in the box instead
      const plain = i => !direct(i) && !parent[i]
      const joint = i => !direct(i) && parent[i]
      const rm = meet()
      const halo = (L, r) => dots(L, col.bg, r + 0.5, 1)
      halo(
        P.map((p, i) => i).filter(i => joint(i) && ok(i)),
        rm
      )
      halo(
        P.map((p, i) => i).filter(i => direct(i) && ok(i)),
        ra
      )
      const S = age ? ages.map((L, q) => [L, ageCol(q)]).reverse() : sets()
      for (const [L, c] of S) {
        const s = age ? c : soft(c)
        dots(
          L.filter(i => ok(i) && plain(i)),
          s,
          rs,
          1
        )
        dots(
          L.filter(i => ok(i) && joint(i)),
          s,
          rm,
          1
        )
      }
      for (const [L, c] of S)
        dots(
          L.filter(i => ok(i) && direct(i)),
          c,
          ra,
          1
        )
    }
    // draw everyone, then the branch under the pointer again.
    // the parts that only change with the view are kept as pictures, so moving the pointer stays quick
    const hl = lit
    const key = [k, tx, ty, sel, W, H, r, col.bg, age].join()
    const layer = (name, id, f) => {
      const c0 = c
      let q = layers[name]
      if (q && q.id === id) {
        g.setTransform(1, 0, 0, 1, 0, 0)
        g.drawImage(q.c, 0, 0)
        g.setTransform(r, 0, 0, r, 0, 0)
        return
      }
      f()
      if (!q) q = layers[name] = {c: document.createElement('canvas')}
      q.id = id
      q.c.width = c0.width
      q.c.height = c0.height
      q.c.getContext('2d').drawImage(c0, 0, 0)
    }
    layer('all', key, () => body(() => true))
    if (hl >= 0) {
      const ok =
        sub < 0 ? i => grp[i] === hl : i => t0[i] >= t0[sub] && t0[i] < t1[sub]
      // like a highlighter pen: a soft band under the branch, then the branch again on top
      glow(
        tree.filter(e => ok(far(e))),
        P.map((p, i) => i).filter(ok),
        hl
      )
      body(ok)
    }
    if (sel >= 0) {
      const on = route.length ? route.filter(i => i < n) : [sel]
      const L = route.slice(1).map((i, j) => [route[j], i])
      glow(L, on, grp[sel])
      lines(L, col.ink, 3)
      dots(on, col.ink, ra + 1, 1)
      g.strokeStyle = col.ink
      g.lineWidth = 2
      g.beginPath()
      g.arc(sx(sel), sy(sel), ra + 6, 0, 7)
      g.stroke()
    }
    // names, once there is room for them
    const used = []
    const free = (x, y, w, h) => {
      for (const u of used)
        if (x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1])
          return false
      used.push([x, y, w, h])
      return true
    }
    const name = (i, force) => {
      const x = sx(i) + ra + 3
      const y = sy(i)
      if (x < -200 || y < 0 || x > W || y > H) return
      const s = P[i][1]
      const w = g.measureText(s).width
      if (free(x, y - 8, w, 16) || force) text(s, x, y + 4, col.ink)
    }
    {
      // how many dots sit in each 8px square, so labels can go where there are few
      const C = 8
      const cw = Math.ceil(W / C) + 1
      const cells = new Uint16Array(cw * (Math.ceil(H / C) + 1))
      for (let i = 0; i < n; i++) {
        const x = sx(i)
        const y = sy(i)
        if (x > 0 && y > 0 && x < W && y < H)
          cells[((y / C) | 0) * cw + ((x / C) | 0)]++
      }
      for (const e of tree.filter(e => heavy(e) || count[far(e)] > 40)) {
        const m = Math.min(
          400,
          Math.ceil(Math.hypot(sx(e[0]) - sx(e[1]), sy(e[0]) - sy(e[1])) / 6) +
            1
        )
        const a = heavy(e) ? 3 : 1
        for (let j = 0; j <= m; j++) {
          const t = j / m
          const x = sx(e[0]) * (1 - t) + sx(e[1]) * t
          const y = sy(e[0]) * (1 - t) + sy(e[1]) * t
          if (x > 0 && y > 0 && x < W && y < H)
            cells[((y / C) | 0) * cw + ((x / C) | 0)] += a
        }
      }
      if (W < 700) used.push([W - 64, H - 170, 64, 170]) // the zoom buttons
      else used.push([W - 272, 0, 272, 190]) // the info box
      used.push([0, 0, Math.min(W, 420), 118]) // the controls and the selected person
      if (age) used.push([0, H - 88, 272, 88]) // the color key
      const side = (a, b, c) =>
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
      const cut = (a, b, c, d) =>
        side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0
      const hits = (a, b, x, y, w, h) => {
        for (let j = 0; j <= 20; j++) {
          const p = a[0] + ((b[0] - a[0]) * j) / 20
          const q = a[1] + ((b[1] - a[1]) * j) / 20
          if (p > x && p < x + w && q > y && q < y + h) return true
        }
        return false
      }
      // the clearest spot for a label beside its branch L; aim is a point it should stay close to
      const spot = (s, L, h, aim) => {
        if (spots.key !== key) {
          for (const q in spots) delete spots[q]
          spots.key = key
          spots.view = [k, tx, ty]
        }
        if (s in spots) {
          const b = spots[s]
          if (b) free(b[0], b[1] - h, b[3], h + 4)
          return b
        }
        const all = L.map(i => [sx(i), sy(i)])
        // one point per square is enough to measure distances
        const seen = new Set()
        const pts = all.filter(p => {
          const v = Math.floor(p[1] / C) * 1e5 + Math.floor(p[0] / C)
          return !seen.has(v) && seen.add(v)
        })
        const w = g.measureText(s).width
        const X = pts.map(p => p[0])
        const Y = pts.map(p => p[1])
        const x0 = Math.max(6, Math.min(...X) - w - 70)
        const x1 = Math.min(W - w - 6, Math.max(...X) + 70)
        const y0 = Math.max(h + 4, Math.min(...Y) - 70)
        const y1 = Math.min(H - 6, Math.max(...Y) + 80)
        let best = null
        let m = 1e9
        // a kin label may sit on its own pale branch, which costs little; other people's dots cost more
        const own = new Uint16Array(cells.length)
        if (!aim)
          for (const [x, y] of all)
            if (x > 0 && y > 0 && x < W && y < H)
              own[((y / C) | 0) * cw + ((x / C) | 0)]++
        // first what each spot would cover, then, from the clearest on, how far it is from the branch
        const open = []
        for (let y = y0; y < y1; y += C)
          for (let x = x0; x < x1; x += C) {
            if (
              used.some(
                u =>
                  x - 6 < u[0] + u[2] &&
                  x + w + 6 > u[0] &&
                  y - h - 4 < u[1] + u[3] &&
                  y + 8 > u[1]
              )
            )
              continue
            let c = 0
            for (let v = ((y - h) / C) | 0; v <= (y + 5) / C; v++)
              for (let q = ((x - 3) / C) | 0; q <= (x + w + 3) / C; q++)
                c += (cells[v * cw + q] || 0) - (own[v * cw + q] || 0) * 0.8
            c =
              (aim ? Math.min(W < 700 ? 80 : 1e6, c * 12) : c * 12) +
              (aim
                ? Math.hypot(x + w / 2 - aim[0], y - h / 2 - aim[1]) * 0.9
                : 0)
            open.push([c, x, y])
          }
        open.sort((a, b) => a[0] - b[0])
        for (const [clutter, x, y] of open) {
          let c = clutter
          if (c >= m) break
          let d = 1e9
          let to
          for (const p of pts) {
            const dx = Math.max(x - 4 - p[0], 0, p[0] - x - w - 4)
            const dy = Math.max(y - h - p[1], 0, p[1] - y - 6)
            const z = dx * dx + dy * dy
            if (z < d) {
              d = z
              to = p
            }
          }
          c += Math.abs(Math.sqrt(d) - 14)
          if (c < m && !aim) {
            const a = [
              Math.max(x - 3, Math.min(x + w + 3, to[0])),
              Math.max(y - h, Math.min(y + 5, to[1])),
            ]
            const N = Math.ceil(Math.sqrt(d) / 6)
            for (let j = 1; j < N; j++) {
              const px = a[0] + ((to[0] - a[0]) * j) / N
              const py = a[1] + ((to[1] - a[1]) * j) / N
              c += 5 * (cells[((py / C) | 0) * cw + ((px / C) | 0)] || 0)
              if (
                used.some(
                  u =>
                    px > u[0] - 4 &&
                    px < u[0] + u[2] + 4 &&
                    py > u[1] - 2 &&
                    py < u[1] + u[3] + 2
                )
              )
                c += 200
            }
            for (const q in spots) {
              const o = spots[q]
              if (o && o[4] && cut(a, to, o[4], o[2])) c += 400
            }
          }
          if (c < m) {
            m = c
            best = [
              x,
              y,
              to,
              w,
              aim
                ? 0
                : [
                    Math.max(x - 3, Math.min(x + w + 3, to[0])),
                    Math.max(y - h, Math.min(y + 5, to[1])),
                  ],
            ]
          }
        }
        if (best) free(best[0], best[1] - h, w, h + 4)
        if (best) best[5] = m
        return (spots[s] = best)
      }
      // the spots found last, each moved along with the nearest point of its branch
      const follow = name => {
        const t = spots[name]
        if (!t) return null
        const [k0, x0, y0] = spots.view
        const x = ((t[2][0] - x0) / k0) * k + tx
        const y = ((t[2][1] - y0) / k0) * k + ty
        return [t[0] + x - t[2][0], t[1] + y - t[2][1], [x, y], t[3]]
      }
      if (k < 0.9) {
        g.font = '700 20px ' + f
        // a smaller branch marked as a main one gets the same kind of label
        const main = [
          ...[0, 1, 2, 3].map(b => [SURNAMES[b], by[b], col.c[b]]),
          ...kin
            .map((q, j) => [q.name, q.L, col.kin[j], q.main])
            .filter(q => q[3]),
        ]
        const small = kin.map((q, j) => (q.main ? -1 : j)).filter(j => j >= 0)
        for (const [s, A, color] of main) {
          if (A.length) {
            const c = A.reduce(
              (s, i) => [s[0] + sx(i) / A.length, s[1] + sy(i) / A.length],
              [0, 0]
            )
            const t = moving
              ? follow(s)
              : spot(s, A, 20, [
                  c[0] + (c[0] - sx(CENTER)) * 0.8,
                  c[1] + (c[1] - sy(CENTER)) * 0.8,
                ])
            if (t) {
              text(s, t[0], t[1], age ? col.ink : color)
              g.globalAlpha = 1
            }
          }
        }
        g.font = '700 15px ' + f
        const place = q =>
          moving
            ? follow(q.name)
            : spot(q.name, q.S && q.S.length ? q.S : q.L, 14)
        // the order they are placed in matters where they are neighbors: keep the order that comes out clearest
        if (!moving && (spots.key !== key || !spots.set)) {
          const base = used.length
          let m = 1e9
          let keep
          for (const o of [
            small,
            [...small].reverse(),
            [...small.slice(1), ...small.slice(0, 1)],
          ]) {
            let c = 0
            for (const j of o) delete spots[kin[j].name]
            for (const j of o) {
              const t = place(kin[j])
              c += t ? t[5] : 500
              if (t)
                for (const j2 of o) {
                  const v = spots[kin[j2].name]
                  if (
                    v &&
                    v !== t &&
                    v[4] &&
                    hits(v[4], v[2], t[0] - 3, t[1] - 14, t[3] + 6, 20)
                  )
                    c += 300
                }
            }
            used.length = base
            if (c < m) {
              m = c
              keep = small.map(j => spots[kin[j].name])
            }
          }
          small.forEach((j, i) => (spots[kin[j].name] = keep[i]))
          spots.set = 1
        }
        for (const kj of small) {
          const q = kin[kj]
          const t = place(q)
          if (!t) continue
          const [x, y, to, w] = t
          // a short line from the label to its branch
          g.strokeStyle = age ? col.ink : col.kin[kj]
          g.lineWidth = 1.2
          g.beginPath()
          g.moveTo(
            Math.max(x - 3, Math.min(x + w + 3, to[0])),
            Math.max(y - 14, Math.min(y + 5, to[1]))
          )
          g.lineTo(to[0], to[1])
          g.stroke()
          text(q.name, x, y, age ? col.ink : col.kin[kj])
          g.globalAlpha = 1
        }
      }
      if (sel >= 0) {
        g.font = '500 13px ' + f
        name(sel, true)
        for (const i of path) if (i < n && i !== sel) name(i)
      }
      g.font = '13px ' + f
      if (k > 0.75) {
        for (let i = 0; i < n; i++) if (direct(i)) name(i)
        if (k > 1.3) for (let i = 0; i < n; i++) if (!direct(i)) name(i)
      }
    }
  }
  function near(x, y, R = 18) {
    let m = -1
    let d = R * R
    for (let i = 0; i < n; i++) {
      const a = sx(i) - x
      const b = sy(i) - y
      const q = a * a + b * b
      if (q < d) {
        d = q
        m = i
      }
    }
    return m
  }
  // who belongs to each couple
  const couple = {}
  for (const e of E) if (!e[2]) (couple[e[1]] ??= []).push(e[0])
  // what the pointer is on: the dot under it, else the line under it, else whichever is nearer. A dot close to a limb doesn't take the limb's place
  function under(x, y) {
    const [rs, ra] = sizes()
    let dot = -1
    let dd = 1e9
    for (let i = 0; i < n; i++) {
      const a = sx(i) - x
      const b = sy(i) - y
      if (a > 40 || a < -40 || b > 40 || b < -40) continue
      const q = Math.hypot(a, b) - (direct(i) ? ra : rs)
      if (q < dd) {
        dd = q
        dot = i
      }
    }
    let best = null
    let ld = 1e9
    let lw = 0
    let lr = 0
    for (const e of tree) {
      const a = sx(e[0])
      const b = sy(e[0])
      const u = sx(e[1]) - a
      const v = sy(e[1]) - b
      const l = u * u + v * v || 1
      const t = Math.max(0, Math.min(1, ((x - a) * u + (y - b) * v) / l))
      const r = Math.hypot(a + u * t - x, b + v * t - y)
      if (r > 20) continue
      const h = heavy(e)
      const w = Math.max(h ? 1.3 : 0.6, limbW(people(e)))
      const q = Math.max(0, r - w / 2 - 1)
      const z = w + (h ? 100 : 0)
      if (q < ld || (q === ld && (z > lw || (z === lw && r < lr)))) {
        ld = q
        lw = z
        lr = r
        best = e
      }
    }
    const big = lw >= 2.5
    if (
      dot >= 0 &&
      (dd <= (big ? 0 : 1) || (!(big && ld === 0) && dd < 18 && dd - 3 <= ld))
    )
      return [dot, dot]
    // a line stands for everyone beyond it. Its outer end can be a couple; a line from one of the two to the pair counts as that person
    if (best && ld < 9) {
      const m = far(best)
      return [-1, m >= n && (couple[m] || []).includes(up(m)) ? up(m) : m]
    }
    return dd < 18 ? [dot, dot] : [-1, near(x, y, 45)]
  }

  // the parents each person was born to, for telling the home person's direct ancestors
  const parentsOf = i =>
    E.filter(e => e[2] && e[1] === i).flatMap(e => couple[e[0]] || [])
  let home = -1
  let direct0 = new Map()
  function setHome(id) {
    const i = P.findIndex(p => p[0] === id)
    if (i === home) return
    home = i
    direct0 = new Map()
    if (i >= 0) {
      let row = [i]
      for (let q = 1; row.length && q < 60; q++) {
        row = [...new Set(row.flatMap(parentsOf))].filter(j => !direct0.has(j))
        for (const j of row) direct0.set(j, q)
      }
    }
    trace()
  }
  // the line from the chosen person to the home person along the drawn lines: both go toward the center until they meet
  function trace() {
    path = new Set()
    route = []
    if (sel >= 0) {
      const a = []
      const b = []
      for (let u = sel; u >= 0; u = up(u)) a.push(u)
      for (let u = home; u >= 0; u = up(u)) b.push(u)
      const at = new Set(b)
      const m = a.findIndex(u => at.has(u))
      route =
        home < 0 || m < 0
          ? a
          : [...a.slice(0, m + 1), ...b.slice(0, b.indexOf(a[m])).reverse()]
      if (route.length < 2) route = []
      path = new Set(route)
    }
    draw()
  }
  function select(id, go) {
    // people whom the user may not see have no ID
    const i = id ? P.findIndex(p => p[0] === id) : -1
    sel = i
    trace()
    if (go && i >= 0) {
      k = Math.max(k, 0.8)
      center(i)
    }
  }
  function center(i) {
    tx = W / 2 - pos[i][0] * k
    ty = H / 2 - pos[i][1] * k
    draw()
  }
  const describe = i => ({
    id: P[i][0],
    name: P[i][1] || '',
    life: life(P[i]),
    estimate: est(i) && P[i][8] ? P[i][9] || P[i][8] : null,
    ancestor: direct0.get(i) ?? 0,
    generation:
      P[i][4] === null || home < 0 || P[home][4] === null
        ? null
        : P[i][4] - P[home][4],
  })
  function zoom(f, x = W / 2, y = H / 2) {
    const q = Math.max(0.02, Math.min(8, k * f))
    f = q / k
    tx = x - (x - tx) * f
    ty = y - (y - ty) * f
    k = q
    move()
  }
  // pointer: drag to pan, pinch to zoom, tap to choose
  const pts = new Map()
  let moved = 0
  let pinched = false
  const at = e => {
    const r = c.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top]
  }
  const leave = () => {
    onHover(null)
    if (lit >= 0) {
      lit = sub = -1
      draw()
    }
  }
  const listeners = {
    pointerdown(e) {
      c.setPointerCapture(e.pointerId)
      pts.set(e.pointerId, at(e))
      if (pts.size === 1) {
        moved = 0
        pinched = false
      } else pinched = true
    },
    pointermove(e) {
      const p = at(e)
      const o = pts.get(e.pointerId)
      if (o) {
        if (pts.size === 1) {
          tx += p[0] - o[0]
          ty += p[1] - o[1]
          moved += Math.hypot(p[0] - o[0], p[1] - o[1])
        } else {
          const q = [...pts].find(z => z[0] !== e.pointerId)[1]
          zoom(
            Math.hypot(p[0] - q[0], p[1] - q[1]) /
              Math.max(1, Math.hypot(o[0] - q[0], o[1] - q[1])),
            (p[0] + q[0]) / 2,
            (p[1] + q[1]) / 2
          )
        }
        pts.set(e.pointerId, p)
        move()
        return
      }
      if (e.pointerType === 'touch') return
      let b
      ;[hov, b] = under(...p)
      // on a line, light up the branch it leads to; between dots, stay with the nearest branch so the highlight doesn't flicker
      const v = b < 0 ? -1 : grp[b]
      const z = b < 0 ? -1 : subOf(b)
      if (v !== lit || z !== sub) {
        lit = v
        sub = z
        draw()
      }
      c.style.cursor = hov < 0 ? 'grab' : 'pointer'
      if (b < 0) {
        onHover(null)
        return
      }
      let branchInfo = null
      if (v >= 0) {
        const top = z < 0 || up(z) < 0 || grp[up(z)] !== v
        if ((top && v !== CLOSE) || z < 0)
          branchInfo = {name: GROUPS[v], people: members[v]}
        else {
          const pair =
            z < n
              ? [z]
              : (couple[z] || [])
                  .slice()
                  .sort(
                    (a, b) =>
                      (P[b][10] === P[up(z)][10]) - (P[a][10] === P[up(z)][10])
                  )
          const y = pair[0]
          branchInfo = {
            name: P[y][10] || P[y][1],
            people: count[z],
            within: v !== CLOSE && P[y][10] !== GROUPS[v] ? GROUPS[v] : null,
            start: z === hov ? null : pair.map(i => P[i][1]),
          }
        }
      }
      onHover({branch: branchInfo, person: hov >= 0 ? describe(hov) : null})
    },
    pointerup(e) {
      if (pts.delete(e.pointerId) && !pts.size && !pinched && moved < 6) {
        const i = near(...at(e))
        if (i < 0) onDeselect()
        else if (P[i][0]) onSelect(P[i][0])
      }
    },
    pointercancel(e) {
      pts.delete(e.pointerId)
    },
    pointerleave: leave,
    wheel(e) {
      e.preventDefault()
      zoom(Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), ...at(e))
    },
  }
  for (const [type, f] of Object.entries(listeners))
    c.addEventListener(type, f, {passive: false})
  let first = true
  return {
    setHome,
    select,
    describe,
    route: () => route.filter(i => i < n).map(describe),
    personName: id => P.find(p => p[0] === id)?.[1],
    setAge(on) {
      if (age !== on) {
        age = on
        draw()
      }
    },
    setDark(on, background = '') {
      const color = /^#[0-9a-f]{6}$/i.test(background) ? background : ''
      if (isDark !== on || page !== color) {
        isDark = on
        page = color
        theme()
        draw()
      }
    },
    resize(width, height) {
      const r = devicePixelRatio || 1
      W = width
      H = height
      c.width = W * r
      c.height = H * r
      if (!W || !H) return
      if (first) {
        first = false
        fit()
      } else draw()
    },
    ramp: () =>
      `linear-gradient(90deg,${RAMP[dark() ? 'dark' : 'light']
        .map((q, i) => `${q} ${(((RY[i] - Y0) / (Y1 - Y0)) * 100).toFixed(1)}%`)
        .join()})`,
    firstYear: Y0,
    lastYear: Y1,
    find: words =>
      P.map((p, i) => i)
        .filter(
          i =>
            P[i][0] &&
            words.every(t => `${P[i][1]} ${P[i][0]}`.toLowerCase().includes(t))
        )
        .map(describe),
    // what the zoom buttons and keys of the family tree page call
    viewport: {
      zoomBy: f => zoom(f),
      panBy(x, y) {
        tx += x
        ty += y
        move()
      },
      fit,
      centreRoot() {
        const i = sel >= 0 ? sel : CENTER
        center(i)
      },
    },
    destroy() {
      cancelAnimationFrame(raf)
      clearTimeout(rest)
      for (const [type, f] of Object.entries(listeners))
        c.removeEventListener(type, f)
    },
  }
}
