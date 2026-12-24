import {describe, it, expect} from 'vitest'
import {
  childrenOnRoutes,
  columnLayout,
  isNonBirthLink,
  layoutRoute,
  layoutRoutes,
  nonBirthLinks,
  subLabel,
  isBloodRoute,
  routeFor,
} from '../../src/relationshipDiagram.js'

const step = (handle, link, label = '') => ({
  handle,
  link,
  relationship_string: label,
})

describe('layoutRoute', () => {
  it('places an in-law route on generations and stretches', () => {
    const {nodes, edges, cols, rows} = layoutRoute([
      step('home', null),
      step('parent', 'parent', 'father'),
      step('joan', 'parent', 'grandmother'),
      step('emelius', 'parent', 'great-grandfather'),
      step('augustine', 'spouse', 'stepgreat-grandmother'),
      step('sister', 'sibling'),
      step('child', 'child'),
      step('millicent', 'child'),
      step('everett', 'spouse'),
    ])
    expect(nodes.map(n => [n.handle, n.col, n.row])).toEqual([
      ['home', 0, 3],
      ['parent', 0, 2],
      ['joan', 0, 1],
      ['emelius', 0, 0],
      ['augustine', 1, 0],
      ['sister', 2, 0],
      ['child', 2, 1],
      ['millicent', 2, 2],
      ['everett', 3, 2],
    ])
    expect(edges.map(e => e.kind)).toEqual([
      'blood',
      'blood',
      'blood',
      'marriage',
      'blood',
      'blood',
      'blood',
      'marriage',
    ])
    expect([cols, rows]).toEqual([4, 4])
  })

  it('turns into a new column at a common ancestor', () => {
    const {nodes} = layoutRoute([
      step('me', null),
      step('mom', 'parent'),
      step('grandpa', 'parent'),
      step('uncle', 'child'),
      step('cousin', 'child'),
    ])
    expect(nodes.map(n => [n.col, n.row])).toEqual([
      [0, 2],
      [0, 1],
      [0, 0],
      [1, 1],
      [1, 2],
    ])
  })

  it('handles an empty route', () => {
    expect(layoutRoute([])).toEqual({nodes: [], edges: [], cols: 0, rows: 0})
  })
})

describe('subLabel', () => {
  it('shows short labels between the ends only', () => {
    const node = label => ({label})
    expect(subLabel(node('father'), true)).toBe('')
    expect(subLabel(node('father'), false)).toBe('father')
    expect(subLabel(node('sister of stepmother'), false)).toBe('')
  })
})

describe('isBloodRoute', () => {
  const route = (...links) => [null, ...links].map(link => ({link}))
  it('goes up, across once, then down', () => {
    expect(isBloodRoute(route('parent', 'parent', 'child'))).toBe(true)
    expect(isBloodRoute(route('parent', 'sibling', 'child'))).toBe(true)
    expect(isBloodRoute(route('child', 'child'))).toBe(true)
  })
  it('does not pass through a couple', () => {
    expect(isBloodRoute(route('spouse'))).toBe(false)
    expect(isBloodRoute(route('parent', 'spouse'))).toBe(false)
    expect(isBloodRoute(route('child', 'parent'))).toBe(false)
    expect(isBloodRoute(route('sibling', 'parent'))).toBe(false)
  })
})

describe('routeFor', () => {
  const blood = {steps: [step('a', null), step('b', 'parent', 'father')]}
  const inLaw = {
    steps: [step('a', null), step('c', 'spouse', 'wife'), step('b', 'parent')],
  }
  it('finds the route ending in the label', () => {
    expect(routeFor([inLaw, blood], 'father', true)).toBe(blood)
  })
  it('falls back to a route without marriages for a blood label', () => {
    expect(routeFor([inLaw, blood], 'something else', true)).toBe(blood)
    expect(routeFor([inLaw, blood], 'something else', false)).toBe(inLaw)
    expect(routeFor([], 'x', true)).toBe(null)
    // no route without a marriage: none for a blood relationship
    expect(routeFor([inLaw], 'father', true)).toBe(null)
  })
})

