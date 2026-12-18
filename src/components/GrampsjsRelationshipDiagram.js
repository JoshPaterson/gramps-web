/*
A small diagram of the route between the home person and another person:
each person on the route as a tag linking to their page, joined by solid
lines for parents, children and siblings and dashed double lines for
marriages.
*/

import {LitElement, html, css, svg} from 'lit'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {columnLayout, layoutRoute, subLabel} from '../relationshipDiagram.js'

// tag sizes: a column is as wide as its widest name or relationship
const MIN_W = 120
const MAX_W = 320
const PAD = 24
const GAP = 40
const H = 46
const ROW = 70
const LINE = 1.5

export class GrampsjsRelationshipDiagram extends GrampsjsAppStateMixin(
  LitElement
) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          overflow-x: auto;
          margin: 12px 0 8px;
        }

        .diagram {
          position: relative;
        }

        svg {
          position: absolute;
          left: 0;
          top: 0;
          overflow: visible;
        }

        .line {
          stroke: var(--grampsjs-body-font-color-30);
          stroke-width: ${LINE};
          fill: none;
        }

        .line.marriage {
          stroke-dasharray: 4 3;
        }

        a.person {
          position: absolute;
          height: ${H}px;
          box-sizing: border-box;
          border-radius: 8px;
          padding: 0 8px;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          line-height: 1.25;
          text-decoration: none;
          font-size: 14px;
          background: var(--grampsjs-tonal-color);
          color: var(--grampsjs-on-tonal-color);
        }

        a.person span,
        a.person small {
          max-width: 100%;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        a.person small {
          font-size: 12px;
          color: var(--grampsjs-body-font-color-60);
        }

        a.person.home {
          background: var(--md-sys-color-primary);
          color: var(--md-sys-color-on-primary);
        }

        a.person.self {
          background: var(--md-sys-color-surface, #fff);
          border: ${LINE}px solid var(--md-sys-color-primary);
          color: var(--md-sys-color-primary);
          font-weight: 600;
        }
      `,
    ]
  }

  static get properties() {
    return {
      steps: {type: Array},
      _people: {type: Object, state: true},
    }
  }

  constructor() {
    super()
    this.steps = []
    this._people = {}
    this._requested = ''
  }

  willUpdate(changed) {
    if (changed.has('steps') || changed.has('appState')) {
      const handles = (this.steps || []).map(s => s.handle)
      const key = handles.join(',')
      if (key && key !== this._requested && this.appState?.apiGet) {
        this._requested = key
        this._load(handles, key)
      }
    }
  }

  async _load(handles, key) {
    const res = await this.appState.apiGet(
      `/api/people/?handles=${handles.join(
        ','
      )}&keys=handle,gramps_id,profile&profile=self`
    )
    if (key !== this._requested || !('data' in res)) {
      return
    }
    this._people = Object.fromEntries(res.data.map(p => [p.handle, p]))
  }

  _name(node) {
    const person = this._people[node.handle]
    return person
      ? `${person.profile?.name_given || ''} ${
          person.profile?.name_surname || ''
        }`.trim() || '...'
      : '...'
  }

  firstUpdated() {
    // text is measured in the page font, which may still be loading
    document.fonts?.ready.then(() => this.requestUpdate())
  }

  // the rendered width of a text in the diagram's font
  _textWidth(text, size, weight) {
    if (!this._canvas) {
      this._canvas = document.createElement('canvas').getContext('2d')
    }
    const family = getComputedStyle(this).fontFamily || 'sans-serif'
    this._canvas.font = `${weight} ${size}px ${family}`
    return this._canvas.measureText(text).width
  }

  render() {
    const {nodes, edges, cols, rows} = layoutRoute(this.steps)
    if (nodes.length < 2) {
      return ''
    }
    const count = nodes.length
    const {widths, lefts} = columnLayout(
      nodes,
      cols,
      node => {
        const index = nodes.indexOf(node)
        const bold = index === count - 1 ? 600 : 400
        return Math.max(
          this._textWidth(this._name(node), 14, bold),
          this._textWidth(subLabel(node, index, count), 12, 400)
        )
      },
      {pad: PAD, min: MIN_W, max: MAX_W, gap: GAP}
    )
    const box = node => ({
      x: lefts[node.col],
      y: node.row * ROW,
      w: widths[node.col],
    })
    const width = lefts[cols - 1] + widths[cols - 1]
    const height = (rows - 1) * ROW + H
    return html`
      <div class="diagram" style="width:${width}px;height:${height}px">
        <svg width="${width}" height="${height}">
          ${edges.map(edge =>
            this._renderEdge(
              box(nodes[edge.from]),
              box(nodes[edge.to]),
              edge.kind
            )
          )}
        </svg>
        ${nodes.map((node, index) =>
          this._renderPerson(node, index, count, box(node))
        )}
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderEdge(a, b, kind) {
    if (a.y === b.y) {
      // a sibling or a marriage, side by side
      const [left, right] = a.x < b.x ? [a, b] : [b, a]
      const y0 = left.y + H / 2
      const x0 = left.x + left.w
      const x1 = right.x
      if (kind === 'marriage') {
        return svg`<line class="line marriage" x1="${x0}" y1="${
          y0 - 2.5
        }" x2="${x1}" y2="${y0 - 2.5}"></line>
          <line class="line marriage" x1="${x0}" y1="${
          y0 + 2.5
        }" x2="${x1}" y2="${y0 + 2.5}"></line>`
      }
      return svg`<line class="line" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y0}"></line>`
    }
    const [upper, lower] = a.y < b.y ? [a, b] : [b, a]
    const xu = upper.x + upper.w / 2
    const xl = lower.x + lower.w / 2
    const y0 = upper.y + H
    const y1 = lower.y
    const mid = (y0 + y1) / 2
    return svg`<path class="line" d="M ${xu} ${y0} V ${mid} H ${xl} V ${y1}"></path>`
  }

  _renderPerson(node, index, count, {x, y, w}) {
    const person = this._people[node.handle]
    const name = this._name(node)
    let cls = ''
    if (index === 0) {
      cls = 'home'
    } else if (index === count - 1) {
      cls = 'self'
    }
    const sub = subLabel(node, index, count)
    return html`<a
      class="person ${cls}"
      href="${person ? `/person/${person.gramps_id}` : '#'}"
      style="left:${x}px;top:${y}px;width:${w}px"
      title="${name}${sub ? ` (${sub})` : ''}"
      ><span>${name}</span>${sub ? html`<small>${sub}</small>` : ''}</a
    >`
  }
}

window.customElements.define(
  'grampsjs-relationship-diagram',
  GrampsjsRelationshipDiagram
)
