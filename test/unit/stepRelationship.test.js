import {describe, it, expect, vi} from 'vitest'
import {
  describeStep,
  marriedParents,
  throughMarriage,
} from '../../src/stepRelationship.js'

const step = (handle, link, label = '') => ({
  handle,
  link,
  relationship_string: label,
})

const family = (father, mother, ref, frel, mrel) => ({
  handle: 'F',
  father_handle: father,
  mother_handle: mother,
  child_ref_list: [{ref, frel, mrel}],
})

const fetcher = (child, ...families) =>
  vi.fn(async endpoint =>
    endpoint === 'people'
      ? [{handle: child, parent_family_list: ['F']}]
      : families
  )

const shape = steps => steps.map(s => [s.handle, s.link])

describe('marriedParents', () => {
  it('finds the birth parent of a stepchild', () => {
    const found = f => [...marriedParents([f])]
    expect(found(family('s', 'm', 'c', 'Stepchild', 'Birth'))).toEqual([
      ['s,c', 'm'],
    ])
    expect(found(family('f', 's', 'c', 'Birth', 'Stepchild'))).toEqual([
      ['s,c', 'f'],
    ])
    // no birth parent beside the step-parent
    expect(found(family('s', null, 'c', 'Stepchild', ''))).toEqual([])
    expect(found(family('s', 'm', 'c', 'Stepchild', 'Adopted'))).toEqual([])
    // adoptive parents are not step-parents
    expect(found(family('s', 'm', 'c', 'Adopted', 'Birth'))).toEqual([])
  })
})

describe('throughMarriage', () => {
  const stepfather = family('s', 'm', 'c', 'Stepchild', 'Birth')

  it('goes up through the birth parent', async () => {
    const [steps] = await throughMarriage(
      [[step('c', null), step('s', 'parent'), step('g', 'parent')]],
      fetcher('c', stepfather)
    )
    expect(shape(steps)).toEqual([
      ['c', null],
      ['m', 'parent'],
      ['s', 'spouse'],
      ['g', 'parent'],
    ])
  })

  it('goes down through the birth parent', async () => {
    const [steps] = await throughMarriage(
      [[step('s', null), step('c', 'child')]],
      fetcher('c', stepfather)
    )
    expect(shape(steps)).toEqual([
      ['s', null],
      ['m', 'spouse'],
      ['c', 'child'],
    ])
  })

  it('leaves other links and passes no one twice', async () => {
    const birth = [[step('c', null), step('m', 'parent')]]
    expect(await throughMarriage(birth, fetcher('c', stepfather))).toEqual(
      birth
    )
    const around = [[step('m', null), step('c', 'child'), step('s', 'parent')]]
    expect(await throughMarriage(around, fetcher('c', stepfather))).toEqual(
      around
    )
    const none = fetcher('c')
    const across = [[step('a', null), step('b', 'spouse')]]
    expect(await throughMarriage(across, none)).toBe(across)
    expect(none).not.toHaveBeenCalled()
  })
})

describe('describeStep', () => {
  const upToStepfather = [
    step('a', null),
    step('f', 'parent', 'father'),
    step('g', 'parent', 'grandfather'),
    step('m', 'parent'),
    step('s', 'spouse', 'great stepgrandfather'),
  ]

  it('describes an ancestor of a step-parent from the step-parent', async () => {
    const steps = [
      ...upToStepfather,
      step('t', 'parent', 'second great stepgrandfather'),
      step('u', 'parent', 'third great stepgrandfather'),
    ]
    const fetchSteps = vi.fn(async () => [
      step('s', null),
      step('t', 'parent', 'father'),
      step('u', 'parent', 'grandfather'),
    ])
    const {label, steps: named} = await describeStep(steps, fetchSteps)
    expect(fetchSteps).toHaveBeenCalledWith('s', 'u')
    expect(label).toBe('grandfather of great stepgrandfather')
    expect(named.slice(4).map(s => s.relationship_string)).toEqual([
      'great stepgrandfather',
      '',
      label,
    ])
  })

  it('describes a descendant of a stepchild from the stepchild', async () => {
    const steps = [
      step('a', null),
      step('b', 'sibling', 'brother'),
      step('w', 'spouse', 'sister-in-law'),
      step('c', 'child', 'stepnephew'),
      step('d', 'child', 'grandstepnephew'),
    ]
    const fetchSteps = async () => [step('c', null), step('d', 'child', 'son')]
    expect((await describeStep(steps, fetchSteps)).label).toBe(
      'son of stepnephew'
    )
  })

  it('keeps short names and those that are not step', async () => {
    const fetchSteps = vi.fn()
    const kept = async (...steps) =>
      (await describeStep([step('a', null), ...steps], fetchSteps)).label
    expect(await kept(...upToStepfather.slice(1))).toBe('great stepgrandfather')
    expect(
      await kept(
        step('m', 'parent'),
        step('s', 'spouse', 'stepfather'),
        step('g', 'parent', 'stepgrandfather')
      )
    ).toBe('stepgrandfather')
    expect(await kept(step('f', 'parent', 'father'))).toBe('father')
    expect(fetchSteps).not.toHaveBeenCalled()
  })
})
