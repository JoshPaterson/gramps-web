import {LitElement, html, css} from 'lit'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  collectSourceImages,
  filterByContext,
  groupByImage,
  mediaHandlesNeeded,
} from '../sourceImages.js'
import './GrampsjsImg.js'

// handles per request, to keep URLs short
const CHUNK = 40

// sources with this tag are historical context, not evidence
const CONTEXT_TAG = 'Context'
let contextTagPromise = null

/*
The images behind a list of citations, as a gallery. Each citation shows its
own media references (cropped to their regions) or, if it has none, the
images of its source. With `context` set, only citations of sources tagged
Context are shown; otherwise only the others. After loading, the element
fires `source-images-count` with {context, count}.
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
      _tiles: {type: Array, state: true},
      _loading: {type: Boolean, state: true},
    }
  }

  constructor() {
    super()
    this.citationHandles = []
    this.context = false
    this._tiles = []
    this._loading = false
    this._requested = ''
  }

  willUpdate(changed) {
    if (
      changed.has('citationHandles') ||
      changed.has('context') ||
      changed.has('appState')
    ) {
      const key = `${this.context}|${(this.citationHandles || []).join(',')}`
      if (key !== this._requested && this.appState?.apiGet) {
        this._requested = key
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
    const handles = this.citationHandles || []
    if (!handles.length) {
      this._tiles = []
      this._announce()
      return
    }
    this._loading = true
    const citationsUnordered = await this._fetchAll(
      'citations',
      handles,
      'handle,gramps_id,page,source_handle,media_list'
    )
    const order = new Map(handles.map((h, i) => [h, i]))
    const citations = citationsUnordered.sort(
      (a, b) => order.get(a.handle) - order.get(b.handle)
    )
    const sourceHandles = [
      ...new Set(citations.map(c => c.source_handle).filter(Boolean)),
    ]
    const sources = await this._fetchAll(
      'sources',
      sourceHandles,
      'handle,gramps_id,media_list,tag_list'
    )
    const shown = filterByContext(
      citations,
      sources,
      await this._contextTag(),
      this.context
    )
    const media = await this._fetchAll(
      'media',
      mediaHandlesNeeded(shown, sources),
      'handle,gramps_id,mime,checksum,desc,private'
    )
    if (key !== this._requested) {
      return
    }
    this._tiles = collectSourceImages(
      shown,
      sources,
      new Map(media.map(m => [m.handle, m]))
    )
    this._loading = false
    this._announce()
  }

  _announce() {
    this.dispatchEvent(
      new CustomEvent('source-images-count', {
        detail: {context: this.context, count: this._tiles.length},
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
    if (this._loading && !this._tiles.length) {
      return html`<p class="empty">${this._('Loading items...')}</p>`
    }
    if (!this._tiles.length) {
      return html`<p class="empty">${this._('No items')}</p>`
    }
    return html`${groupByImage(this._tiles).map(group =>
      this._renderGroup(group)
    )}`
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
