/*
An exhibit page in a sandboxed frame, as tall as the page. Adapted from the
Exhibits plugin.

The frame runs the page's scripts with `sandbox="allow-scripts"` only: no
access to the app's page, login or storage. The page learns the theme and
the base map style from `window.EXHIBIT` ({theme, baseStyle, lang}) and may
ask for tree data with
  window.parent.postMessage({type: 'api', id: 1, path: '/api/places/'}, '*')
and gets {type: 'api-result', id: 1, data} or {..., error} back. With
blob: true it reads a media thumbnail and gets a data URL. Only GET requests
are answered, with the signed-in user's permissions, and none about
accounts (see exhibitMayRead). window.EXHIBIT.open('person/I0005'), or a
link to app:person/I0005, opens that page of the app outside the frame.
*/

import {html, css, LitElement} from 'lit'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fireEvent} from '../util.js'
import {getThumbnailUrl} from '../api.js'
import {
  EXHIBIT_NAV_PATH,
  EXHIBIT_THUMBNAIL_PATH,
  exhibitMayRead,
} from '../exhibits.js'

const DEFAULT_STYLE = {
  light: 'https://tiles.openfreemap.org/styles/liberty',
  dark: 'https://tiles.openfreemap.org/styles/dark',
}

const MIN_HEIGHT = 200
const MAX_HEIGHT = 20000

// The app's fonts, as data URLs: a sandboxed frame cannot load them from
// the server (no CORS headers)
let fontCssPromise = null
function loadFontCss() {
  if (!fontCssPromise) {
    const face = async (family, file, extra = '') => {
      const res = await fetch(new URL(`/fonts/${file}`, window.location.origin))
      if (!res.ok) throw new Error(file)
      const woff2 = file.includes('.woff2')
      // Safari wants the right media type and a format hint
      const blob = new Blob([await res.arrayBuffer()], {
        type: woff2 ? 'font/woff2' : 'font/woff',
      })
      const url = await new Promise((resolve, reject) => {
        const r = new FileReader()
        r.onload = () => resolve(r.result)
        r.onerror = reject
        r.readAsDataURL(blob)
      })
      return `@font-face{font-family:'${family}';${extra}src:url("${url}") format('${
        woff2 ? 'woff2' : 'woff'
      }')}`
    }
    fontCssPromise = Promise.all([
      face('Inter var', 'Inter-roman.var.woff2?v=4.1', 'font-weight:100 900;'),
      face('EB Garamond x', 'EBGaramond12-Regular.woff'),
    ])
      .then(faces => faces.join(''))
      .catch(() => '')
  }
  return fontCssPromise
}

const APP_VARS = [
  'note-color',
  'body-font-family',
  'heading-font-family',
  'font-weight-heading',
  'font-weight-medium',
  'divider-color',
  'text-secondary-color',
]
const COLOR_VARS = [
  'primary',
  'on-primary',
  'primary-container',
  'on-primary-container',
  'secondary',
  'tertiary',
  'error',
  'background',
  'on-background',
  'surface',
  'on-surface',
  'surface-variant',
  'on-surface-variant',
  'surface-container',
  'surface-container-high',
  'outline',
  'outline-variant',
]

// Runs inside the frame: window.EXHIBIT.open, app: links, and the page's
// height for the frame to match
const PRELUDE = `
window.EXHIBIT.open=function(p){parent.postMessage({type:'nav',path:p},'*')};
document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');
if(a&&a.getAttribute('href').indexOf('app:')===0){e.preventDefault();window.EXHIBIT.open(a.getAttribute('href').slice(4))}});
(function(){var last=0;function send(){var h=Math.ceil(document.documentElement.scrollHeight);
if(h!==last){last=h;parent.postMessage({type:'height',height:h},'*')}}
window.addEventListener('load',send);document.addEventListener('DOMContentLoaded',function(){
send();if(window.ResizeObserver){var ro=new ResizeObserver(send);ro.observe(document.documentElement);ro.observe(document.body)}})})();`

