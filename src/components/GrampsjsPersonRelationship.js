/*
Component showing the relationship string for two people by handle
*/

import {css, html} from 'lit'
import {GrampsjsConnectedComponent} from './GrampsjsConnectedComponent.js'
import {apiVersionAtLeast} from '../util.js'
import {routeFor} from '../relationshipDiagram.js'
import {markHalf} from '../halfRelationship.js'
import {describeStep, throughMarriage} from '../stepRelationship.js'
import './GrampsjsRelationshipDiagram.js'

// The chains of family links between two people are available from Gramps
// Web API 3.26 on
export function supportsRelationPaths(dbInfo) {
  return apiVersionAtLeast(dbInfo, 3, 26)
}

// Whether the backend has the fast filter rule for the people between two
// people, ConnectionPathBetween, which Gramps Web API 3.27 adds
export const hasConnectionRule = dbInfo => apiVersionAtLeast(dbInfo, 3, 27)

// The generations searched for a common ancestor. From Gramps Web API 3.27
// on, the search reads only the ancestors it needs, so it stays fast up to
// 99 generations.
export function relationDepth(dbInfo) {
  return apiVersionAtLeast(dbInfo, 3, 27) ? 99 : 20
}

// The relationship of the last person on the first chain that has one, such
// as "sister-in-law", or '' if no chain has one. Chains run shortest first.
export function connectionLabel(paths) {
  for (const path of paths ?? []) {
    const label = path.steps?.at(-1)?.relationship_string
    if (label) {
      return label
    }
  }
  return ''
}

// The index of the farthest person on a chain whose relationship to the
// first person has a name, or 0 if none does
export function farthestLabeled(steps) {
  for (let i = (steps?.length ?? 0) - 1; i > 0; i -= 1) {
    if (steps[i]?.relationship_string) {
      return i
    }
  }
  return 0
}

// A chain of named relationships, each of a person to the one before, as
// one phrase about the last person: ['grandmother', 'half-brother',
// 'husband'] becomes "husband of half-brother of grandmother"
export function chainPhrase(labels) {
  return [...labels].reverse().join(' of ')
}

// The steps of a chain that has no name as a whole, described by its named
// parts: the chain is cut at the farthest person with a named relationship
// and the rest is described from them, using the shortest chain from there
// that `fetchSteps(fromHandle, toHandle)` returns. Returns {label, steps},
// the steps being the route the description follows, or null if some part
// has no name.
export async function describeChain(steps, fetchSteps) {
  const labels = []
  // the people the description passes through, in order; after the first
  // part their relationships are to someone else, so they are dropped
  const route = []
  let current = steps
  const target = steps?.at(-1)?.handle
  for (let part = 0; part < 10 && current?.length > 1; part += 1) {
    const index = farthestLabeled(current)
    if (index === 0) {
      return null
    }
    // eslint-disable-next-line no-await-in-loop
    const named = await describeStep(current.slice(0, index + 1), fetchSteps)
    labels.push(named.label)
    const taken = named.steps.slice(part === 0 ? 0 : 1)
    route.push(
      ...(part === 0
        ? taken
        : taken.map(step => ({...step, relationship_string: ''})))
    )
    if (index === current.length - 1) {
      return {label: chainPhrase(labels), steps: route}
    }
    // eslint-disable-next-line no-await-in-loop
    current = await fetchSteps(current[index].handle, target)
  }
  return null
}

// The chains that do not wander: a chain is dropped if it reaches one of
// the first person's direct ancestors other than by going straight up, such
// as reaching a grandfather as the partner of a grandmother
export function directChains(paths) {
  const ancestors = new Set()
  for (const path of paths ?? []) {
    for (const step of (path.steps ?? []).slice(1)) {
      if (step.link !== 'parent') {
        break
      }
      ancestors.add(step.handle)
    }
  }
  return (paths ?? []).filter(path => {
    const steps = path.steps ?? []
    let straight = true
    return steps.slice(1).every(step => {
      straight = straight && step.link === 'parent'
      return straight || !ancestors.has(step.handle)
    })
  })
}

// The number of links on the chain between two blood relatives, counted as
// the chains are served: up to the common ancestor's child, one link across
// to their sibling, then down. Null if they are not blood relatives.
export function bloodLinks(data) {
  const origin = data?.distance_common_origin
  const other = data?.distance_common_other
  if (!data?.relationship_string || !(origin >= 0) || !(other >= 0)) {
    return null
  }
  return origin > 0 && other > 0 ? origin + other - 1 : origin + other
}

// The most links searched for a route between blood relatives, as set in the
// backend by server/owner_only/install.py
const MAX_BLOOD_LINKS = 30

// The links to search for the route between blood relatives `links` apart. A
// backend without the longer limit only accepts up to 15.
export function bloodSearchDepth(links) {
  return Math.min(MAX_BLOOD_LINKS, Math.max(15, links ?? 0))
}

// Whether the relationship is that of a couple, such as "husband". It is
// served like a blood relationship but without a common ancestor.
export function isCouple(data) {
  return Boolean(data?.relationship_string) && data.distance_common_origin < 0
}

