import {describe, expect, it, vi} from 'vitest'
import {createEveryoneDrawing} from '../../src/charts/EveryoneDrawing.js'
import {
  chartDataUrl,
  chartDefinitions,
} from '../../src/views/treeChartDefinitions.js'

// Ann and Bob are the parents of Cat (the center) and Dan, whose child is Eve.
// Indices: people 0 to 5, then the families of Ann and Bob, and of Dan and Fay
const person = (id, name, generation, up) => [
  id,
  name,
  1900,
  null,
  generation,
  0,
  0,
  up,
  1900,
  '',
  'Test',
]
const data = {
  center: 'I3',
  branches: ['Test', 'B', 'C', 'D'],
  kin: [],
  people: [
    person('I1', 'Ann', 1, 6),
    person('I2', 'Bob', 1, 6),
    person('I3', 'Cat', 0, -1),
    person('I4', 'Dan', 0, 6),
    person('I5', 'Eve', -1, 7),
    person('I6', 'Fay', 0, 7),
  ],
  families: [
    [0, 2],
    [0, 3],
  ],
  links: [
    [0, 6, 0, 0],
    [1, 6, 0, 0],
    [6, 2, 1, 0],
    [6, 3, 1, 0],
    [3, 7, 0, 0],
    [5, 7, 0, 0],
    [7, 4, 1, 0],
  ],
  layout: {
    xy: [
      [0, -9],
      [4, -9],
      [0, 0],
      [30, 0],
      [30, 9],
      [34, 0],
      [2, -9],
      [32, 0],
    ],
    up: [],
  },
}

function drawing(options = {}) {
  vi.stubGlobal('requestAnimationFrame', () => 1)
  const canvas = document.createElement('canvas')
  canvas.getContext = () => ({})
  return createEveryoneDrawing({
    canvas,
    data,
    onHover() {},
    onSelect() {},
    ...options,
  })
}

const names = chart => chart.route().map(({name}) => name)

describe('drawing of everyone', () => {
  it('draws the line to the center for the person there', () => {
    const chart = drawing()
    chart.setHome('I3')
    chart.select('I5')
    expect(names(chart)).toEqual(['Eve', 'Dan', 'Cat'])
  })

  it('draws the line to another home person without passing the center', () => {
    const chart = drawing()
    chart.setHome('I6')
    chart.select('I5')
    expect(names(chart)).toEqual(['Eve', 'Fay'])
    chart.select('I1')
    expect(names(chart)).toEqual(['Ann', 'Dan', 'Fay'])
  })

  it('draws no line from the home person', () => {
    const chart = drawing()
    chart.setHome('I3')
    chart.select('I3')
    expect(names(chart)).toEqual([])
  })

  it('counts generations and ancestors from the home person', () => {
    const chart = drawing()
    chart.setHome('I5')
    const [ann] = chart.find(['ann'])
    expect(ann).toMatchObject({generation: 2, ancestor: 2})
    expect(chart.find(['cat'])[0]).toMatchObject({generation: 1, ancestor: 0})
  })

  it('does not find people without an ID, whom the user may not see', () => {
    const hidden = structuredClone(data)
    hidden.people[0] = ['', '', null, null, 1, 0, 0, 6, null, '', '']
    const chart = drawing({data: hidden})
    expect(chart.find([])).toHaveLength(5)
    expect(chart.firstYear).toBe(1900)
  })
})

describe('chart of everyone', () => {
  it('fetches only the selected person', () => {
    const url = chartDataUrl(chartDefinitions.everyone, 'I1', {}, 'en')
    expect(decodeURIComponent(url)).toContain('"HasIdOf","values":["I1"]')
  })
})
