import {html} from 'lit'

import '../components/GrampsjsSysinfo.js'
import '../components/GrampsjsResearcher.js'
import '../components/GrampsjsDeprecations.js'
import {GrampsjsView} from './GrampsjsView.js'

// The source of this modified frontend, offered to users under the AGPL.
export const SOURCE_URL =
  'https://github.com/JoshPaterson/gramps-web/tree/bcserver'

export class GrampsjsViewSysinfo extends GrampsjsView {
  renderContent() {
    return html`
      <grampsjs-deprecations
        .appState="${this.appState}"
      ></grampsjs-deprecations>

      <h3>${this._('System Information')}</h3>

      <grampsjs-sysinfo .appState="${this.appState}"></grampsjs-sysinfo>
      <h3>${this._('Source code')}</h3>
      <p class="small">
        This site runs a modified Gramps Web frontend, licensed under the GNU
        AGPL. Source code:
        <a href="${SOURCE_URL}" target="_blank" rel="noopener noreferrer"
          >${SOURCE_URL}</a
        >
      </p>
      <h3>${this._('Tree Information')}</h3>
      <p class="small">
        ID: <span class="monospace">${this.appState.auth.claims.tree}</span>
      </p>
      ${this.appState.dbInfo?.database?.name
        ? html`<p class="small">
            ${this._('Family Tree name')}: ${this.appState.dbInfo.database.name}
          </p>`
        : ''}
      ${this.appState.dbInfo?.database?.type
        ? html`<p class="small">
            ${this._('Type')}:
            <span class="monospace">${this.appState.dbInfo.database.type}</span>
          </p>`
        : ''}
      ${this.appState.frontendConfig?.hideResearcherDetails
        ? ''
        : html`
            <h3>${this._('Researcher Information')}</h3>
            <grampsjs-researcher
              .appState="${this.appState}"
            ></grampsjs-researcher>
          `}
    `
  }
}

window.customElements.define('grampsjs-view-sysinfo', GrampsjsViewSysinfo)