export class GrampsjsExhibitFrame extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return css`
      :host {
        display: block;
      }
      iframe {
        display: block;
        width: 100%;
        border: 0;
        background: transparent;
      }
    `
  }

  static get properties() {
    return {
      exhibit: {type: Object},
      _fontCss: {state: true},
      _height: {state: true},
    }
  }

  constructor() {
    super()
    this.exhibit = null
    this._fontCss = null
    this._height = 480
    this._onMessage = event => this._handleMessage(event)
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('message', this._onMessage)
    loadFontCss().then(fontCss => {
      this._fontCss = fontCss
    })
  }

  disconnectedCallback() {
    window.removeEventListener('message', this._onMessage)
    super.disconnectedCallback()
  }

  render() {
    // wait for the fonts, so the page is loaded once
    if (!this.exhibit || this._fontCss === null) {
      return html``
    }
    const theme = this._theme()
    return html`
      <iframe
        sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox"
        title="${this.exhibit.title}"
        style="color-scheme: ${theme === 'dark'
          ? 'dark'
          : 'light'}; height: ${this._height}px"
        .srcdoc="${this._srcdoc(this.exhibit)}"
      ></iframe>
    `
  }

  _theme() {
    return typeof this.appState?.getCurrentTheme === 'function'
      ? this.appState.getCurrentTheme()
      : 'light'
  }

  // The page with the settings it can read prepended to its head
  _srcdoc(exhibit) {
    const cfg = window.grampsjsConfig ?? {}
    const theme = this._theme()
    const settings = {
      theme,
      lang: this.appState?.i18n?.lang ?? 'en',
      baseStyle:
        theme === 'dark'
          ? cfg.mapBaseStyleDark ?? DEFAULT_STYLE.dark
          : cfg.mapBaseStyleLight ?? DEFAULT_STYLE.light,
    }
    const cs = window.getComputedStyle(this)
    const vars = COLOR_VARS.map(n => [
      n,
      cs.getPropertyValue(`--md-sys-color-${n}`).trim(),
    ])
      .filter(([, v]) => v && !/[<>{}]/.test(v))
      .map(([n, v]) => `--md-sys-color-${n}:${v}`)
      .join(';')
    const font = cs.fontFamily.replace(/[<>{}]/g, '')
    const appVars = APP_VARS.map(n => [
      n,
      cs.getPropertyValue(`--grampsjs-${n}`).trim(),
    ])
      .filter(([, v]) => v && !/[<>{}]/.test(v))
      .map(([n, v]) => `--grampsjs-${n}:${v}`)
      .join(';')
    const style = `<style>${
      this._fontCss ?? ''
    }:root{${vars};${appVars};color-scheme:${
      theme === 'dark' ? 'dark' : 'light'
    }}html,body{background:transparent;color:var(--md-sys-color-on-background,inherit);font-family:${font}}</style>`
    const script = `${style}<script>window.EXHIBIT=${JSON.stringify(
      settings
    ).replace(/</g, '\\u003c')};${PRELUDE}</script>`
    return /<head[^>]*>/i.test(exhibit.html)
      ? exhibit.html.replace(/<head[^>]*>/i, m => `${m}${script}`)
      : `${script}${exhibit.html}`
  }

  async _handleMessage(event) {
    const frame = this.renderRoot?.querySelector('iframe')
    if (!frame || event.source !== frame.contentWindow) return
    const msg = event.data
    if (msg?.type === 'height') {
      const height = Number(msg.height)
      if (Number.isFinite(height)) {
        this._height = Math.min(MAX_HEIGHT, Math.max(MIN_HEIGHT, height))
      }
      return
    }
    if (msg?.type === 'nav') {
      if (typeof msg.path === 'string' && EXHIBIT_NAV_PATH.test(msg.path)) {
        fireEvent(this, 'nav', {path: msg.path})
      }
      return
    }
    if (msg?.type !== 'api') return
    const reply = body =>
      frame.contentWindow?.postMessage(
        {type: 'api-result', id: msg.id, ...body},
        '*'
      )
    if (!exhibitMayRead(msg.path)) {
      reply({error: 'This path cannot be read'})
      return
    }
    if (msg.blob) {
      if (!EXHIBIT_THUMBNAIL_PATH.test(msg.path)) {
        reply({error: 'Only media thumbnails can be read as images'})
        return
      }
      try {
        const [, handle, size] = msg.path.match(
          /^\/api\/media\/([A-Za-z0-9]+)\/thumbnail\/(\d+)/
        )
        const square = /[?&]square=true/.test(msg.path)
        const res = await fetch(getThumbnailUrl(handle, Number(size), square))
        const blob = res.ok ? await res.blob() : null
        if (!blob) {
          reply({error: 'No image data'})
          return
        }
        const url = await new Promise((resolve, reject) => {
          const r = new FileReader()
          r.onload = () => resolve(r.result)
          r.onerror = reject
          r.readAsDataURL(blob)
        })
        reply({data: url})
      } catch (e) {
        reply({error: `${e}`})
      }
      return
    }
    const result = await this.appState.apiGet(msg.path)
    reply(result.error ? {error: `${result.error}`} : {data: result.data})
  }
}

window.customElements.define('grampsjs-exhibit-frame', GrampsjsExhibitFrame)
