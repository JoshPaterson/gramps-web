import {describe, it, expect, afterEach, vi} from 'vitest'
import {
  bloodLinks,
  bloodSearchDepth,
  closestMarriage,
  connectionLabel,
  chainPhrase,
  describeChain,
  farthestLabeled,
  isCouple,
  directChains,
} from '../../src/components/GrampsjsPersonRelationship.js'

const step = (handle, link, label) => ({
  handle,
  link,
  relationship_string: label,
})

// A chain through two marriages has no label; one through a marriage and a
// sibling does
const twoMarriages = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('B', 'spouse', null),
  ],
}
const sisterInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('C', 'sibling', 'sister-in-law'),
  ],
}

// A father-in-law: through the wife to her father
const fatherInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('C', 'parent', 'father-in-law'),
  ],
}
// The wife's first cousin, five links away
const cousinInLaw = {
  steps: [
    step('A', null, ''),
    step('S', 'spouse', 'wife'),
    step('SP', 'parent', 'father-in-law'),
    step('SG', 'parent', 'grandfather-in-law'),
    step('SU', 'child', 'uncle-in-law'),
    step('C', 'child', 'cousin-in-law'),
  ],
}
// A blood relative found as a chain, without a marriage
const cousin = {
  steps: [
    step('A', null, ''),
    step('P', 'parent', 'father'),
    step('G', 'parent', 'grandfather'),
    step('U', 'child', 'uncle'),
    step('C', 'child', 'first cousin'),
  ],
}

// A sixth cousin who is also the great-grandnephew of a great
// stepgrandfather: the chain through the marriage has no name as a whole
const stepGreatGrandnephew = {
  steps: [
    step('A', null, ''),
    step('M', 'parent', 'mother'),
    step('G', 'parent', 'grandmother'),
    step('GG', 'parent', 'great-grandmother'),
    step('SG', 'spouse', 'great stepgrandfather'),
    step('SB', 'sibling', null),
    step('N1', 'child', null),
    step('N2', 'child', null),
    step('C', 'child', null),
  ],
}

describe('bloodLinks', () => {
  it('counts the links of the chain through the common ancestor', () => {
    expect(
      bloodLinks({
        relationship_string: 'first cousin',
        distance_common_origin: 2,
        distance_common_other: 2,
      })
    ).toBe(3)
    expect(
      bloodLinks({
        relationship_string: 'grandfather',
        distance_common_origin: 2,
        distance_common_other: 0,
      })
    ).toBe(2)
  })

  it('returns null without a blood relationship', () => {
    expect(
      bloodLinks({
        relationship_string: '',
        distance_common_origin: -1,
        distance_common_other: -1,
      })
    ).toBe(null)
    expect(bloodLinks({relationship_string: 'brother'})).toBe(null)
    expect(bloodLinks(undefined)).toBe(null)
  })
})

describe('isCouple', () => {
  it('is a named relationship without a common ancestor', () => {
    const relation = (label, distance) => ({
      relationship_string: label,
      distance_common_origin: distance,
      distance_common_other: distance,
    })
    expect(isCouple(relation('husband', -1))).toBe(true)
    expect(isCouple(relation('', -1))).toBe(false)
    expect(isCouple(relation('first cousin', 2))).toBe(false)
    expect(isCouple({relationship_string: 'brother'})).toBe(false)
    expect(isCouple(undefined)).toBe(false)
  })
})

