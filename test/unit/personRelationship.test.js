import {describe, it, expect, afterEach, vi} from 'vitest'
import {
  bloodDistance,
  connectionLabel,
  marriageConnection,
  orderRelationships,
  chainPhrase,
  describeChain,
  farthestLabeled,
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

describe('marriageConnection', () => {
  it('returns the first labelled chain through a marriage', () => {
    expect(marriageConnection([cousin, twoMarriages, fatherInLaw])).toEqual({
      label: 'father-in-law',
      links: 2,
    })
  })

  it('returns null without a labelled chain through a marriage', () => {
    expect(marriageConnection([cousin, twoMarriages])).toBe(null)
    expect(marriageConnection(undefined)).toBe(null)
  })
})

describe('bloodDistance', () => {
  it('adds the generations to the common ancestor', () => {
    expect(
      bloodDistance({
        relationship_string: 'first cousin',
        distance_common_origin: 2,
        distance_common_other: 2,
      })
    ).toBe(4)
  })

  it('returns null without a blood relationship', () => {
    expect(
      bloodDistance({
        relationship_string: '',
        distance_common_origin: -1,
        distance_common_other: -1,
      })
    ).toBe(null)
    expect(bloodDistance({relationship_string: 'brother'})).toBe(null)
    expect(bloodDistance(undefined)).toBe(null)
  })
})

describe('orderRelationships', () => {
  const marriage = {label: 'father-in-law', links: 2}

  it('puts a shorter chain through a marriage first', () => {
    expect(orderRelationships('15th cousin', 31, marriage)).toEqual([
      'father-in-law',
      '15th cousin',
    ])
  })

  it('shows only the blood relationship if it is as close', () => {
    expect(orderRelationships('nephew', 2, marriage)).toEqual(['nephew'])
    expect(orderRelationships('cousin', 4, {label: 'x', links: 6})).toEqual([
      'cousin',
    ])
  })

  it('shows a relationship only once', () => {
    expect(orderRelationships('father-in-law', 4, marriage)).toEqual([
      'father-in-law',
    ])
    expect(orderRelationships('cousin', 4, null)).toEqual(['cousin'])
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

function createElement({version = '3.26.0', relations = {}, paths = {}}) {
  const apiGet = vi.fn(url => {
    if (!url.startsWith('/api/relations/')) {
      return Promise.resolve({data: []})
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
      '/api/relations/A/C/paths?max=5&locale=en'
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
      'husband of the half-brother of the grandmother'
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
    expect(found.label).toBe(
      'husband of the half-sister of the half-great-uncle'
    )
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
