import {describe, expect, it} from 'vitest'
import {
  exhibitMayRead,
  isExhibitNote,
  parseExhibit,
} from '../../src/exhibits.js'
import {blogPostExhibits, blogPostNote} from '../../src/blog.js'

describe('exhibits', () => {
  it('recognizes exhibit notes by type', () => {
    expect(
      isExhibitNote({type: {_class: 'NoteType', value: 0, string: 'Exhibit'}})
    ).toBe(true)
    expect(isExhibitNote({type: 'Exhibit'})).toBe(true)
    expect(isExhibitNote({type: {string: 'General'}})).toBe(false)
    expect(isExhibitNote(null)).toBe(false)
  })

  it('reads the name and draft state from the page', () => {
    const page =
      '<html><head><meta name="exhibit-name" content="ship"><title>A ship</title>' +
      '<meta name="exhibit-status" content="draft"></head><body></body></html>'
    expect(parseExhibit(page)).toEqual({
      name: 'ship',
      title: 'A ship',
      description: '',
      draft: true,
      html: page,
    })
  })

  it('lets the frame read tree data but not accounts', () => {
    expect(exhibitMayRead('/api/places/?keys=handle')).toBe(true)
    expect(exhibitMayRead('/api/people/abc')).toBe(true)
    expect(exhibitMayRead('/api/users/')).toBe(false)
    expect(exhibitMayRead('/api/users/-/')).toBe(false)
    expect(exhibitMayRead('/api/token/refresh/')).toBe(false)
    expect(exhibitMayRead('/api/places/../users/')).toBe(false)
    expect(exhibitMayRead('https://example.com/api/places/')).toBe(false)
    expect(exhibitMayRead(null)).toBe(false)
  })
})

describe('blog post notes', () => {
  const body = {handle: 'b', type: {string: 'General'}, text: {string: 'Hi'}}
  const exhibit = {
    handle: 'e',
    type: {string: 'Exhibit'},
    text: {string: '<p>'},
  }

  it('takes the text from the first note that is not an exhibit', () => {
    const source = {note_list: ['e', 'b'], extended: {notes: [body, exhibit]}}
    expect(blogPostNote(source)).toBe(body)
    expect(blogPostExhibits(source)).toEqual([exhibit])
  })

  it('has no text when its only note is an exhibit', () => {
    const source = {note_list: ['e'], extended: {notes: [exhibit]}}
    expect(blogPostNote(source)).toBeUndefined()
    expect(blogPostExhibits(source)).toEqual([exhibit])
  })
})
