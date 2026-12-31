import {html, css, LitElement} from 'lit'

import {createEveryoneDrawing} from '../charts/EveryoneDrawing.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {sharedStyles} from '../SharedStyles.js'
import {fireEvent} from '../util.js'

// The drawing is the same for every person, so it is kept while the user
// switches between charts, until the tree changes
let cached = null

const isDark = () =>
  document.documentElement.getAttribute('data-theme') === 'dark'

// The color of the page, which depends on the theme and its accent color
const pageColor = () =>
  getComputedStyle(document.documentElement)
    .getPropertyValue('--md-sys-color-surface')
    .trim()

// Everyone in the tree, one dot per person. The backend computes the drawing
// when the tree changes and serves it at `/api/everyone/`:
// - `people`: [Gramps ID, name, year of birth, year of death, generation,
//   branch, direct ancestor, next step toward the center, year of birth or
//   its estimate, likely range of the estimate, surname]
// - `families`: [branch, next step toward the center]
// - `links`: [from, to, 1 for a child and 0 for a partner, 1 for a loop], with
//   people counted first and then families
// - `layout`: the position of each person and family in `xy`, and in `up` the
//   steps toward the center that differ in the drawing
// - `center`: the Gramps ID of the person in the middle
// - `branches` and `kin`: the names of the main branches and, with the Gramps
//   ID of the person they start at, of the smaller ones
export class GrampsjsEveryoneChart extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        #container {
          position: relative;
          height: calc(var(--grampsjs-content-height) - 85px);
          min-height: 320px;
          overflow: hidden;
        }

        canvas {
          position: absolute;
          inset: 0;
          width: 100%;
          height: 100%;
          touch-action: none;
          cursor: grab;
        }

        #message {
          padding: 140px 20px 0;
          text-align: center;
        }

        .panel {
          background-color: var(--md-sys-color-surface-container-low);
          border-radius: 12px;
          padding: 10px 14px;
          font-size: 14px;
          line-height: 1.4;
        }

        #side {
          position: absolute;
          top: 0;
          right: 16px;
          width: 250px;
          max-height: calc(100% - 8px);
          display: flex;
          flex-direction: column;
          gap: 8px;
          pointer-events: none;
        }

        #side > * {
          pointer-events: auto;
        }

        #info {
          pointer-events: none;
        }

        #info div + div {
          margin-top: 4px;
        }

        .muted {
          color: var(--grampsjs-body-font-color-60);
        }

        input {
          box-sizing: border-box;
          width: 100%;
          height: 40px;
          padding: 0 14px;
          border: 1px solid var(--md-sys-color-outline-variant);
          border-radius: 12px;
          background-color: var(--md-sys-color-surface);
          color: inherit;
          font: inherit;
          font-size: 14px;
        }

        #hits,
        #line {
          overflow: auto;
          min-height: 0;
        }

        #hits {
          max-height: 300px;
          padding: 4px 0;
        }

        #line ol {
          margin: 6px 0 0;
          padding: 0 0 0 22px;
        }

        #line button,
        #hits button {
          border: 0;
          background: none;
          color: inherit;
          font: inherit;
          text-align: left;
          cursor: pointer;
        }

        #line button {
          padding: 1px 0;
          vertical-align: top;
        }

        #hits button {
          display: block;
          width: 100%;
          padding: 8px 14px;
        }

        #line button:hover,
        #hits button:hover {
          text-decoration: underline;
        }

        #key {
          position: absolute;
          left: 0;
          bottom: 0;
          width: 230px;
          pointer-events: none;
          font-size: 13px;
        }

        #key i {
          display: block;
          height: 10px;
          margin: 4px 0 2px;
          border-radius: 5px;
        }

        #key div {
          display: flex;
          justify-content: space-between;
        }

        @media (max-width: 768px) {
          #side {
            top: auto;
            bottom: 0;
            left: 0;
            width: auto;
            max-height: 35%;
          }

          #key {
            display: none;
          }
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      age: {type: Boolean},
      _info: {state: true},
      _words: {state: true},
      _error: {state: true},
      _ready: {state: true},
      _dark: {state: true},
      _page: {state: true},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.age = false
    this._info = null
    this._words = []
    this._error = ''
    this._ready = false
    this._dark = isDark()
    this._page = pageColor()
    this._drawing = null
    this._boundDbChanged = () => {
      cached = null
      this._load()
    }
  }

  // What the zoom buttons and keys of the family tree page call
  get viewport() {
    return this._drawing?.viewport
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('db:changed', this._boundDbChanged)
    this._themeObserver = new MutationObserver(() => {
      this._dark = isDark()
      this._page = pageColor()
    })
    this._themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style'],
    })
  }

  disconnectedCallback() {
    super.disconnectedCallback()
    window.removeEventListener('db:changed', this._boundDbChanged)
    this._themeObserver.disconnect()
    this._resizeObserver?.disconnect()
    this._drawing?.destroy()
    this._drawing = null
  }

  firstUpdated() {
    this._resizeObserver = new ResizeObserver(() => this._resize())
    this._resizeObserver.observe(this._container)
    this._load()
  }

  get _container() {
    return this.renderRoot.getElementById('container')
  }

  _resize() {
    const {offsetWidth, offsetHeight} = this._container
    this._drawing?.resize(offsetWidth, offsetHeight)
  }

  async _load() {
    if (!cached) {
      const result = await this.appState.apiGet('/api/everyone/')
      if (!('data' in result)) {
        this._error = result.error
        return
      }
      cached = result.data
    }
    if (!this.isConnected) {
      return
    }
    this._error = ''
    this._drawing?.destroy()
    this._drawing = createEveryoneDrawing({
      canvas: this.renderRoot.querySelector('canvas'),
      data: cached,
      onHover: info => {
        this._info = info
      },
      onSelect: grampsId => this._select(grampsId),
      onDeselect: () => fireEvent(this, 'everyone:deselected'),
    })
    this._resize()
    this._ready = true
    this._shown = undefined
    this.requestUpdate()
  }

  // Selects a person like the other charts, which shows them above the chart
  _select(grampsId) {
    // The person was picked in the drawing, so it does not need to move
    this._picked = grampsId
    fireEvent(this, 'pedigree:person-selected', {grampsId})
  }

  willUpdate() {
    const drawing = this._drawing
    if (!drawing) {
      return
    }
    drawing.setDark(this._dark, this._page)
    drawing.setAge(this.age)
    drawing.setHome(this.appState.settings.homePerson)
    if (this.grampsId !== this._shown) {
      // Opens with the whole tree; a person selected elsewhere is moved into
      // view later on
      const move = this._shown !== undefined && this.grampsId !== this._picked
      this._shown = this.grampsId
      this._picked = undefined
      drawing.select(this.grampsId, move)
    }
  }

  render() {
    return html`
      <div id="container">
        <canvas role="img" aria-label="${this._('Everyone')}"></canvas>
        ${this._error
          ? html`<p id="message">
              ${this._('The drawing of everyone is not available.')}
              ${this._error}
            </p>`
          : ''}
        ${this._ready ? this._renderSide() : ''}
        ${this._ready && this.age ? this._renderKey() : ''}
      </div>
    `
  }

  _renderSide() {
    const route = this._drawing?.route() ?? []
    return html`
      <div id="side">
        <input
          type="search"
          placeholder="${this._('Find a person')}"
          aria-label="${this._('Find a person')}"
          autocomplete="off"
          @input=${this._handleInput}
          @keydown=${this._handleInputKey}
        />
        ${this._words.length ? this._renderHits() : ''}
        ${this._info ? this._renderInfo() : ''}
        ${route.length > 1 ? this._renderLine(route) : ''}
      </div>
    `
  }

  _handleInput(e) {
    this._words = e.target.value.toLowerCase().split(/\s+/).filter(Boolean)
  }

  _handleInputKey(e) {
    if (e.key === 'Escape') {
      e.target.value = ''
      this._words = []
    } else if (e.key === 'Enter') {
      const [person] = this._drawing.find(this._words)
      if (person && this._words.length) {
        this._pickHit(person.id)
      }
    }
  }

  _pickHit(grampsId) {
    this._words = []
    this.renderRoot.querySelector('input').value = ''
    if (grampsId === this.grampsId) {
      this._drawing.select(grampsId, true)
    } else {
      fireEvent(this, 'pedigree:person-selected', {grampsId})
    }
  }

  _renderHits() {
    const people = this._drawing.find(this._words).slice(0, 40)
    return html`
      <div id="hits" class="panel">
        ${people.map(
          person => html`<button @click=${() => this._pickHit(person.id)}>
            ${this._nameWithDates(person)}
          </button>`
        )}
        ${people.length === 0
          ? html`<div style="padding: 6px 14px">${this._('None')}</div>`
          : ''}
      </div>
    `
  }

  _nameWithDates({name, life}) {
    return life ? `${name}, ${life}` : name
  }

  // The branch and the person under the pointer
  _renderInfo() {
    const {branch, person} = this._info
    return html`
      <div id="info" class="panel">
        ${branch
          ? html`<div>
                <b>${this._branchName(branch.name)}</b>,
                ${this._count(branch.people)}
              </div>
              ${branch.within
                ? html`<div class="muted">
                    ${this._('Part of the %s', this._branchName(branch.within))}
                  </div>`
                : ''}
              ${branch.start
                ? html`<div class="muted">
                    ${this._('Starts with %s', branch.start.join(' & '))}
                  </div>`
                : ''}`
          : ''}
        ${person
          ? html`<div>
              ${this._nameWithDates(person)}
              ${this._renderEstimate(person.estimate)}
              <div class="muted">${this._generation(person)}</div>
            </div>`
          : ''}
      </div>
    `
  }

  _branchName(name) {
    return name ? this._('%s branch', name) : this._('Close family')
  }

  _count(people) {
    return people === 1
      ? this._('1 person')
      : this._('%s people', people.toLocaleString())
  }

  _renderEstimate(estimate) {
    if (!estimate) {
      return ''
    }
    return html`<div class="muted">
      ${Array.isArray(estimate)
        ? this._('Probably born %s', estimate.join('–'))
        : this._('Born c. %s', estimate)}
    </div>`
  }

  // Generations count from the home person
  _generation({ancestor, generation}) {
    const home = this._homeName
    if (ancestor) {
      return ancestor === 1
        ? this._('Parent of %s', home)
        : this._('Direct ancestor of %s, %s generations back', home, ancestor)
    }
    if (generation === null) {
      return ''
    }
    if (generation === 0) {
      return this._('Same generation as %s', home)
    }
    const count = Math.abs(generation)
    const generations =
      count === 1
        ? this._('1 generation')
        : this._('%s generations', count.toString())
    return generation > 0
      ? this._('%s before %s', generations, home)
      : this._('%s after %s', generations, home)
  }

  get _homeName() {
    const id = this.appState.settings.homePerson
    return this._drawing.personName(id) || id
  }

  // The people on the line from the selected person to the home person
  _renderLine(route) {
    return html`
      <div id="line" class="panel">
        <b>${this._('Line to %s', route.at(-1).name)}</b>
        <ol>
          ${route.map(
            person => html`<li>
              <button @click=${() => this._pickHit(person.id)}>
                ${person.name}
                ${person.life
                  ? html`<span class="muted">${person.life}</span>`
                  : ''}
              </button>
            </li>`
          )}
        </ol>
      </div>
    `
  }

  _renderKey() {
    const {firstYear, lastYear} = this._drawing
    return html`
      <div id="key" class="panel">
        ${this._('Year of birth')}
        <i style="background: ${this._drawing.ramp()}"></i>
        <div>
          <span>${firstYear}</span>
          <span>${Math.round((firstYear + lastYear) / 2)}</span>
          <span>${lastYear}</span>
        </div>
      </div>
    `
  }
}

window.customElements.define('grampsjs-everyone-chart', GrampsjsEveryoneChart)
