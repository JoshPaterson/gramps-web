import {describe, it, expect, vi} from 'vitest'
import {
  areHalfSiblings,
  halfLabel,
  markHalf,
  siblingTurn,
} from '../../src/halfRelationship.js'

const child = (ref, frel = 'Birth', mrel = 'Birth') => ({ref, frel, mrel})
const family = (handle, father, mother, ...children) => ({
  handle,
  father_handle: father,
  mother_handle: mother,
  child_ref_list: children,
})

// Gran had Mum with Gramps and Uncle with Other
const first = family('F1', 'gramps', 'gran', child('mum'), child('aunt'))
const second = family('F2', 'other', 'gran', child('uncle'))

const step = (handle, link, label) => ({
  handle,
  link,
  relationship_string: label,
})
const viaGran = [
  step('me', null, ''),
  step('mum', 'parent', 'mother'),
  step('gran', 'parent', 'grandmother'),
  step('uncle', 'child', 'uncle'),
  step('cousin', 'child', 'first cousin'),
]
const viaAunt = [
  step('me', null, ''),
  step('mum', 'parent', 'mother'),
  step('aunt', 'sibling', 'aunt'),
]

describe('halfLabel', () => {
  it('adds half to one word with a hyphen and to several with a space', () => {
    expect(halfLabel('aunt')).toBe('half-aunt')
    expect(halfLabel('uncle-in-law')).toBe('half-uncle-in-law')
    expect(halfLabel('first cousin')).toBe('half first cousin')
  })

  it('leaves labels that say half or step, and missing ones', () => {
    expect(halfLabel('half-brother')).toBe('half-brother')
    expect(halfLabel('stepuncle')).toBe('stepuncle')
    expect(halfLabel('')).toBe('')
    expect(halfLabel(null)).toBe(null)
  })
})

describe('siblingTurn', () => {
  it('finds the siblings across a link or around a parent', () => {
    expect(siblingTurn(viaGran)).toEqual([3, 'mum', 'uncle'])
    expect(siblingTurn(viaAunt)).toEqual([2, 'mum', 'aunt'])
  })

  it('is null for a chain that only goes up or down', () => {
    expect(siblingTurn(viaGran.slice(0, 3))).toBe(null)
    expect(siblingTurn(undefined)).toBe(null)
  })
})

describe('areHalfSiblings', () => {
  it('needs one shared parent and one known to differ', () => {
    expect(areHalfSiblings('mum', 'uncle', [first, second])).toBe(true)
    expect(areHalfSiblings('mum', 'aunt', [first, second])).toBe(false)
  })

  it('is false when the other parent is unknown', () => {
    const unknown = family('F2', '', 'gran', child('uncle'))
    expect(areHalfSiblings('mum', 'uncle', [first, unknown])).toBe(false)
  })

  it('counts birth parents only', () => {
    // gramps adopted his stepson: same family, half brother
    const mixed = family(
      'F1',
      'gramps',
      'gran',
      child('mum'),
      child('uncle', 'Adopted', 'Birth')
    )
    expect(areHalfSiblings('mum', 'uncle', [mixed])).toBe(true)
    // two families of the same parents are not half
    const again = family('F3', 'gramps', 'gran', child('uncle'))
    expect(areHalfSiblings('mum', 'uncle', [first, again])).toBe(false)
  })
})

describe('markHalf', () => {
  const objects = {
    people: [
      {handle: 'mum', parent_family_list: ['F1']},
      {handle: 'uncle', parent_family_list: ['F2']},
      {handle: 'aunt', parent_family_list: ['F1']},
    ],
    families: [first, second],
  }
  const fetchObjects = vi.fn(async (endpoint, handles) =>
    objects[endpoint].filter(o => handles.includes(o.handle))
  )

  it('marks only the relationships past half siblings', async () => {
    const [half, full] = await markHalf([viaGran, viaAunt], fetchObjects)
    expect(half.map(s => s.relationship_string)).toEqual([
      '',
      'mother',
      'grandmother',
      'half-uncle',
      'half first cousin',
    ])
    expect(full).toBe(viaAunt)
    expect(fetchObjects).toHaveBeenCalledTimes(2)
  })

  it('fetches nothing without siblings on a chain', async () => {
    fetchObjects.mockClear()
    const chains = [viaGran.slice(0, 3)]
    expect(await markHalf(chains, fetchObjects)).toBe(chains)
    expect(fetchObjects).not.toHaveBeenCalled()
  })
})
