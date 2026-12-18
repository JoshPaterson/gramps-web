import {describe, it, expect} from 'vitest'
import {placeWithRegion} from '../../src/placeLabel.js'

describe('placeWithRegion', () => {
  it('adds the state for a place in the United States', () => {
    expect(
      placeWithRegion(
        'Groton, New London, Connecticut, United States',
        'Groton'
      )
    ).toBe('Groton, Connecticut')
    expect(placeWithRegion('Boston, Suffolk, Massachusetts, USA')).toBe(
      'Boston, Massachusetts'
    )
  })

  it('adds the country elsewhere', () => {
    expect(placeWithRegion('Hunslet, Leeds, Yorkshire, England')).toBe(
      'Hunslet, England'
    )
    expect(placeWithRegion('Toronto, Ontario, Canada')).toBe('Toronto, Canada')
  })

  it('names a Caribbean island rather than its European country', () => {
    expect(placeWithRegion('Grand-Case, Saint-Martin, France')).toBe(
      'Grand-Case, Saint-Martin'
    )
    expect(
      placeWithRegion('Grand Case Cemetery, Grand-Case, Saint-Martin, France')
    ).toBe('Grand Case Cemetery, Saint-Martin')
    expect(placeWithRegion('Saint-Martin, France')).toBe('Saint-Martin, France')
    expect(placeWithRegion('Les Abymes, Guadeloupe')).toBe(
      'Les Abymes, Guadeloupe'
    )
  })

  it('keeps the town of a street address', () => {
    expect(
      placeWithRegion(
        '48 Forest Street, Groton, New London, Connecticut, United States'
      )
    ).toBe('48 Forest Street, Groton, Connecticut')
  })

  it('does not repeat a state or country', () => {
    expect(placeWithRegion('Connecticut, United States')).toBe('Connecticut')
    expect(placeWithRegion('Yorkshire, England')).toBe('Yorkshire, England')
    expect(placeWithRegion('England', 'England')).toBe('England')
  })

  it('falls back to the name without a full title', () => {
    expect(placeWithRegion('', 'Groton')).toBe('Groton')
    expect(placeWithRegion(undefined, undefined)).toBe('')
  })
})
