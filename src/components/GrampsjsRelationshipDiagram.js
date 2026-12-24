/*
A small diagram of the route between the home person and another person:
each person on the route as a tag linking to their page, joined by solid
lines for parents, children and siblings, dashed lines for step, adoptive and
foster parents and dashed double lines for marriages.
*/

import {LitElement, html, css, svg} from 'lit'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  childrenOnRoutes,
  columnLayout,
  isNonBirthLink,
  layoutRoutes,
  nonBirthLinks,
  subLabel,
} from '../relationshipDiagram.js'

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

        /* the lines are drawn opaque and faded as a group, so where two
           lines overlap they are no darker than one */
        .lines {
          opacity: 0.3;
        }

        .line {
          stroke: rgb(from var(--grampsjs-body-font-color) r g b);
          stroke-width: ${LINE};
          fill: none;
        }

        .line.marriage,
        .line.non-birth {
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
      routes: {type: Array},
      _people: {type: Object, state: true},
      _nonBirth: {type: Object, state: true},
    }
  }

  constructor() {
    super()
    this.routes = []
    this._people = {}
    this._nonBirth = new Set()
    this._requested = ''
  }

  willUpdate(changed) {
    if (changed.has('routes') || changed.has('appState')) {
      const handles = [
        ...new Set((this.routes || []).flat().map(s => s.handle)),
      ]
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
      )}&keys=handle,gramps_id,parent_family_list,profile&profile=self`
    )
    if (key !== this._requested || !('data' in res)) {
      return
    }
    this._people = Object.fromEntries(res.data.map(p => [p.handle, p]))
    await this._loadNonBirth(key)
  }

  // the parent links of the people shown that are not by birth
  async _loadNonBirth(key) {
    const families = [
      ...new Set(
        childrenOnRoutes(this.routes).flatMap(
          handle => this._people[handle]?.parent_family_list ?? []
        )
      ),
    ]
    if (!families.length) {
      return
    }
    const res = await this.appState.apiGet(
      `/api/families/?handles=${families.join(
        ','
      )}&keys=handle,father_handle,mother_handle,child_ref_list`
    )
    if (key === this._requested && 'data' in res) {
      this._nonBirth = nonBirthLinks(res.data)
    }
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
    const layout = layoutRoutes(this.routes)
    const {nodes, edges, cols, rows} = layout
    if (nodes.length < 2) {
      return ''
    }
    // the two ends: the home person and the person shown
    const home = this.routes[0][0].handle
    const self = this.routes[0].at(-1).handle
    const role = node => {
      if (node.handle === home) {
        return 'home'
      }
      return node.handle === self ? 'self' : ''
    }
    const {widths, lefts} = columnLayout(
      nodes,
      cols,
      node =>
        Math.max(
          this._textWidth(
            this._name(node),
            14,
            role(node) === 'self' ? 600 : 400
          ),
          this._textWidth(subLabel(node, role(node) !== ''), 12, 400)
        ),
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
          <g class="lines">
            ${edges.map((edge, i) =>
              this._renderEdge(box(nodes[edge.from]), box(nodes[edge.to]), {
                ...edge,
                nonBirth: isNonBirthLink(layout, i, this._nonBirth),
              })
            )}
          </g>
        </svg>
        ${nodes.map(node => this._renderPerson(node, role(node), box(node)))}
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderEdge(a, b, {kind, across, nonBirth}) {
    const cls = kind === 'marriage' ? 'line marriage' : 'line'
    // a marriage is two lines, either side of where one line would run
    const offsets = kind === 'marriage' ? [-2.5, 2.5] : [0]
    if (across && a.y === b.y) {
      // a sibling or a marriage, side by side
      const [left, right] = a.x < b.x ? [a, b] : [b, a]
      const y0 = left.y + H / 2
      return offsets.map(
        d =>
          svg`<line class="${cls}" x1="${left.x + left.w}" y1="${y0 + d}" x2="${
            right.x
          }" y2="${y0 + d}"></line>`
      )
    }
    const [upper, lower] = a.y < b.y ? [a, b] : [b, a]
    const xu = upper.x + upper.w / 2
    if (across) {
      // a sibling or a marriage of different generations: down from the
      // upper one, then across into the side of the lower one
      const toRight = lower.x > upper.x
      const side = toRight ? lower.x : lower.x + lower.w
      const yl = lower.y + H / 2
      return offsets.map(
        d =>
          svg`<path class="${cls}" d="M ${xu + d} ${upper.y + H} V ${
            yl + (toRight ? -d : d)
          } H ${side}"></path>`
      )
    }
    const xl = lower.x + lower.w / 2
    const y0 = upper.y + H
    const y1 = lower.y
    // turn just above the lower one, so a line spanning several
    // generations runs down its own column
    const mid = y1 - (ROW - H) / 2
    const line = nonBirth ? 'line non-birth' : 'line'
    return svg`<path class="${line}" d="M ${xu} ${y0} V ${mid} H ${xl} V ${y1}"></path>`
  }

  _renderPerson(node, cls, {x, y, w}) {
    const person = this._people[node.handle]
    const name = this._name(node)
    const sub = subLabel(node, cls !== '')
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
