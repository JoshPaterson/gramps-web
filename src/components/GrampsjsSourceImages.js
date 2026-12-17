import {LitElement, html, css} from 'lit'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {collectSourceImages, mediaHandlesNeeded} from '../sourceImages.js'
import './GrampsjsImg.js'

// handles per request, to keep URLs short
const CHUNK = 40

/*
The images behind a list of citations, as a gallery. Each citation shows its
own media references (cropped to their regions) or, if it has none, the
images of its source.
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
      _tiles: {type: Array, state: true},
      _loading: {type: Boolean, state: true},
    }
  }

  constructor() {
    super()
    this.citationHandles = []
    this._tiles = []
    this._loading = false
    this._requested = ''
  }

  willUpdate(changed) {
    if (changed.has('citationHandles') || changed.has('appState')) {
      const key = (this.citationHandles || []).join(',')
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
      ...new Set(
        citations
          .filter(c => !c.media_list?.length)
          .map(c => c.source_handle)
          .filter(Boolean)
      ),
    ]
    const sources = await this._fetchAll(
      'sources',
      sourceHandles,
      'handle,gramps_id,media_list'
    )
    const media = await this._fetchAll(
      'media',
      mediaHandlesNeeded(citations, sources),
      'handle,gramps_id,mime,checksum,desc,private'
    )
    if (key !== this._requested) {
      return
    }
    this._tiles = collectSourceImages(
      citations,
      sources,
      new Map(media.map(m => [m.handle, m]))
    )
    this._loading = false
  }

  render() {
    if (this._loading && !this._tiles.length) {
      return html`<p class="empty">${this._('Loading items...')}</p>`
    }
    if (!this._tiles.length) {
      return html`<p class="empty">${this._('No items')}</p>`
    }
    return html`${this._tiles.map(tile => this._renderTile(tile))}`
  }

  // A region is shown as a wide crop; the image links to the full media page.
  _renderTile({media, mediaRef, citation}) {
    const hasRect = mediaRef.rect?.length === 4
    return html`
      <div class="tile">
        <a class="image" href="/media/${media.gramps_id}">
          <grampsjs-img
            handle="${media.handle}"
            size="${hasRect ? 800 : 400}"
            .rect="${hasRect ? mediaRef.rect : []}"
            mime="${media.mime}"
            checksum="${media.checksum}"
            border
            radius="4"
          ></grampsjs-img>
        </a>
        <div class="caption">
          <a href="/citation/${citation.gramps_id}">${citation.gramps_id}</a>
          ${citation.page ? html` &middot; ${citation.page}` : ''}
          ${hasRect ? '' : html` &middot; ${this._('whole image')}`}
        </div>
      </div>
    `
  }
}

window.customElements.define('grampsjs-source-images', GrampsjsSourceImages)
