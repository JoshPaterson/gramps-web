import {describe, it, expect} from 'vitest'
import {shortDate} from '../../src/charts/util.js'

describe('shortDate', () => {
  it.each([
    ['about 1900', 'c. 1900'],
    ['calculated 1900', 'c. 1900'],
    ['estimated 1900', 'c. 1900'],
    ['calculated about 1900', 'c. 1900'],
    ['estimated about 1900-03', 'c. 1900-03'],
    ['between 1900 and 1901', '1900\u20131901'],
    ['calculated between 1900 and 1901', 'c. 1900\u20131901'],
    ['between 1900-03-01 and 1901', '1900\u20131901'],
    ['calculated between 1900-06 and 1901-04', 'c. 1900\u20131901'],
    ['estimated between 1900-08-20 and 1900-12-31', 'c. 1900'],
    ['between 1900-08-20 and 1900-12-31', '1900'],
    ['between 1700/1-02-10 and 1702-05 (Julian)', '1700/1\u20131702 (Julian)'],
    ['between 1700 and 1701 (Julian)', '1700\u20131701 (Julian)'],
    ['estimated before 1900', 'before c. 1900'],
    ['estimated after 1900', 'after c. 1900'],
  ])('shortens %s', (date, expected) => {
    expect(shortDate(date)).toBe(expected)
  })

  it.each([
    '1900',
    '1900-03-01',
    'before 1900',
    'after 1900',
    'from 1900 to 1901',
    'um 1900',
    'about noon',
    '',
    undefined,
  ])('keeps %s', date => {
    expect(shortDate(date)).toBe(date)
  })
})