describe('closestMarriage', () => {
  it('returns the first named chain through a marriage', async () => {
    expect(
      await closestMarriage([cousin, twoMarriages, fatherInLaw], 30)
    ).toEqual({label: 'father-in-law', steps: fatherInLaw.steps})
  })

  it('ignores chains as long as the blood relationship', async () => {
    expect(await closestMarriage([fatherInLaw], 2)).toBe(null)
    expect(await closestMarriage([cousin, cousinInLaw], 3)).toBe(null)
    expect(await closestMarriage(undefined, 30)).toBe(null)
  })

  it('describes a chain with no name as a whole', async () => {
    const describe = vi.fn(async steps => ({label: 'described', steps}))
    expect(await closestMarriage([stepGreatGrandnephew], 13)).toBe(null)
    expect(await closestMarriage([stepGreatGrandnephew], 13, describe)).toEqual(
      {label: 'described', steps: stepGreatGrandnephew.steps}
    )
    expect(describe).toHaveBeenCalledTimes(1)
  })
})

describe('connectionLabel', () => {
  it('returns the label of the first chain that has one', () => {
    expect(connectionLabel([twoMarriages, sisterInLaw])).toBe('sister-in-law')
  })

  it('returns an empty string without a labelled chain', () => {
    expect(connectionLabel([twoMarriages])).toBe('')
    expect(connectionLabel([])).toBe('')
    expect(connectionLabel(undefined)).toBe('')
  })
})

function deferred() {
  let settle
  const promise = new Promise(resolve => {
    settle = resolve
  })
  return {promise, resolve: settle}
}

function createElement({
  version = '3.26.0',
  relations = {},
  paths = {},
  people = [],
  families = [],
}) {
  const apiGet = vi.fn(url => {
    if (!url.startsWith('/api/relations/')) {
      return Promise.resolve({
        data: url.startsWith('/api/families/') ? families : people,
      })
    }
    const [, person1, person2, rest] = url.match(
      /^\/api\/relations\/([^/]+)\/([^/?]+)(\/paths)?/
    )
    const key = `${person1}-${person2}`
    if (rest) {
      return paths[key] ?? Promise.resolve({data: []})
    }
    const relation = relations[key] ?? ''
    return Promise.resolve({
      data:
        typeof relation === 'string'
          ? {relationship_string: relation}
          : relation,
    })
  })
  const el = document.createElement('grampsjs-person-relationship')
  el.appState = {
    i18n: {lang: 'en', strings: {}},
    dbInfo: {gramps_webapi: {version}},
    apiGet,
  }
  el.person1 = 'A'
  el.person2 = 'C'
  return {el, apiGet}
}

const blood = (label, origin, other) => ({
  relationship_string: label,
  distance_common_origin: origin,
  distance_common_other: other,
})

const pathCalls = apiGet =>
  apiGet.mock.calls.filter(([url]) => url.includes('/paths'))

const relationCalls = apiGet =>
  apiGet.mock.calls.filter(([url]) => !url.includes('/paths'))

async function settled(el) {
  await vi.waitFor(() => expect(el.loading).toBe(false))
  await el.updateComplete
  return el.shadowRoot.textContent.trim()
}

