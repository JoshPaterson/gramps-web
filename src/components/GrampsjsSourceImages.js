import {LitElement, html, css} from 'lit'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  collectPlaceImages,
  collectSourceImages,
  filterByContext,
  groupByImage,
  isBroadPlace,
  mediaHandlesNeeded,
} from '../sourceImages.js'
import '@material/web/button/text-button.js'
import './GrampsjsImg.js'
import './GrampsjsObjectLink.js'

// handles per request, to keep URLs short
const CHUNK = 40

// sources with this tag are historical context, not evidence
const CONTEXT_TAG = 'Context'
let contextTagPromise = null

/*
The images behind a list of citations, as a gallery. Each citation shows its
own media references (cropped to their regions) or, if it has none, the
images of its source. With `context` set, only citations of sources tagged
Context are shown; otherwise only the others. With `place` set, the images
of that place follow under its name: its own media and those behind its
citations. For a town or larger they stay closed until asked for, since they
rarely show where the event happened. After loading, the element fires
`source-images-count` with {context, count}, counting both.
*/
export class GrampsjsSourceImages extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        p.empty {
          color: var(--grampsjs-body-font-color-50);
        }
        .tile {
          margin: 0 0 20px;
        }
        .tile a.image {
          display: inline-block;
          max-width: 100%;
        }
        .tile grampsjs-img {
          max-width: 100%;
        }
        .frame {
          position: relative;
          display: inline-block;
          max-width: 100%;
          line-height: 0;
        }
        .region {
          position: absolute;
          border: 2px solid var(--md-sys-color-primary, #d9480f);
          box-sizing: border-box;
          pointer-events: none;
        }
        h4 {
          margin: 0 0 12px;
        }
        .caption {
          font-size: 0.875rem;
          color: var(--grampsjs-body-font-color-60);
          margin-top: 4px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      citationHandles: {type: Array},
      context: {type: Boolean},
      place: {type: Object},
      _tiles: {type: Array, state: true},
      _placeTiles: {type: Array, state: true},
      _placeOpen: {type: Boolean, state: true},
      _loading: {type: Boolean, state: true},
    }
  }

  constructor() {
    super()
    this.citationHandles = []
    this.context = false
    this.place = null
    this._tiles = []
    this._placeTiles = []
    this._placeOpen = false
    this._loading = false
    this._requested = ''
  }

  willUpdate(changed) {
    if (
      changed.has('citationHandles') ||
      changed.has('context') ||
      changed.has('place') ||
      changed.has('appState')
    ) {
      const key = [
        this.context,
        (this.citationHandles || []).join(','),
        this.place?.handle,
        (this.place?.citation_list || []).join(','),
        (this.place?.media_list || []).map(ref => ref.ref).join(','),
      ].join('|')
      if (key !== this._requested && this.appState?.apiGet) {
        this._requested = key
        this._placeOpen = false
        this._load(key)
      }
    }
  }

  async _fetchAll(endpoint, handles, keys) {
    const results = []
    for (let i = 0; i < handles.length; i += CHUNK) {
      const chunk = handles.slice(i, i + CHUNK)
      // eslint-disable-next-line no-await-in-loop
      const res = await this.appState.apiGet(
        `/api/${endpoint}/?handles=${chunk.join(',')}&keys=${keys}`
      )
      if ('data' in res) {
        results.push(...res.data)
      }
    }
    return results
  }

  async _load(key) {
    const own = this.citationHandles || []
    const place = this.place
    const handles = [...new Set([...own, ...(place?.citation_list || [])])]
    if (!handles.length && !place?.media_list?.length) {
      this._tiles = []
      this._placeTiles = []
      this._announce()
      return
    }
    this._loading = true
    const citationsByHandle = new Map(
      (
        await this._fetchAll(
          'citations',
          handles,
          'handle,gramps_id,page,source_handle,media_list'
        )
      ).map(c => [c.handle, c])
    )
    const sourceHandles = [
      ...new Set(
        [...citationsByHandle.values()]
          .map(c => c.source_handle)
          .filter(Boolean)
      ),
    ]
    const sources = await this._fetchAll(
      'sources',
      sourceHandles,
      'handle,gramps_id,media_list,tag_list'
    )
    const contextTag = await this._contextTag()
    // the citations to show among the given ones, in their order
    const shownOf = list =>
      filterByContext(
        list.map(h => citationsByHandle.get(h)).filter(Boolean),
        sources,
        contextTag,
        this.context
      )
    const shown = shownOf(own)
    const placeShown = shownOf(place?.citation_list || [])
    const mediaHandles = new Set([
      ...mediaHandlesNeeded([...shown, ...placeShown], sources),
      ...(place?.media_list || []).map(ref => ref.ref),
    ])
    const media = await this._fetchAll(
      'media',
      [...mediaHandles],
      'handle,gramps_id,mime,checksum,desc,private'
    )
    if (key !== this._requested) {
      return
    }
    const mediaByHandle = new Map(media.map(m => [m.handle, m]))
    this._tiles = collectSourceImages(shown, sources, mediaByHandle)
    this._placeTiles = place
      ? collectPlaceImages(
          place,
          placeShown,
          sources,
          mediaByHandle,
          this._tiles
        )
      : []
    this._loading = false
    this._announce()
  }

  _announce() {
    this.dispatchEvent(
      new CustomEvent('source-images-count', {
        detail: {
          context: this.context,
          count: this._tiles.length + this._placeTiles.length,
        },
      })
    )
  }

  // handle of the Context tag, fetched once per page load
  _contextTag() {
    if (!contextTagPromise) {
      contextTagPromise = this.appState
        .apiGet('/api/tags/?keys=handle,name')
        .then(res =>
          'data' in res
            ? res.data.find(t => t.name === CONTEXT_TAG)?.handle || ''
            : ''
        )
    }
    return contextTagPromise
  }

  render() {
    const empty = !this._tiles.length && !this._placeTiles.length
    if (this._loading && empty) {
      return html`<p class="empty">${this._('Loading items...')}</p>`
    }
    if (empty) {
      return html`<p class="empty">${this._('No items')}</p>`
    }
    return html`${groupByImage(this._tiles).map(group =>
      this._renderGroup(group)
    )}
    ${this._placeTiles.length ? this._renderPlace() : ''}`
  }

  _renderPlace() {
    const groups = groupByImage(this._placeTiles)
    const open = this._placeOpen || !isBroadPlace(this.place)
    return html`
      <h4>
        <grampsjs-object-link
          object-type="place"
          gramps-id="${this.place.gramps_id}"
          >${this.place.name?.value ||
          this.place.title ||
          this._('Place')}</grampsjs-object-link
        >
      </h4>
      ${open
        ? groups.map(group => this._renderGroup(group))
        : html`<md-text-button @click="${this._openPlace}"
            >${this._('Show images')} (${groups.length})</md-text-button
          >`}
    `
  }

  _openPlace() {
    this._placeOpen = true
  }

  // One region is shown as a crop; several regions on the same image, or a
  // whole-image reference, show the whole image with each region outlined.
  _renderGroup({media, rects, citations, whole}) {
    const crop = rects.length === 1 && !whole ? rects[0] : null
    return html`
      <div class="tile">
        <a class="image" href="/media/${media.gramps_id}">
          <span class="frame">
            <grampsjs-img
              handle="${media.handle}"
              size="${crop ? 800 : 600}"
              .rect="${crop || []}"
              mime="${media.mime}"
              checksum="${media.checksum}"
              border
              radius="4"
            ></grampsjs-img>
            ${crop
              ? ''
              : rects.map(
                  r => html`<span
                    class="region"
                    style="left:${r[0]}%;top:${r[1]}%;width:${r[2] -
                    r[0]}%;height:${r[3] - r[1]}%"
                  ></span>`
                )}
          </span>
        </a>
        <div class="caption">
          ${citations.length ? '' : media.desc}
          ${citations.map(
            (citation, i) => html`${i ? html`<br />` : ''}<a
                href="/citation/${citation.gramps_id}"
                >${citation.gramps_id}</a
              >${citation.page ? html` &middot; ${citation.page}` : ''}`
          )}
        </div>
      </div>
    `
  }
}

window.customElements.define('grampsjs-source-images', GrampsjsSourceImages)
