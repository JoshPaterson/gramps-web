/*
Layout of the small diagram of a route between two people. A route is a
list of steps as served by /api/relations/.../paths: the first person, then
each person with the link from the one before (parent, child, sibling or
spouse) and their relationship to the first person.

People are placed on a grid: a row per generation and a column per straight
stretch of the route. Going up or down keeps the column until the route
turns (up then down, or down then up); a sibling or spouse is placed in the
next column on the same row.
*/

export const LINKS = {
  parent: 'parent',
  child: 'child',
  sibling: 'sibling',
  spouse: 'spouse',
}

/*
Returns {nodes, edges, cols, rows}. Each node is {handle, col, row, label};
each edge is {from, to, kind, across}, where from and to are node indexes,
kind is 'blood' or 'marriage' and across is true for a sibling or spouse
(drawn side by side) and false for a parent or child.
*/
export function layoutRoute(steps) {
  const nodes = []
  const edges = []
  let col = 0
  let row = 0
  let direction = null
  ;(steps || []).forEach((step, index) => {
    if (index > 0) {
      const {link} = step
      if (link === LINKS.sibling || link === LINKS.spouse) {
        col += 1
        direction = null
      } else if (link === LINKS.parent || link === LINKS.child) {
        const next = link === LINKS.parent ? 'up' : 'down'
        if (direction && direction !== next) {
          col += 1
        }
        direction = next
        row += next === 'up' ? -1 : 1
      }
      edges.push({
        from: index - 1,
        to: index,
        kind: link === LINKS.spouse ? 'marriage' : 'blood',
        across: link === LINKS.sibling || link === LINKS.spouse,
      })
    }
    nodes.push({
      handle: step.handle,
      col,
      row,
      label: step.relationship_string || '',
    })
  })
  const top = Math.min(0, ...nodes.map(n => n.row))
  nodes.forEach(n => {
    // eslint-disable-next-line no-param-reassign
    n.row -= top
  })
  return {
    nodes,
    edges,
    cols: nodes.length ? Math.max(...nodes.map(n => n.col)) + 1 : 0,
    rows: nodes.length ? Math.max(...nodes.map(n => n.row)) + 1 : 0,
  }
}

// The short relationship to show under a name: none for the two ends of
// the route, and none for a chained description
export function subLabel(node, isEnd) {
  if (isEnd || node.label.includes(' of ')) {
    return ''
  }
  return node.label
}

/*
Several routes between the same two people in one layout. The route with the
most parent and child links is laid out first, as by layoutRoute, and each
other route is added to it. A person on more than one route appears once.
A stretch of an added route that passes through someone already placed
takes their column and generation; any other stretch gets a new column just
right of the person it branches from. The generations of two routes need not
agree (a man may marry his cousin's daughter), so a line may span more than
one row. Returns the same shape as layoutRoute.
*/
export function layoutRoutes(routes) {
  const vertical = route =>
    route.filter(s => s.link === LINKS.parent || s.link === LINKS.child).length
  const list = (routes || [])
    .filter(r => r?.length)
    .map((route, order) => ({route, order}))
    .sort((a, b) => vertical(b.route) - vertical(a.route) || a.order - b.order)
    .map(item => item.route)
  if (list.length < 2) {
    return layoutRoute(list[0] || [])
  }
  const base = layoutRoute(list[0])
  const nodes = base.nodes.map(n => ({...n}))
  const edges = [...base.edges]
  const indexOf = new Map(nodes.map((n, i) => [n.handle, i]))
  const edgeKeys = new Set(
    edges.map(e => [nodes[e.from].handle, nodes[e.to].handle].sort().join())
  )
  let branch = 0
  for (const route of list.slice(1)) {
    const raw = layoutRoute(route)
    for (let col = 0; col < raw.cols; col += 1) {
      const stretch = raw.nodes.filter(n => n.col === col)
      const shared = stretch.find(n => indexOf.has(n.handle))
      let place
      if (shared) {
        const at = nodes[indexOf.get(shared.handle)]
        place = {col: at.col, shift: at.row - shared.row}
      } else {
        // branch off the person before the stretch
        const before = raw.nodes[raw.nodes.indexOf(stretch[0]) - 1]
        const at = nodes[indexOf.get(before.handle)]
        branch += 1
        place = {col: at.col + branch / 100, shift: at.row - before.row}
      }
      stretch.forEach(n => {
        if (!indexOf.has(n.handle)) {
          indexOf.set(n.handle, nodes.length)
          nodes.push({...n, col: place.col, row: n.row + place.shift})
        }
      })
    }
    raw.edges.forEach(e => {
      const a = raw.nodes[e.from].handle
      const b = raw.nodes[e.to].handle
      const key = [a, b].sort().join()
      if (!edgeKeys.has(key)) {
        edgeKeys.add(key)
        edges.push({...e, from: indexOf.get(a), to: indexOf.get(b)})
      }
    })
  }
  const top = Math.min(...nodes.map(n => n.row))
  // columns in use, numbered from the left without gaps
  const used = [...new Set(nodes.map(n => n.col))].sort((a, b) => a - b)
  nodes.forEach(n => {
    // eslint-disable-next-line no-param-reassign
    n.row -= top
    // eslint-disable-next-line no-param-reassign
    n.col = used.indexOf(n.col)
  })
  return {
    nodes,
    edges,
    cols: used.length,
    rows: Math.max(...nodes.map(n => n.row)) + 1,
  }
}