describe('GrampsjsPersonRelationship', () => {
  let element

  afterEach(() => {
    element?.remove()
  })

  it('shows the relationship through a marriage without a blood relationship', async () => {
    const {el, apiGet} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages, sisterInLaw]})},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('sister-in-law')
    expect(pathCalls(apiGet)[0][0]).toBe(
      '/api/relations/A/C/paths?max=10&locale=en'
    )
  })

  it('keeps a close blood relationship alone', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('grandfather', 2, 0)},
      paths: {'A-C': Promise.resolve({data: [fatherInLaw]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(pathCalls(apiGet).length).toBeGreaterThan(0))
    expect(await settled(el)).toBe('grandfather')
    expect(el.shadowRoot.querySelector('.other')).toBe(null)
  })

  it('shows a closer relationship through a marriage first', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('fifteenth cousin', 16, 15)},
      paths: {'A-C': Promise.resolve({data: [fatherInLaw]})},
    })
    element = el
    document.body.append(el)
    await settled(el)
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('.other')).toBeTruthy()
    )
    expect(el.shadowRoot.textContent.trim()).toMatch(
      /^father-in-law\s+fifteenth cousin$/
    )
    expect(el.shadowRoot.querySelector('.other').textContent).toBe(
      'fifteenth cousin'
    )
  })

  it('describes a closer chain through a marriage that has no name', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('sixth cousin', 7, 7)},
      paths: {
        'A-C': Promise.resolve({data: [stepGreatGrandnephew]}),
        'SG-C': Promise.resolve({
          data: [
            {
              steps: [
                step('SG', null, ''),
                step('SB', 'sibling', 'brother'),
                step('N1', 'child', 'nephew'),
                step('N2', 'child', 'grandnephew'),
                step('C', 'child', 'great-grandnephew'),
              ],
            },
          ],
        }),
      },
    })
    element = el
    document.body.append(el)
    await settled(el)
    await vi.waitFor(() =>
      expect(el.shadowRoot.querySelector('.other')).toBeTruthy()
    )
    expect(el.shadowRoot.textContent.trim()).toMatch(
      /^great-grandnephew of great stepgrandfather\s+sixth cousin$/
    )
  })

  it('loads the blood route when the shortest routes all marry', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('fifteenth cousin', 16, 15)},
      paths: {'A-C': Promise.resolve({data: [fatherInLaw]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() =>
      expect(
        pathCalls(apiGet).some(([url]) => url.includes('blood_only=true'))
      ).toBe(true)
    )
  })

  it('loads the route to an ancestor more than 15 generations back', async () => {
    const steps = [
      step('A', null, ''),
      ...Array.from({length: 21}, (_, i) => step(`P${i}`, 'parent', '')),
      step('C', 'parent', 'twentieth great grandfather'),
    ]
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('twentieth great grandfather', 22, 0)},
    })
    const other = apiGet.getMockImplementation()
    apiGet.mockImplementation(url =>
      url.includes('blood_only=true&depth=22')
        ? Promise.resolve({data: [{steps}]})
        : other(url)
    )
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(el._routes).toHaveLength(1))
    expect(el._routes[0]).toHaveLength(23)
  })

  it('searches between 15 and 30 links for a blood route', () => {
    expect([null, 3, 22, 40].map(bloodSearchDepth)).toEqual([15, 15, 22, 30])
  })

  it('links a couple by their marriage, not through their child', async () => {
    const married = {
      steps: [step('A', null, ''), step('C', 'spouse', 'husband')],
    }
    const throughChild = {
      steps: [
        step('A', null, ''),
        step('S', 'child', 'son'),
        step('C', 'parent', 'husband'),
      ],
    }
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('husband', -1, -1)},
      paths: {'A-C': Promise.resolve({data: [married, throughChild]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(el._routes).toEqual([married.steps]))
    expect(await settled(el)).toBe('husband')
    expect(pathCalls(apiGet)).toHaveLength(1)
  })

  it('does not take a route through a child for the blood route', async () => {
    const throughChild = {
      steps: [
        step('A', null, ''),
        step('S', 'child', 'son'),
        step('H', 'parent', 'husband'),
        step('C', 'parent', 'father-in-law'),
      ],
    }
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('fifteenth cousin', 16, 15)},
      paths: {'A-C': Promise.resolve({data: [fatherInLaw, throughChild]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() =>
      expect(
        pathCalls(apiGet).some(([url]) => url.includes('blood_only=true'))
      ).toBe(true)
    )
    await vi.waitFor(() => expect(el._routes.length).toBeGreaterThan(0))
    expect(el._routes.flat().map(s => s.handle)).not.toContain('H')
  })

  it('describes an ancestor of a step-parent from the step-parent', async () => {
    const direct = {
      steps: [
        step('A', null, ''),
        step('F', 'parent', 'father'),
        step('G', 'parent', 'grandfather'),
        step('S', 'parent', 'great stepgrandfather'),
        step('C', 'parent', 'second great stepgrandfather'),
      ],
    }
    const fromS = {
      steps: [step('S', null, ''), step('C', 'parent', 'father')],
    }
    const {el} = createElement({
      relations: {
        'A-C': blood('second great stepgrandfather', 4, 0),
        'A-M': blood('great grandmother', 3, 0),
      },
      paths: {
        'A-C': Promise.resolve({data: [direct]}),
        'S-C': Promise.resolve({data: [fromS]}),
      },
      people: [{handle: 'G', parent_family_list: ['FAM']}],
      families: [
        {
          handle: 'FAM',
          father_handle: 'S',
          mother_handle: 'M',
          child_ref_list: [{ref: 'G', frel: 'Stepchild', mrel: 'Birth'}],
        },
      ],
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(el._routes).toHaveLength(1))
    expect(await settled(el)).toBe('father of great stepgrandfather')
    expect(
      el._routes[0].map(s => [s.handle, s.link, s.relationship_string])
    ).toEqual([
      ['A', null, ''],
      ['F', 'parent', 'father'],
      ['G', 'parent', 'grandfather'],
      ['M', 'parent', 'great grandmother'],
      ['S', 'spouse', 'great stepgrandfather'],
      ['C', 'parent', 'father of great stepgrandfather'],
    ])
  })

  it('hides a farther relationship through a marriage', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('first cousin', 2, 2)},
      paths: {'A-C': Promise.resolve({data: [cousin, cousinInLaw]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(pathCalls(apiGet)).toHaveLength(1))
    expect(await settled(el)).toBe('first cousin')
    expect(el.shadowRoot.querySelector('.other')).toBe(null)
  })

  it('shows a distant blood relationship alone without a marriage', async () => {
    const {el, apiGet} = createElement({
      relations: {'A-C': blood('first cousin', 2, 2)},
      paths: {'A-C': Promise.resolve({data: [cousin]})},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(pathCalls(apiGet)).toHaveLength(1))
    expect(await settled(el)).toBe('first cousin')
    expect(el.shadowRoot.querySelector('.other')).toBe(null)
  })

  it('links the relationship to its href', async () => {
    const {el} = createElement({
      relations: {'A-C': blood('grandfather', 2, 0)},
    })
    el.href = 'tree/relationship/I2/I1'
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('grandfather')
    const link = el.shadowRoot.querySelector('a')
    expect(link.getAttribute('href')).toBe('/tree/relationship/I2/I1')
    expect(link.textContent.trim()).toBe('grandfather')
  })

  it('links neither Not Related nor the person themselves', async () => {
    const {el} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages]})},
    })
    el.href = 'tree/relationship/I2/I1'
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
    expect(el.shadowRoot.querySelector('a')).toBe(null)
    el.remove()
    const {el: self} = createElement({})
    self.person2 = 'A'
    self.href = 'tree/relationship/I1/I1'
    element = self
    document.body.append(self)
    expect(await settled(self)).toBe('self')
    expect(self.shadowRoot.querySelector('a')).toBe(null)
  })

  it('shows Not Related when no chain has a label', async () => {
    const {el} = createElement({
      paths: {'A-C': Promise.resolve({data: [twoMarriages]})},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
  })

  it('does not load the chains from an API before 3.26', async () => {
    const {el, apiGet} = createElement({version: '3.25.3'})
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('Not Related')
    expect(pathCalls(apiGet)).toHaveLength(0)
  })

  it.each([
    ['3.26.2', 20],
    ['3.27.0', 99],
  ])('searches the depth an API %s handles quickly', async (version, depth) => {
    const {el, apiGet} = createElement({
      version,
      relations: {'A-C': 'fourth cousin'},
    })
    element = el
    document.body.append(el)
    expect(await settled(el)).toBe('fourth cousin')
    expect(relationCalls(apiGet)[0][0]).toBe(
      `/api/relations/A/C?depth=${depth}&locale=en`
    )
  })

  it('drops the chains of people no longer shown', async () => {
    const pending = deferred()
    const {el} = createElement({
      relations: {'A-D': 'brother'},
      paths: {'A-C': pending.promise},
    })
    element = el
    document.body.append(el)
    await vi.waitFor(() => expect(el.appState.apiGet).toHaveBeenCalledTimes(2))
    el.person2 = 'D'
    await el.updateComplete
    pending.resolve({data: [sisterInLaw]})
    expect(await settled(el)).toBe('brother')
    await pending.promise
    await el.updateComplete
    expect(el.shadowRoot.textContent.trim()).toBe('brother')
  })
})

