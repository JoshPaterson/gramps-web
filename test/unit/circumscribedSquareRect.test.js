import {describe, it, expect} from 'vitest'
import {circumscribedSquareRect} from '../../src/util.js'

// The rect's corners in pixels of an image `aspect` wide and 1 high
function corners([x1, y1, x2, y2], aspect) {
  return [
    [x1 * aspect, y1],
    [x2 * aspect, y1],
    [x1 * aspect, y2],
    [x2 * aspect, y2],
  ].map(([x, y]) => [x / 100, y / 100])
}

// Whether every corner of `rect` lies in the circle inscribed in `square`
function circleHoldsRect(square, rect, aspect) {
  const [sx1, sy1, sx2, sy2] = square
  const w = ((sx2 - sx1) * aspect) / 100
  const h = (sy2 - sy1) / 100
  const cx = ((sx1 + sx2) * aspect) / 200
  const cy = (sy1 + sy2) / 200
  const r = Math.min(w, h) / 2
  return corners(rect, aspect).every(
    ([x, y]) => Math.hypot(x - cx, y - cy) <= r + 1e-9
  )
}

describe('circumscribedSquareRect', () => {
  it('grows a square region by its diagonal around its centre', () => {
    // side 20, diagonal 28.3: 14.14 either side of 50
    expect(circumscribedSquareRect([40, 40, 60, 60], 1)).toEqual([
      35, 35, 65, 65,
    ])
  })

  it('makes a square in pixels on a wide image', () => {
    const square = circumscribedSquareRect([40, 30, 50, 60], 2)
    const [x1, y1, x2, y2] = square
    // pixel width and height agree to within the rounding to whole percent
    expect(Math.abs((x2 - x1) * 2 - (y2 - y1))).toBeLessThanOrEqual(3)
    expect(circleHoldsRect(square, [40, 30, 50, 60], 2)).toBe(true)
  })

  it('holds the whole region in its circle', () => {
    for (const [rect, aspect] of [
      [[30, 20, 45, 40], 0.75],
      [[10, 50, 30, 60], 1.5],
      [[60, 10, 62, 18], 1.33],
    ]) {
      expect(
        circleHoldsRect(circumscribedSquareRect(rect, aspect), rect, aspect)
      ).toBe(true)
    }
  })

  it('moves the square inside the image at an edge', () => {
    // centre at (10, 10); half the diagonal is 14.1, so it would start at -4
    expect(circumscribedSquareRect([0, 0, 20, 20], 1)).toEqual([0, 0, 29, 29])
  })

  it('stops at the image when the region nearly fills it', () => {
    expect(circumscribedSquareRect([5, 5, 95, 95], 1)).toEqual([0, 0, 100, 100])
    // a tall image: the square is as wide as the image
    expect(circumscribedSquareRect([2, 30, 98, 70], 0.5)).toEqual([
      0, 25, 100, 75,
    ])
  })

  it('rejects an invalid rect or aspect', () => {
    expect(circumscribedSquareRect([], 1)).toBeNull()
    expect(circumscribedSquareRect([10, 10, 5, 5].slice(0, 2), 1)).toBeNull()
    expect(circumscribedSquareRect([10, 10, 20, 20], 0)).toBeNull()
    expect(circumscribedSquareRect([10, 10, 20, 20], NaN)).toBeNull()
  })
})
