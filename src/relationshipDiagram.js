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
each edge is {from, to, kind}, where from and to are node indexes and kind is
'blood' or 'marriage'.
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
export function subLabel(node, index, count) {
  if (index === 0 || index === count - 1 || node.label.includes(' of ')) {
    return ''
  }
  return node.label
}

// The route that a relationship label belongs to: the first route whose
// last step carries the label, else the first route with no marriage in it
// (a blood relationship), else the first route
export function routeFor(paths, label, blood) {
  const list = paths || []
  return (
    list.find(p => label && p.steps?.at(-1)?.relationship_string === label) ||
    (blood ? list.find(p => !p.steps?.some(s => s.link === 'spouse')) : null) ||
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