// The closest relationship through a marriage on a chain shorter than
// `links`, as {label, steps}, or null. Chains run shortest first. A chain
// with no name as a whole, such as the great-grandnephew of a great
// stepgrandfather, is described part by part if `describe(steps)` is given.
export async function closestMarriage(paths, links, describe) {
  for (const path of directChains(paths)) {
    const steps = path.steps ?? []
    if (steps.length - 1 >= links) {
      break
    }
    if (steps.some(s => s.link === 'spouse')) {
      const label = steps.at(-1)?.relationship_string
      if (label) {
        return {label, steps}
      }
      // eslint-disable-next-line no-await-in-loop
      const found = describe ? await describe(steps) : null
      if (found) {
        return found
      }
    }
  }
  return null
}

export class GrampsjsPersonRelationship extends GrampsjsConnectedComponent {
  static get styles() {
    return [
      super.styles,
      css`
        .other {
          color: var(--grampsjs-body-font-color-60);
        }
      `,
    ]
  }

  static get properties() {
    return {
      person1: {type: String},
      person2: {type: String},
      _routes: {type: Array, state: true},
      // The app path the relationship links to, such as a chart of how the
      // two are related, or '' for no link
      href: {type: String},
    }
  }

  constructor() {
    super()
    this.person1 = ''
    this.person2 = ''
    // the steps of the routes the shown relationships follow
    this._routes = []
    this.href = ''
  }

  getUrl() {
    return `/api/relations/${this.person1}/${
      this.person2
    }?depth=${relationDepth(this.appState?.dbInfo)}&locale=${
      this.appState.i18n.lang || 'en'
    }`
  }

  // Without a blood relationship, the people may still be related through
  // a marriage, such as a sister-in-law. A distant blood relative may also
  // be related more closely through a marriage, such as a father-in-law
  // who is also a fifteenth cousin: then both are shown, closest first.
  async _updateGetData(url) {
    this._routes = []
    await super._updateGetData(url)
    const relation = this._data?.data
    if (
      this.getUrl() !== url ||
      this.person1 === this.person2 ||
      relation?.relationship_string === undefined ||
      !supportsRelationPaths(this.appState?.dbInfo)
    ) {
      return
    }
    let blood = relation.relationship_string
    const links = bloodLinks(relation)
    const data = await this.appState.apiGet(
      `/api/relations/${this.person1}/${this.person2}/paths?max=10&locale=${
        this.appState.i18n.lang || 'en'
      }`
    )
    // the people may have changed while the chains were loading
    if (this.getUrl() !== url) {
      return
    }
    // the relationships as served, and with "half" where it applies
    const served = data?.data ?? []
    const paths = await this._completePaths(served)
    if (this.getUrl() !== url) {
      return
    }
    if (blood === '') {
      const found = await this._describeClosest(paths)
      if (found && this.getUrl() === url) {
        this._data = {data: {...relation, relationship_string: found.label}}
        await this._showRoutes([found.steps], url)
      }
      return
    }
    // a couple is linked by their marriage, not through a child of theirs
    if (isCouple(relation)) {
      const steps = await this._routeFor(served, blood, false)
      if (this.getUrl() === url && steps?.length > 1) {
        this._routes = [steps]
      }
      return
    }
    // a chain through a marriage has at least two links, so it cannot be
    // closer than a parent, sibling or grandparent
    const marriage =
      links > 2
        ? await closestMarriage(
            paths,
            links,
            this._english()
              ? steps => describeChain(steps, (f, t) => this._fetchSteps(f, t))
              : null
          )
        : null
    // the first route with the blood relationship is the shortest, so if
    // that one is half there is no full relationship of the same name
    let bloodSteps = await this._routeFor(served, blood, true, links)
    const bloodServed = bloodSteps?.at(-1)?.relationship_string
    bloodSteps = await this._completeSteps(bloodSteps)
    const marriageDiffers = marriage && marriage.label !== blood
    if (bloodServed === blood) {
      const named = await this._describeStep(bloodSteps)
      blood = named.label
      bloodSteps = named.steps
    }
    const shown = marriageDiffers ? await this._describeRoute(marriage) : null
    if (this.getUrl() !== url) {
      return
    }
    this._data = {data: {...relation, relationship_string: blood}}
    const routes = []
    if (shown && shown.label !== blood) {
      this._data = {
        data: {
          ...relation,
          relationship_string: shown.label,
          other_relationship_string: blood,
        },
      }
      routes.push(shown.steps)
    }
    routes.push(bloodSteps)
    await this._showRoutes(
      routes.filter(steps => steps?.length > 1),
      url
    )
  }

  // Shows the routes, with the relationships of the birth parents that were
  // added on the way to a step-parent
  async _showRoutes(routes, url) {
    const named = await Promise.all(
      routes.map(steps =>
        Promise.all(
          steps.map(async (step, i) => {
            const known = i === 1 || steps[i - 1]?.relationship_string
            if (!step.unnamed || !known) {
              return step
            }
            const res = await this.appState.apiGet(
              `/api/relations/${steps[0].handle}/${
                step.handle
              }?depth=${relationDepth(this.appState?.dbInfo)}&locale=${
                this.appState.i18n.lang || 'en'
              }`
            )
            return {
              ...step,
              relationship_string: res?.data?.relationship_string || '',
            }
          })
        )
      )
    )
    if (this.getUrl() === url) {
      this._routes = named
    }
  }

