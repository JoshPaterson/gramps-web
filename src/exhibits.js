/*
Exhibits: self-contained HTML pages kept in the tree as notes of type
"Exhibit" (tagged "exhibit"), as the Exhibits plugin and gr_exhibits.py
store them. A blog post shows the exhibits among its notes in a sandboxed
frame. Adapted from the Exhibits plugin.
*/

export const EXHIBIT_NOTE_TYPE = 'Exhibit'

// Whether a note holds an exhibit page
export function isExhibitNote(note) {
  const type = typeof note?.type === 'string' ? note.type : note?.type?.string
  return type === EXHIBIT_NOTE_TYPE
}

const meta = (doc, name) =>
  doc.querySelector(`meta[name="${name}"]`)?.getAttribute('content') ?? ''

// An exhibit page as {name, title, description, draft, html}, from a
// note's text
export function parseExhibit(text) {
  const doc = new DOMParser().parseFromString(text || '', 'text/html')
  const name = meta(doc, 'exhibit-name')
  return {
    name,
    title: doc.title || name,
    description: meta(doc, 'exhibit-description'),
    draft: meta(doc, 'exhibit-status') === 'draft',
    html: text || '',
  }
}

// Paths the frame may read: GET requests under /api/, except those about
// accounts and the server, such as users' email addresses
const DENIED = /^\/api\/(users|user|token|oidc|trees|config|chat)(\/|\?|$)/

export function exhibitMayRead(path) {
  return (
    typeof path === 'string' &&
    path.startsWith('/api/') &&
    !path.includes('..') &&
    !DENIED.test(path)
  )
}

// Paths of app pages an exhibit may open, such as person/I0005
export const EXHIBIT_NAV_PATH = /^[a-z][a-z-]*(\/[A-Za-z0-9_-]+){0,2}$/

// A media thumbnail, the only path read as image data
export const EXHIBIT_THUMBNAIL_PATH =
  /^\/api\/media\/[A-Za-z0-9]+\/thumbnail\/\d{2,4}(\?.*)?$/
