// Utility functions for d3.js charts.

import {range} from 'd3-array'
import {select} from 'd3-selection'
import {scaleSequential} from 'd3-scale'
import {interpolateWarm} from 'd3-scale-chromatic'
import {getThumbnailUrl, getThumbnailUrlCropped} from '../api.js'
import {chartNameDisplayFormat, normalizeRect} from '../util.js'
import {personProfileName} from '../personName.js'

// Returns the name of a person profile in a chart name display format
export function formatChartName(profile, nameDisplayFormat) {
  return personProfileName(profile, {
    surnameFirst: nameDisplayFormat !== chartNameDisplayFormat.givenThenSurname,
  })
}

// The year of a displayed ISO date, which can be a dual year such as 1700/1.
// Returns other dates as they are.
const isoYear = date => date.replace(/^(\d+(?:\/\d+)?)(?:-\d\d){1,2}$/, '$1')

// Shortens a displayed English date for a chart. "about", "calculated" and
// "estimated" all become "c.", and "between A and B" becomes the years of the
// range, as one year if both are the same. Dates in other languages are
// returned as they are.
export function shortDate(date) {
  if (!date || !/\d/.test(date)) {
    return date
  }
  const [, quality, rest] = date.match(/^(calculated |estimated )?(.*)$/)
  const between = rest.match(/^between (.+) and (.+?)( \(.+\))?$/)
  if (between) {
    const [start, stop] = between.slice(1, 3).map(isoYear)
    const calendar = between[3] ?? ''
    const years = start === stop ? start : `${start}\u2013${stop}`
    return `${quality ? 'c. ' : ''}${years}${calendar}`
  }
  if (rest.startsWith('about ')) {
    return `c. ${rest.slice('about '.length)}`
  }
  if (!quality) {
    return date
  }
  const [, bound = '', value] = rest.match(/^(before |after |from |to )?(.*)$/)
  return `${bound}c. ${value}`
}

export const getImageUrl = (person, size, square = true) => {
  if (!person.media_list || person.media_list.length === 0) {
    return ''
  }
  const [mediaRef] = person.media_list
  const rect = normalizeRect(mediaRef.rect)
  if (!rect) {
    return getThumbnailUrl(mediaRef.ref, size, square)
  }
  return getThumbnailUrlCropped(mediaRef.ref, rect, size, square)
}

// Returns whether the pointer can hover, so hover previews are shown
export function isHoverDevice() {
  return !window.matchMedia('(hover: none)').matches
}

// Returns the duration of a chart animation in milliseconds, which is 0 when
// the user prefers reduced motion
export function chartTransitionDuration(duration = 400) {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 0
    : duration
}

// Returns the node of the tree builders for the person with `handle`, who
// may not have been fetched, with the path `id` and the generation `depth`
const treeNode = (graph, handle, id, depth) => {
  const person = graph.person(handle) ?? {}
  return {
    name_given: person?.profile ? person?.profile?.name_given : null,
    name_surname: person?.profile ? person?.profile?.name_surname : null,
    id,
    depth,
    person,
  }
}

// Returns the generations to build from a node of the person with `handle`
// at the last generation of `depth`, one more for a person in `expanded`, and
// the expanded people on the path to the node's relatives. A person is
// expanded once on a path, which ends a loop of people who are their own
// ancestors. Otherwise the node gets `expandable` when it has relatives who
// are not shown.
const branchDepth = (tree, handle, depth, hasRelatives, expanded, onPath) => {
  if (depth !== 1 || !hasRelatives) {
    return [depth, onPath]
  }
  if (expanded.has(handle) && !onPath.has(handle)) {
    return [2, new Set([...onPath, handle])]
  }
  tree.expandable = true
  return [depth, onPath]
}

// Returns the generations to build from a node of the person with `handle`: 1
// for a person who is in `line`, the people between the root and the node, and
// `generations` for anyone else. This ends a loop of people who are their own
// ancestors, however many generations are shown.
const generationsInLine = (handle, generations, line) =>
  handle && line.includes(handle) ? Math.min(generations, 1) : generations

// Returns the ancestors of the person with `handle` as a tree of `depth`
// generations, with the father and the mother as the children of each node.
// A node's `id` is its path from the root, such as `pfm` for the father's
// mother. Without `includeEmpty`, unknown parents are left out. The people
// with a handle in `expanded` get one more generation of ancestors.
export const getTree = (
  graph,
  handle,
  depth,
  includeEmpty = true,
  {expanded = new Set()} = {}
) => {
  const build = (personHandle, generations, i, label, onPath, line) => {
    if (generations === 0) {
      return {}
    }
    const tree = treeNode(graph, personHandle, label, i)
    const {father, mother} = graph.parents(personHandle)
    const [depthHere, path] = branchDepth(
      tree,
      personHandle,
      generationsInLine(personHandle, generations, line),
      Boolean(personHandle && (father || mother)),
      expanded,
      onPath
    )
    if (depthHere === 1) {
      return tree
    }
    const relations = graph.parentRelations(personHandle)
    const lineHere = [...line, personHandle]
    tree.children = []
    if (father || includeEmpty) {
      tree.children.push({
        ...build(father, depthHere - 1, i + 1, `${label}f`, path, lineHere),
        relation: relations.father,
      })
    }
    if (mother || includeEmpty) {
      tree.children.push({
        ...build(mother, depthHere - 1, i + 1, `${label}m`, path, lineHere),
        relation: relations.mother,
      })
    }
    return tree
  }
  return build(handle, depth, 0, 'p', new Set(), [])
}