describe('columnLayout', () => {
  it('widens a column to its widest text, within bounds', () => {
    const nodes = [
      {col: 0, t: 50},
      {col: 0, t: 150},
      {col: 1, t: 10},
      {col: 2, t: 900},
    ]
    const {widths, lefts} = columnLayout(nodes, 3, n => n.t, {
      pad: 20,
      min: 100,
      max: 300,
      gap: 40,
    })
    expect(widths).toEqual([170, 100, 300])
    expect(lefts).toEqual([0, 210, 350])
  })
})

describe('layoutRoutes', () => {
  // a sister-in-law who is also a first cousin once removed: the brother
  // married a woman a generation below him
  const marriage = [
    step('me', null),
    step('brother', 'sibling', 'brother'),
    step('carol', 'spouse', 'sister-in-law'),
  ]
  const blood = [
    step('me', null),
    step('mom', 'parent', 'mother'),
    step('grandpa', 'parent', 'grandfather'),
    step('uncle', 'child', 'uncle'),
    step('cousin', 'child', 'first cousin'),
    step('carol', 'child', 'first cousin once removed'),
  ]

  it('places each person once, on the blood route generations', () => {
    const {nodes, edges, cols, rows} = layoutRoutes([marriage, blood])
    const at = Object.fromEntries(nodes.map(n => [n.handle, [n.col, n.row]]))
    expect(at).toEqual({
      me: [0, 2],
      mom: [0, 1],
      grandpa: [0, 0],
      brother: [1, 2],
      uncle: [2, 1],
      cousin: [2, 2],
      carol: [2, 3],
    })
    expect(edges).toHaveLength(7)
    const spouse = edges.find(e => e.kind === 'marriage')
    expect([nodes[spouse.from].handle, nodes[spouse.to].handle]).toEqual([
      'brother',
      'carol',
    ])
    expect(spouse.across).toBe(true)
    expect([cols, rows]).toEqual([3, 4])
  })

  it('lays out one route like layoutRoute', () => {
    expect(layoutRoutes([blood])).toEqual(layoutRoute(blood))
  })
})

describe('nonBirthLinks', () => {
  const route = [
    step('me', null),
    step('mom', 'parent'),
    step('stepgrandpa', 'parent'),
    step('uncle', 'child'),
    step('aunt', 'spouse'),
  ]
  const family = (father, mother, ...children) => ({
    father_handle: father,
    mother_handle: mother,
    child_ref_list: children.map(([ref, frel, mrel]) => ({ref, frel, mrel})),
  })

  it('lists the people on the lower end of a parent link', () => {
    expect(childrenOnRoutes([route])).toEqual(['me', 'mom', 'uncle'])
    expect(childrenOnRoutes([])).toEqual([])
  })

  it('finds the step, adoptive and foster links of a layout', () => {
    const links = nonBirthLinks([
      family('dad', 'mom', ['me', 'Adopted', 'Birth']),
      family(
        'stepgrandpa',
        'grandma',
        ['mom', 'Stepchild', 'Birth'],
        ['uncle', 'Birth', 'Birth']
      ),
    ])
    const layout = layoutRoute(route)
    expect(
      layout.edges.map((_, i) => isNonBirthLink(layout, i, links))
    ).toEqual([false, true, false, false])
    expect([...links]).toEqual(['dad,me', 'stepgrandpa,mom'])
  })

  it('leaves unknown links solid, and lets a birth link win', () => {
    expect(nonBirthLinks([family('a', 'b', ['c', 'Unknown', ''])]).size).toBe(0)
    const step1 = family('a', 'b', ['c', 'Stepchild', 'Foster'])
    const birth = family('a', null, ['c', 'Birth', 'Birth'])
    expect([...nonBirthLinks([step1, birth])]).toEqual(['b,c'])
    expect([...nonBirthLinks([birth, step1])]).toEqual(['b,c'])
  })
})
