import {describe, it, expect, vi} from 'vitest'
import {
  loosePersonQuery,
  personQueryWords,
  rankPeople,
  searchOnlyPeople,
  searchPeople,
  withoutPeople,
} from '../../src/personSearch.js'

const person = (given, surname, more = {}) => ({
  handle: `${given} ${surname}`,
  object_type: 'person',
  object: {
    primary_name: {first_name: given, surname_list: [{surname}]},
    ...more,
  },
})

const find = (query, people) =>
  rankPeople(personQueryWords(query), people).map(({handle}) => handle)

describe('personQueryWords', () => {
  it('splits a name into words without accents', () => {
    expect(personQueryWords('J.H. Müller')).toEqual(['j', 'h', 'muller'])
  })

  it('takes nothing from a query that is not a name', () => {
    expect(personQueryWords('I0042')).toEqual([])
    expect(personQueryWords('1900 census')).toEqual([])
    expect(personQueryWords('"Anna Smith"')).toEqual([])
    expect(personQueryWords('Anna OR Maria')).toEqual([])
    expect(personQueryWords('Smi*')).toEqual([])
    expect(personQueryWords('one two three four five six seven')).toEqual([])
    expect(personQueryWords(' ')).toEqual([])
  })
})

describe('loosePersonQuery', () => {
  it('lets every word be the start of a name', () => {
    expect(loosePersonQuery(['ed', 'kaiser'])).toBe('ed* kaiser*')
  })

  it('adds nicknames, and the initial of a middle name', () => {
    expect(loosePersonQuery(['bill', 'henry', 'smith'])).toBe(
      'bill* OR william henry* OR h smith*'
    )
  })

  it('is not confused by the names of object properties', () => {
    expect(loosePersonQuery(['constructor'])).toBe('constructor*')
  })
})

describe('rankPeople', () => {
  it('finds initials and short forms', () => {
    const people = [person('Richard Edward', 'Kaiser')]
    expect(find('ed kaiser', people)).toHaveLength(1)
    expect(find('richard e kaiser', people)).toHaveLength(1)
    expect(find('richard f kaiser', people)).toHaveLength(0)
  })

  it('needs a name of its own for every word', () => {
    const people = [person('John', 'Smith'), person('John Joseph', 'Smith')]
    expect(find('john j smith', people)).toEqual(['John Joseph Smith'])
  })

  it('finds the names whichever word takes which', () => {
    expect(find('j john smith', [person('John James', 'Smith')])).toHaveLength(
      1
    )
  })

  it('lists the closest matches first', () => {
    const people = [
      person('William', 'Smith'),
      person('Billie', 'Smith'),
      person('Bill', 'Smith'),
    ]
    expect(find('bill smith', people)).toEqual([
      'Bill Smith',
      'Billie Smith',
      'William Smith',
    ])
  })

  it('finds a middle name recorded as an initial, last', () => {
    const people = [
      person('John H', 'Smith'),
      person('John Henry', 'Smith'),
      person('John', 'Smith'),
    ]
    expect(find('john henry smith', people)).toEqual([
      'John Henry Smith',
      'John H Smith',
    ])
    expect(find('john smith', [person('J', 'Smith')])).toEqual([])
  })

  it('looks in alternate names', () => {
    const married = person('Mary', 'Lake', {
      alternate_names: [
        {first_name: 'Mary', surname_list: [{surname: 'Steward'}]},
      ],
    })
    expect(find('molly steward', [married])).toHaveLength(1)
  })

  it('drops people found by other text than their name', () => {
    expect(find('ed kaiser', [person('Anna', 'Kaiser')])).toEqual([])
  })

  it('tells which people the normal search misses', () => {
    const loose = (query, p) =>
      rankPeople(personQueryWords(query), [p])[0].loose
    expect(loose('edward kai', person('Edward', 'Kaiser'))).toBe(false)
    expect(loose('ed kaiser', person('Edward', 'Kaiser'))).toBe(true)
    expect(loose('bill', person('William', 'Smith'))).toBe(true)
  })
})

describe('searching', () => {
  const state = (...answers) => ({
    i18n: {lang: 'en'},
    apiGet: vi.fn(async () => answers.shift()),
  })

  it('sends no request for a query that is not a name', async () => {
    const appState = state()
    expect(await searchPeople(appState, '1900 census')).toBe(null)
    expect(appState.apiGet).not.toHaveBeenCalled()
  })

  it('gives up when there are too many people or the request fails', async () => {
    expect(
      await searchPeople(state({data: [], total_count: '301'}), 'ed')
    ).toBe(null)
    expect(await searchPeople(state({error: 'no'}), 'ed')).toBe(null)
  })

  it('keeps the people the normal search finds by other text', async () => {
    const edward = person('Edward', 'Lake')
    const other = person('Anna', 'Lake')
    const result = await searchOnlyPeople(
      state(
        {data: [edward], total_count: '1'},
        {data: [other, edward], total_count: '2'}
      ),
      'ed lake'
    )
    expect(result.map(({handle}) => handle)).toEqual([
      'Edward Lake',
      'Anna Lake',
    ])
  })

  it('removes only the people already listed', () => {
    const edward = person('Edward', 'Lake')
    const note = {handle: 'n', object_type: 'note'}
    expect(withoutPeople([note, edward], [edward])).toEqual([note])
  })
})