// Returns the descendants of the person with `handle` as a tree of `depth`
// generations. A node's `id` is its path from the root, such as `pc0c2` for
// the third child of the first child. The people with a handle in `expanded`
// get one more generation of descendants.
export const getDescendantTree = (
  graph,
  handle,
  depth,
  {expanded = new Set()} = {}
) => {
  const build = (personHandle, generations, i, label, onPath, line) => {
    if (generations === 0) {
      return {}
    }
    const tree = treeNode(graph, personHandle, label, i)
    const children = graph.childRelations(personHandle)
    const [depthHere, path] = branchDepth(
      tree,
      personHandle,
      generationsInLine(personHandle, generations, line),
      children.length > 0,
      expanded,
      onPath
    )
    if (depthHere === 1) {
      return tree
    }
    const lineHere = [...line, personHandle]
    tree.children = children.map(
      ({handle: childHandle, relation}, childInd) => ({
        ...build(
          childHandle,
          depthHere - 1,
          i + 1,
          `${label}c${childInd}`,
          path,
          lineHere
        ),
        relation,
      })
    )
    return tree
  }
  return build(handle, depth, 0, 'p', new Set(), [])
}

export const LegendCategorical = (
  legend,
  legendData,
  {
    legendItemHeight = 15,
    legendItemWidth = 15,
    legendItemMargin = 5,
    opacity = 1,
    textColor = 'var(--grampsjs-body-font-color)',
  } = {}
) => {
  legend
    .selectAll('rect')
    .data(legendData)
    .enter()
    .append('rect')
    .attr('x', 0)
    .attr('y', (d, i) => i * (legendItemHeight + legendItemMargin))
    .attr('width', legendItemWidth)
    .attr('height', legendItemHeight)
    .attr('fill', d => d.color)
    .attr('fill-opacity', opacity)

  legend
    .selectAll('text')
    .data(legendData)
    .enter()
    .append('text')
    .attr('x', legendItemWidth + 8)
    .attr('fill', textColor)
    .attr('text-anchor', 'start')
    .attr('font-family', 'Inter var')
    .attr('font-weight', 350)
    .attr('font-size', 13)
    .attr(
      'y',
      (d, i) => i * (legendItemHeight + legendItemMargin) + legendItemHeight / 2
    )
    .attr('dy', '0.35em')
    .text(d => d.label)
}

export const LegendColorBar = (
  legend,
  {
    opacity = 1,
    minColorValue = 0,
    maxColorValue = 100,
    colorBarWidth = 20,
    colorBarHeight = 200,
    textColor = 'var(--grampsjs-body-font-color)',
  } = {}
) => {
  const numColorTicks = 5 // Number of legend ticks

  if (
    minColorValue === Infinity ||
    maxColorValue === -Infinity ||
    minColorValue === maxColorValue
  ) {
    return
  }

  // Create a color scale
  const colorScale = scaleSequential(interpolateWarm).domain([
    maxColorValue,
    minColorValue,
  ])

  // Create legend gradient
  legend
    .append('linearGradient')
    .attr('id', 'color-gradient')
    .attr('gradientUnits', 'userSpaceOnUse')
    .attr('x1', 0)
    .attr('y1', 0)
    .attr('x2', 0)
    .attr('y2', 200)
    .selectAll('stop')
    .data(range(0, 1.1, 0.1))
    .enter()
    .append('stop')
    .attr('offset', d => `${d * 100}%`)
    .attr('stop-color', d =>
      colorScale(d * (maxColorValue - minColorValue) + minColorValue)
    )

  // Create legend rectangle
  legend
    .append('rect')
    .attr('width', colorBarWidth) // Adjust the width as needed
    .attr('height', colorBarHeight) // Adjust the height as needed
    .style('fill', 'url(#color-gradient)')
    .style('fill-opacity', opacity)

  const colorbarTicks = colorScale.ticks(numColorTicks)

  legend
    .selectAll('.colorbar-tick')
    .data(colorbarTicks)
    .enter()
    .append('g')
    .attr('class', 'colorbar-tick')
    .attr(
      'transform',
      d =>
        `translate(30, ${
          (1 - (d - minColorValue) / (maxColorValue - minColorValue)) *
          colorBarHeight
        })`
    )
    .each(function () {
      const tickGroup = select(this)
      tickGroup
        .append('line')
        .attr('x1', -4)
        .attr('x2', -10) // Adjust the length of the tick mark
        .attr('stroke', textColor)
    })
    .append('text')
    .attr('class', 'colorbar-tick')
    .attr('fill', textColor)
    .attr('x', 4)
    .attr('text-anchor', 'start')
    .attr('dy', '0.4em')
    .text(d => `${d}`)
}