  // The steps of the route a label follows. A blood relationship can be
  // farther than the shortest routes loaded, which may all go through a
  // couple: then the shortest route between blood relatives is loaded.
  async _routeFor(paths, label, isBlood, links = null) {
    const found = routeFor(paths, label, isBlood)
    if (!isBlood || found) {
      return found?.steps
    }
    const res = await this.appState.apiGet(
      `/api/relations/${this.person1}/${
        this.person2
      }/paths?max=1&blood_only=true&depth=${bloodSearchDepth(links)}&locale=${
        this.appState.i18n.lang || 'en'
      }`
    )
    if (res?.data?.[0]) {
      return res.data[0].steps
    }
    // a step relationship farther than the routes loaded
    if (!/step/.test(label)) {
      return undefined
    }
    const far = await this.appState.apiGet(
      `/api/relations/${this.person1}/${
        this.person2
      }/paths?max=20&depth=15&locale=${this.appState.i18n.lang || 'en'}`
    )
    return routeFor(far?.data, label, true)?.steps
  }

  // The relationship along the shortest route that has one. A route with no
  // name as a whole, such as the husband of a cousin of a half-brother, is
  // described part by part (in English only).
  async _describeClosest(paths) {
    for (const path of directChains(paths)) {
      const label = path.steps?.at(-1)?.relationship_string
      if (label) {
        return this._describeRoute({label, steps: path.steps})
      }
      if (this._english()) {
        // eslint-disable-next-line no-await-in-loop
        const found = await describeChain(path.steps, (from, to) =>
          this._fetchSteps(from, to)
        )
        if (found) {
          return found
        }
      }
    }
    return null
  }

  _english() {
    return (this.appState.i18n.lang || 'en').startsWith('en')
  }

  // The paths with "half" added to their relationships (in English only)
  async _markHalfPaths(paths) {
    if (!this._english() || !paths.length) {
      return paths
    }
    const chains = await markHalf(
      paths.map(path => path.steps ?? []),
      (...args) => this._fetchObjects(...args)
    )
    return paths.map((path, i) => ({...path, steps: chains[i]}))
  }

  // The paths as described and drawn: with "half" added, and with step-parents
  // reached through their marriage to the birth parent
  async _completePaths(paths) {
    const marked = await this._markHalfPaths(paths)
    const chains = await throughMarriage(
      marked.map(path => path.steps ?? []),
      (...args) => this._fetchObjects(...args)
    )
    return marked.map((path, i) => ({...path, steps: chains[i]}))
  }

  // the same for the steps of one path
  async _completeSteps(steps) {
    return steps ? (await this._completePaths([{steps}]))[0].steps : steps
  }

  // The relationship of the last person on a chain and the steps to show,
  // described from the step-parent if it is a step relationship (in English
  // only)
  async _describeStep(steps) {
    return this._english()
      ? describeStep(steps, (from, to) => this._fetchSteps(from, to))
      : {label: steps.at(-1).relationship_string, steps}
  }

  // the same for a {label, steps} that may be described part by part already
  async _describeRoute({label, steps}) {
    return steps.at(-1).relationship_string === label
      ? this._describeStep(steps)
      : {label, steps}
  }

  async _fetchObjects(endpoint, handles, keys) {
    const res = await this.appState.apiGet(
      `/api/${endpoint}/?handles=${handles.join(',')}&keys=${keys}`
    )
    return res?.data ?? []
  }

  // the steps of the shortest chain between two people, or []
  async _fetchSteps(from, to) {
    const res = await this.appState.apiGet(
      `/api/relations/${from}/${to}/paths?max=1&locale=${
        this.appState.i18n.lang || 'en'
      }`
    )
    return this._completeSteps(res?.data?.[0]?.steps ?? [])
  }

  // eslint-disable-next-line class-methods-use-this
  renderLoading() {
    return html`<span class="skeleton" style="width:7em;">&nbsp;</span>`
  }

  renderContent() {
    const relation = this._data?.data?.relationship_string
    if (this.person1 === this.person2) {
      return html`${this._('self')}`
    }
    if (relation === undefined) {
      return html`&nbsp;`
    }
    if (relation === '') {
      return html`${this._('Not Related')}`
    }
    const other = this._data.data.other_relationship_string
    const content = html`${relation}
    ${other ? html`<div class="other">${other}</div>` : ''}`
    return html`${this.href
      ? html`<a href="/${this.href}">${content}</a>`
      : content}
    ${this._routes.length
      ? html`<grampsjs-relationship-diagram
          .appState="${this.appState}"
          .routes="${this._routes}"
        ></grampsjs-relationship-diagram>`
      : ''}`
  }
}

window.customElements.define(
  'grampsjs-person-relationship',
  GrampsjsPersonRelationship
)
