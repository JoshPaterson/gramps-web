/*
Helpers for the "Source images" section: the images behind an object's
citations. A citation's own media references (with their regions) are used
when it has any; otherwise the images of its source.
*/

// All citation handles reachable from an object as served with extend=all:
// its own citations and those on its names, attributes, addresses, event
// references, and, for people and families, their events and families.
export function citationHandlesOf(data) {
  if (!data) {
    return []
  }
  const handles = []
  const addFrom = obj => {
    handles.push(...(obj?.citation_list || []))
    for (const key of ['attribute_list', 'address_list']) {
      for (const item of obj?.[key] || []) {
        handles.push(...(item?.citation_list || []))
      }
    }
  }
  // a citation's own handle: its images are the ones to show
  if ('source_handle' in data) {
    return data.handle ? [data.handle] : []
  }
  addFrom(data)
  for (const name of [data.primary_name, ...(data.alternate_names || [])]) {
    handles.push(...(name?.citation_list || []))
  }
  for (const ref of data.event_ref_list || []) {
    handles.push(...(ref?.citation_list || []))
  }
  for (const event of data.extended?.events || []) {
    addFrom(event)
  }
  if ('primary_name' in data) {
    for (const family of data.extended?.families || []) {
      addFrom(family)
    }
  }
  return [...new Set(handles.filter(Boolean))]
}

/*
The citations whose source carries the tag `contextTag` (context=true) or
does not (context=false). Without a tag handle every citation is evidence.
*/
export function filterByContext(citations, sources, contextTag, context) {
  const sourceByHandle = new Map((sources || []).map(s => [s.handle, s]))
  return (citations || []).filter(citation => {
    const tags = sourceByHandle.get(citation.source_handle)?.tag_list || []
    return Boolean(contextTag && tags.includes(contextTag)) === context
  })
}

// Whether an event as served with extend=all is at a place that may have
// images: media of its own or citations
export function hasPlaceImages(data) {
  const place = data?.extended?.place
  return Boolean(place?.media_list?.length || place?.citation_list?.length)
}

// The types of places too large for their images to show where something
// happened. Buildings, streets, churches, cemeteries and custom types are
// not among them.
const BROAD_PLACE_TYPES = new Set([
  'Country',
  'State',
  'Province',
  'Region',
  'Department',
  'County',
  'District',
  'Municipality',
  'City',
  'Borough',
  'Parish',
  'Town',
  'Village',
  'Hamlet',
  'Locality',
  'Neighborhood',
])

export function isBroadPlace(place) {
  return BROAD_PLACE_TYPES.has(place?.place_type)
}

/*
The tiles of an event's place: its own media, then the images behind its
citations. Images in `shown`, the tiles of the event itself, are left out.
*/
export function collectPlaceImages(
  place,
  citations,
  sources,
  mediaByHandle,
  shown
) {
  const seen = new Set((shown || []).map(tile => tile.media.handle))
  const own = (place?.media_list || [])
    .filter(ref => mediaByHandle.has(ref.ref))
    .map(ref => ({media: mediaByHandle.get(ref.ref), mediaRef: ref}))
  return [
    ...own,
    ...collectSourceImages(citations, sources, mediaByHandle),
  ].filter(tile => !seen.has(tile.media.handle))
}

/*
The tiles to show, in citation order: each is {media, mediaRef, citation}.
`citations` and `sources` are API objects; `mediaByHandle` maps a media
handle to its API object. A media object shown with the same region for
several citations appears once.
*/
export function collectSourceImages(citations, sources, mediaByHandle) {
  const sourceByHandle = new Map((sources || []).map(s => [s.handle, s]))
  const tiles = []
  const seen = new Set()
  for (const citation of citations || []) {
    const refs = citation.media_list?.length
      ? citation.media_list
      : sourceByHandle.get(citation.source_handle)?.media_list || []
    for (const ref of refs) {
      const media = mediaByHandle.get(ref.ref)
      const key = `${ref.ref}|${(ref.rect || []).join(',')}`
      if (media && !seen.has(key)) {
        seen.add(key)
        tiles.push({media, mediaRef: ref, citation})
      }
    }
  }
  return tiles
}

// Media handles that collectSourceImages will need.
export function mediaHandlesNeeded(citations, sources) {
  const sourceByHandle = new Map((sources || []).map(s => [s.handle, s]))
  const handles = new Set()
  for (const citation of citations || []) {
    const refs = citation.media_list?.length
      ? citation.media_list
      : sourceByHandle.get(citation.source_handle)?.media_list || []
    refs.forEach(ref => handles.add(ref.ref))
  }
  return [...handles]
}

/*
Tiles grouped by image, in first-seen order: {media, rects, citations,
whole}. `rects` holds the distinct regions, `whole` is true when some
reference points at the whole image, and `citations` lists the distinct
citations, none for an object's own media.
*/
export function groupByImage(tiles) {
  const groups = new Map()
  for (const {media, mediaRef, citation} of tiles || []) {
    if (!groups.has(media.handle)) {
      groups.set(media.handle, {media, rects: [], citations: [], whole: false})
    }
    const group = groups.get(media.handle)
    if (mediaRef.rect?.length === 4) {
      if (!group.rects.some(r => r.join(',') === mediaRef.rect.join(','))) {
        group.rects.push(mediaRef.rect)
      }
    } else {
      group.whole = true
    }
    if (citation && !group.citations.some(c => c.handle === citation.handle)) {
      group.citations.push(citation)
    }
  }
  return [...groups.values()]
}
