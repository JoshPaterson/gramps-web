import {describe, it, expect} from 'vitest'
import {sortEventsByDate} from '../../src/components/GrampsjsEvents.js'

const ev = (id, sortval) => ({gramps_id: id, date: {sortval}})
const ids = events => events.map(e => e.gramps_id)

describe('sortEventsByDate', () => {
  it('sorts dated events by sortval', () => {
    const events = [ev('a', 300), ev('b', 100), ev('c', 200)]
    expect(ids(sortEventsByDate(events))).to.deep.equal(['b', 'c', 'a'])
  })

  it('keeps stored order for equal dates', () => {
    const events = [ev('birth', 100), ev('baptism', 100), ev('x', 50)]
    expect(ids(sortEventsByDate(events))).to.deep.equal([
      'x',
      'birth',
      'baptism',
    ])
  })

  it('puts undated events last in stored order', () => {
    const events = [
      ev('burial', 0),
      ev('birth', 100),
      {gramps_id: 'occupation'},
      ev('military', 0),
      ev('death', 200),
    ]
    expect(ids(sortEventsByDate(events))).to.deep.equal([
      'birth',
      'death',
      'burial',
      'occupation',
      'military',
    ])
  })

  it('does not change the input', () => {
    const events = [ev('a', 2), ev('b', 1)]
    sortEventsByDate(events)
    expect(ids(events)).to.deep.equal(['a', 'b'])
  })
})