describe('farthestLabeled', () => {
  it('finds the last named step', () => {
    expect(
      farthestLabeled([
        step('a', null, ''),
        step('b', 'parent', 'mother'),
        step('c', 'child', 'half-brother'),
        step('d', 'parent', null),
      ])
    ).toBe(2)
    expect(farthestLabeled([step('a', null, ''), step('b', 'x', null)])).toBe(0)
  })
})

describe('chainPhrase', () => {
  it('reads from the last person back', () => {
    expect(chainPhrase(['grandmother', 'half-brother', 'husband'])).toBe(
      'husband of half-brother of grandmother'
    )
  })
})

describe('describeChain', () => {
  // home -> grandmother Joan -> her father -> his son Herbert (half-brother)
  // -> Herbert's mother -> ... -> cousin Millicent -> husband Everett
  const first = [
    step('home', null, ''),
    step('joan', 'parent', 'grandmother'),
    step('emelius', 'parent', 'great-grandfather'),
    step('herbert', 'child', 'half-great-uncle'),
    step('augustine', 'parent', null),
    step('millicent', 'child', null),
    step('everett', 'spouse', null),
  ]
  const fromHerbert = [
    step('herbert', null, ''),
    step('augustine', 'parent', 'mother'),
    step('millicent', 'child', 'half-sister'),
    step('everett', 'spouse', null),
  ]
  const fromMillicent = [
    step('millicent', null, ''),
    step('everett', 'spouse', 'husband'),
  ]
  const fetchSteps = async from =>
    ({herbert: fromHerbert, millicent: fromMillicent}[from] ?? [])

  it('describes each named part', async () => {
    const found = await describeChain(first, fetchSteps)
    expect(found.label).toBe('husband of half-sister of half-great-uncle')
    // the route followed, with relationships to the home person only
    expect(
      found.steps.map(s => [s.handle, s.link, s.relationship_string])
    ).toEqual([
      ['home', null, ''],
      ['joan', 'parent', 'grandmother'],
      ['emelius', 'parent', 'great-grandfather'],
      ['herbert', 'child', 'half-great-uncle'],
      ['augustine', 'parent', ''],
      ['millicent', 'child', ''],
      ['everett', 'spouse', ''],
    ])
  })
  it('gives up when a part has no name', async () => {
    expect(await describeChain(first, async () => [])).toBe(null)
  })
})

describe('directChains', () => {
  const route = (...steps) => ({steps: [step('home', null, ''), ...steps]})
  it('drops a chain reaching an ancestor sideways', () => {
    const viaGrandfather = route(
      step('mom', 'parent', 'mother'),
      step('grandpa', 'parent', 'grandfather'),
      step('aug', 'spouse', 'stepgrandmother')
    )
    const viaHerbert = route(
      step('mom', 'parent', 'mother'),
      step('grandpa', 'parent', 'grandfather'),
      step('herb', 'child', 'uncle'),
      step('aug', 'parent', null)
    )
    const viaGrandmother = route(
      step('mom', 'parent', 'mother'),
      step('grandma', 'parent', 'grandmother'),
      step('grandpa', 'spouse', 'stepgrandfather'),
      step('aug', 'spouse', null)
    )
    expect(directChains([viaGrandfather, viaHerbert, viaGrandmother])).toEqual([
      viaGrandfather,
      viaHerbert,
    ])
  })
})
