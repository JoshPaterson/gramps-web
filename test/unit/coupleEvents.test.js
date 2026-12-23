import {describe, it, expect, vi} from 'vitest'
import {
  birthEventHandle,
  coupleEventHandles,
  fetchCoupleEvents,
  partnerName,
} from '../../src/coupleEvents.js'
import {GrampsjsPerson} from '../../src/components/GrampsjsPerson.js'

const ref = handle => ({ref: handle})

// A man with a birth, a death and an undated event, married twice
const makePerson = () => ({
  handle: 'john',
  birth_ref_index: 0,
  event_ref_list: [ref('birth'), ref('death'), ref('undated')],
  family_list: ['F1', 'F2'],
  parent_family_list: ['F0'],
  extended: {
    events: [
      {handle: 'birth', type: 'Birth', date: {sortval: 10}},
      {handle: 'death', type: 'Death', date: {sortval: 90}},
      {handle: 'undated', type: 'Occupation', date: {sortval: 0}},
    ],
    families: [
      {handle: 'F1', event_ref_list: [ref('marriage1'), ref('divorce')]},
      {handle: 'F2', event_ref_list: [ref('marriage2')]},
    ],
    parent_families: [{handle: 'F0', event_ref_list: [ref('parents')]}],
  },
  profile: {
    events: [{type: 'Birth'}, {type: 'Death'}, {type: 'Occupation'}],
    families: [
      {
        handle: 'F1',
        father: {handle: 'john', name_given: 'John', name_surname: 'Doe'},
        mother: {handle: 'ann', name_given: 'Ann', name_surname: 'Roe'},
      },
      {handle: 'F2', father: {handle: 'john'}, mother: {}},
    ],
  },
})

const coupleEvents = {
  marriage1: {sortval: 30, type: 'Marriage'},
  divorce: {sortval: 40, type: 'Divorce'},
  marriage2: {sortval: 50, type: 'Marriage'},
}

const makeAppState = () => ({
  i18n: {lang: 'en', strings: {}},
  apiGet: vi.fn(async url => {
    if (url.includes('/span/')) {
      return {data: {span: url.includes('marriage1') ? '20 years' : 'unknown'}}
    }
    const handles = new URL(url, 'http://x').searchParams
      .get('handles')
      .split(',')
    return {
      // in another order than asked for
      data: handles.reverse().map(handle => ({
        handle,
        type: coupleEvents[handle].type,
        date: {sortval: coupleEvents[handle].sortval},
        profile: {type: coupleEvents[handle].type},
      })),
    }
  }),
})

const timeline = [
  'birth',
  'parents',
  'marriage1',
  'divorce',
  'marriage2',
  'death',
].map(handle => ({handle, type: handle, age: `age at ${handle}`}))

const makeElement = async () => {
  const element = new GrampsjsPerson()
  element.appState = makeAppState()
  element.data = makePerson()
  await element._loadCoupleEvents()
  return element
}

describe('coupleEventHandles', () => {
  it('has the events of own families, not of the parents', () => {
    expect(coupleEventHandles(makePerson())).toEqual([
      'marriage1',
      'divorce',
      'marriage2',
    ])
  })

  it('leaves out events the person refers to, and repeated ones', () => {
    const person = makePerson()
    person.event_ref_list.push(ref('marriage1'))
    person.extended.families[1].event_ref_list.push(ref('divorce'))
    expect(coupleEventHandles(person)).toEqual(['divorce', 'marriage2'])
  })

  it('is empty without families', () => {
    expect(coupleEventHandles({})).toEqual([])
    expect(coupleEventHandles(undefined)).toEqual([])
  })
})

describe('partnerName', () => {
  it('names the other partner of the family with the event', () => {
    expect(partnerName(makePerson(), 'divorce')).toBe('Ann Roe')
  })

  it('is empty if the partner is unknown', () => {
    expect(partnerName(makePerson(), 'marriage2')).toBe('')
    expect(partnerName(makePerson(), 'other')).toBe('')
  })
})

describe('birthEventHandle', () => {
  it('is the birth, or the event used in its place', () => {
    const person = makePerson()
    expect(birthEventHandle(person)).toBe('birth')
    person.birth_ref_index = -1
    expect(birthEventHandle(person)).toBe('')
    person.profile.birth = {type: 'Death'}
    expect(birthEventHandle(person)).toBe('death')
  })
})

describe('fetchCoupleEvents', () => {
  it('adds the age and the partner to each event', async () => {
    const events = await fetchCoupleEvents(makeAppState(), makePerson())
    const marriage = events.find(event => event.handle === 'marriage1')
    expect(marriage.profile).toEqual({
      type: 'Marriage',
      age: '20 years',
      context: 'Ann Roe',
    })
  })

  it('makes no request without couple events and survives an error', async () => {
    const appState = makeAppState()
    expect(await fetchCoupleEvents(appState, {})).toEqual([])
    expect(appState.apiGet).not.toHaveBeenCalled()
    appState.apiGet = async () => ({error: 'failed'})
    expect(await fetchCoupleEvents(appState, makePerson())).toEqual([])
  })
})

describe('events on the person page', () => {
  it('lists couple events with the personal ones by default', async () => {
    const element = await makeElement()
    const {data, profile} = element._getPersonalEvents()
    expect(data.map(event => event.handle).sort()).toEqual([
      'birth',
      'death',
      'divorce',
      'marriage1',
      'marriage2',
      'undated',
    ])
    expect(profile.map(p => p.type)).toEqual(data.map(event => event.type))
  })

  it('lists each event once, in order, with the relatives', async () => {
    const element = await makeElement()
    element.timelineData = timeline
    const {data} = element._getCombinedTimelineEvents()
    expect(data.map(event => event.handle)).toEqual([
      'birth',
      'parents',
      'marriage1',
      'divorce',
      'marriage2',
      'death',
      'undated',
    ])
  })

  it('hides couple events while family events are off', async () => {
    const element = await makeElement()
    element.timelineData = timeline
    element._handleFamilyEventsToggle({target: {selected: false}})
    expect(element._getPersonalEvents().data.map(e => e.handle)).toEqual([
      'birth',
      'death',
      'undated',
    ])
    expect(
      element._getCombinedTimelineEvents().data.map(e => e.handle)
    ).toEqual(['birth', 'parents', 'death', 'undated'])
  })

  it('has an events section for a person with only a marriage', () => {
    const element = new GrampsjsPerson()
    element.appState = {...makeAppState(), permissions: {}}
    element.data = {...makePerson(), event_ref_list: [], backlinks: {}}
    expect(element._getTabs(false)).toContain('events')
  })

  it('ignores the response for a person no longer shown', async () => {
    const element = new GrampsjsPerson()
    element.appState = makeAppState()
    element.data = makePerson()
    const first = element._loadCoupleEvents()
    element.data = {handle: 'other'}
    await element._loadCoupleEvents()
    await first
    expect(element._coupleEvents).toEqual([])
  })
})
