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

function drawing({canvas = document.createElement('canvas'), ...options} = {}) {
  vi.stubGlobal('requestAnimationFrame', () => 1)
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

  it('says how certain the year of death is', () => {
    const about = structuredClone(data)
    about.people[0] = [...person('I1', 'Ann', 1, 6), 'c. ']
    about.people[0][3] = 1473
    const [ann] = drawing({data: about}).find(['ann'])
    expect(ann.life).toBe('1900–c. 1473')
  })

  it('selects a person who is clicked, and nobody on the background', () => {
    const canvas = document.createElement('canvas')
    canvas.setPointerCapture = () => {}
    const onSelect = vi.fn()
    const onDeselect = vi.fn()
    const chart = drawing({canvas, onSelect, onDeselect})
    chart.resize(800, 600)
    chart.viewport.centreRoot()
    const click = (clientX, clientY) => {
      for (const type of ['pointerdown', 'pointerup'])
        canvas.dispatchEvent(
          Object.assign(new Event(type), {pointerId: 1, clientX, clientY})
        )
    }
    click(400, 300)
    expect(onSelect).toHaveBeenCalledWith('I3')
    expect(onDeselect).not.toHaveBeenCalled()
    click(5, 5)
    expect(onDeselect).toHaveBeenCalledOnce()
    expect(onSelect).toHaveBeenCalledOnce()
  })

  it('makes the widest line as wide in a small tree as in a large one', () => {
    // the center's grandparent has this many other children
    const widest = others => {
      const people = 3 + others
      const strokes = []
      const context = new Proxy(
        {},
        {
          get: (target, key) => {
            if (key in target) return target[key]
            if (key === 'measureText') return () => ({width: 9})
            return () => {
              if (key === 'stroke') strokes.push(target.lineWidth)
            }
          },
          set: (target, key, value) => {
            target[key] = value
            return true
          },
        }
      )
      let frame
      vi.stubGlobal('requestAnimationFrame', callback => {
        frame = callback
        return 1
      })
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
        context
      )
      const chart = createEveryoneDrawing({
        canvas: document.createElement('canvas'),
        data: {
          ...data,
          center: 'I0',
          people: [
            person('I0', 'Cat', 0, -1),
            person('I1', 'Ann', 1, people),
            person('I2', 'Bob', 2, people + 1),
            ...Array.from({length: others}, (_, i) =>
              person(`I${i + 3}`, 'Dan', 1, people + 1)
            ),
          ],
          families: [
            [0, 0],
            [0, 1],
          ],
          links: [
            [1, people, 0, 0],
            [people, 0, 1, 0],
            [2, people + 1, 0, 0],
            [people + 1, 1, 1, 0],
            ...Array.from({length: others}, (_, i) => [
              people + 1,
              i + 3,
              1,
              0,
            ]),
          ],
          layout: {
            xy: Array.from({length: people + 2}, (_, i) => [
              (i % 10) * 100,
              i < people - 1 ? (i % 7) * 100 : 900,
            ]),
            up: [],
          },
        },
        onHover() {},
        onSelect() {},
      })
      chart.resize(1200, 800)
      frame()
      vi.restoreAllMocks()
      return Math.max(...strokes)
    }
    expect(widest(200)).toBeGreaterThan(3)
    expect(widest(200)).toBeCloseTo(widest(3000), 5)
  })

  it('shows no line once nobody is selected', () => {
    const chart = drawing()
    chart.setHome('I3')
    chart.select('I5')
    chart.select('')
    expect(names(chart)).toEqual([])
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