// The relationships of a child to a parent that are drawn dashed
const NON_BIRTH = ['Stepchild', 'Adopted', 'Foster']

export const linkKey = (parent, child) => `${parent},${child}`

// The handles of the people on the routes that are linked to a parent
export function childrenOnRoutes(routes) {
  const children = new Set()
  for (const route of routes || []) {
    route.forEach(({handle, link}, i) => {
      if (i > 0 && link === LINKS.parent) {
        children.add(route[i - 1].handle)
      } else if (i > 0 && link === LINKS.child) {
        children.add(handle)
      }
    })
  }
  return [...children]
}

// The step, adoptive and foster links in the given families, as a set to
// look up with isNonBirthLink. A child can be in several families with the
// same parent: a birth link in any of them counts.
export function nonBirthLinks(families, relations = NON_BIRTH) {
  const found = new Set()
  const others = new Set()
  for (const family of families || []) {
    for (const {ref, frel, mrel} of family.child_ref_list || []) {
      for (const [parent, relation] of [
        [family.father_handle, frel],
        [family.mother_handle, mrel],
      ]) {
        if (parent) {
          const links = relations.includes(relation) ? found : others
          links.add(linkKey(parent, ref))
        }
      }
    }
  }
  return new Set([...found].filter(key => !others.has(key)))
}

// Whether an edge of a layout is a link in the set from nonBirthLinks
export function isNonBirthLink({nodes, edges}, index, links) {
  const {from, to, across} = edges[index]
  if (across) {
    return false
  }
  const [a, b] = [nodes[from], nodes[to]]
  const [parent, child] = a.row < b.row ? [a, b] : [b, a]
  return links.has(linkKey(parent.handle, child.handle))
}

// Whether a route is one between blood relatives: up to a common ancestor,
// at most one link across to a sibling, then down. Going down to a child and
// up to their other parent joins a couple, though no link is a marriage.
export function isBloodRoute(steps) {
  let up = true
  return (steps || []).slice(1).every(({link}) => {
    const allowed =
      link === LINKS.child ||
      (up && (link === LINKS.parent || link === LINKS.sibling))
    up = up && link === LINKS.parent
    return allowed
  })
}

// The route that a relationship label belongs to: the first route whose
// last step carries the label (between blood relatives, for a blood
// relationship), else for a blood relationship the first route between
// blood relatives, else for any other the first route; null if none fits
export function routeFor(paths, label, blood) {
  const list = (paths || []).filter(p => !blood || isBloodRoute(p.steps))
  return (
    list.find(p => label && p.steps?.at(-1)?.relationship_string === label) ||
    list[0] ||
    null
  )
}

/*
The width of each column: wide enough for the widest text in it, from
`textWidth(node)`, plus `pad`, within [min, max]. Returns {widths, lefts},
`lefts` being each column's left edge with `gap` between columns.
*/
export function columnLayout(nodes, cols, textWidth, {pad, min, max, gap}) {
  const widths = Array(cols).fill(min)
  for (const node of nodes) {
    const width = Math.min(max, Math.ceil(textWidth(node) + pad))
    widths[node.col] = Math.max(widths[node.col], width)
  }
  const lefts = []
  let left = 0
  for (const width of widths) {
    lefts.push(left)
    left += width + gap
  }
  return {widths, lefts}
}
