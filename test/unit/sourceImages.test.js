import {describe, it, expect} from 'vitest'
import {
  citationHandlesOf,
  collectSourceImages,
  mediaHandlesNeeded,
  groupByImage,
  filterByContext,
} from '../../src/sourceImages.js'

describe('citationHandlesOf', () => {
  it('gathers a person and their events, names and families once each', () => {
    const person = {
      handle: 'p',
      primary_name: {citation_list: ['c1']},
      alternate_names: [{citation_list: ['c2']}],
      citation_list: ['c3'],
      attribute_list: [{citation_list: ['c4']}],
      event_ref_list: [{ref: 'e1', citation_list: ['c5']}],
      extended: {
        events: [{citation_list: ['c6', 'c1']}],
        families: [{citation_list: ['c7']}],
      },
    }
    expect(citationHandlesOf(person)).to.deep.equal([
      'c3',
      'c4',
      'c1',
      'c2',
      'c5',
      'c6',
      'c7',
    ])
  })

  it('is the citation itself on a citation page', () => {
    expect(
      citationHandlesOf({handle: 'c9', source_handle: 's', citation_list: []})
    ).to.deep.equal(['c9'])
  })

  it('is empty without data', () => {
    expect(citationHandlesOf(undefined)).to.deep.equal([])
  })
})

describe('collectSourceImages', () => {
  const media = new Map(
    ['m1', 'm2', 'm3'].map(h => [h, {handle: h, gramps_id: h.toUpperCase()}])
  )
  const sources = [
    {handle: 's1', media_list: [{ref: 'm1'}, {ref: 'm2'}]},
    {handle: 's2', media_list: [{ref: 'm3'}]},
  ]

  it('prefers the citation media refs, else the source images', () => {
    const citations = [
      {
        handle: 'c1',
        source_handle: 's1',
        media_list: [{ref: 'm2', rect: [1, 2, 3, 4]}],
      },
      {handle: 'c2', source_handle: 's2', media_list: []},
    ]
    const tiles = collectSourceImages(citations, sources, media)
    expect(
      tiles.map(t => [t.citation.handle, t.media.handle, t.mediaRef.rect])
    ).to.deep.equal([
      ['c1', 'm2', [1, 2, 3, 4]],
      ['c2', 'm3', undefined],
    ])
    expect(mediaHandlesNeeded(citations, sources)).to.deep.equal(['m2', 'm3'])
  })

  it('shows an image with the same region only once', () => {
    const citations = [
      {handle: 'c1', source_handle: 's1'},
      {handle: 'c2', source_handle: 's1'},
      {
        handle: 'c3',
        source_handle: 's1',
        media_list: [{ref: 'm1', rect: [0, 0, 50, 50]}],
      },
    ]
    const tiles = collectSourceImages(citations, sources, media)
    expect(tiles.map(t => [t.citation.handle, t.media.handle])).to.deep.equal([
      ['c1', 'm1'],
      ['c1', 'm2'],
      ['c3', 'm1'],
    ])
  })
})

describe('groupByImage', () => {
  it('merges regions and citations on the same image', () => {
    const m1 = {handle: 'm1'}
    const m2 = {handle: 'm2'}
    const c1 = {handle: 'c1'}
    const c2 = {handle: 'c2'}
    const groups = groupByImage([
      {media: m1, mediaRef: {rect: [1, 1, 5, 5]}, citation: c1},
      {media: m2, mediaRef: {}, citation: c1},
      {media: m1, mediaRef: {rect: [10, 10, 20, 20]}, citation: c2},
      {media: m1, mediaRef: {rect: [1, 1, 5, 5]}, citation: c2},
    ])
    expect(
      groups.map(g => [
        g.media.handle,
        g.rects,
        g.citations.map(c => c.handle),
        g.whole,
      ])
    ).to.deep.equal([
      [
        'm1',
        [
          [1, 1, 5, 5],
          [10, 10, 20, 20],
        ],
        ['c1', 'c2'],
        false,
      ],
      ['m2', [], ['c1'], true],
    ])
  })
})

describe('filterByContext', () => {
  const sources = [
    {handle: 's1', tag_list: ['tctx']},
    {handle: 's2', tag_list: []},
  ]
  const citations = [
    {handle: 'c1', source_handle: 's1'},
    {handle: 'c2', source_handle: 's2'},
    {handle: 'c3', source_handle: 'missing'},
  ]
  it('splits citations on the source tag', () => {
    expect(
      filterByContext(citations, sources, 'tctx', true).map(c => c.handle)
    ).toEqual(['c1'])
    expect(
      filterByContext(citations, sources, 'tctx', false).map(c => c.handle)
    ).toEqual(['c2', 'c3'])
  })
  it('treats everything as evidence without a tag', () => {
    expect(filterByContext(citations, sources, '', true)).toEqual([])
    expect(filterByContext(citations, sources, '', false)).toHaveLength(3)
  })
})
