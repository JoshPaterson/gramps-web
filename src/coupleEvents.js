// The events of a person as part of a couple, such as a marriage or a divorce.
// Gramps stores them on the family; the person page lists them in date order
// with the person's own events.

import {personProfileName} from './personName.js'

// The handles of the events of the families the person is a partner in, without
// events that the person also refers to directly
export function coupleEventHandles(person) {
  const own = new Set((person?.event_ref_list ?? []).map(ref => ref.ref))
  const handles = (person?.extended?.families ?? [])
    .flatMap(family => family?.event_ref_list ?? [])
    .map(ref => ref.ref)
    .filter(handle => handle && !own.has(handle))
  return [...new Set(handles)]
}

// The name of the person's partner in the family with the event, or an empty
// string if there is none
export function partnerName(person, eventHandle) {
  const family = (person?.extended?.families ?? []).find(fam =>
    fam?.event_ref_list?.some(ref => ref.ref === eventHandle)
  )
  const profile = (person?.profile?.families ?? []).find(
    fam => family && fam?.handle === family.handle
  )
  const partner = [profile?.father, profile?.mother].find(
    parent => parent?.handle && parent.handle !== person.handle
  )
  return partner ? personProfileName(partner, {unnamed: ''}) : ''
}

// The handle of the event the person's ages are counted from: the birth, or
// the event the backend uses in its place, such as a baptism
export function birthEventHandle(person) {
  const events = person?.extended?.events ?? []
  const birthRef = person?.event_ref_list?.[person?.birth_ref_index]
  if (birthRef) {
    return birthRef.ref
  }
  const birth = person?.profile?.birth
  if (!birth?.type) {
    return ''
  }
  const index = (person.profile.events ?? []).findIndex(
    event => event?.type === birth.type && event?.date === birth.date
  )
  return events[index]?.handle ?? ''
}

// The couple events of the person, each with a profile that has the person's
// age and the partner's name. Empty if they fail to load.
export async function fetchCoupleEvents(appState, person) {
  const handles = coupleEventHandles(person)
  if (handles.length === 0) {
    return []
  }
  const lang = appState.i18n.lang || 'en'
  const birth = birthEventHandle(person)
  const [result, ...spans] = await Promise.all([
    appState.apiGet(
      `/api/events/?handles=${handles.join(',')}&profile=self&locale=${lang}`
    ),
    ...(birth
      ? handles.map(handle =>
          appState.apiGet(
            `/api/events/${birth}/span/${handle}?locale=${lang}&precision=1`
          )
        )
      : []),
  ])
  return (result.data ?? []).map(event => ({
    ...event,
    profile: {
      ...event.profile,
      age: spans[handles.indexOf(event.handle)]?.data?.span ?? '',
      context: partnerName(person, event.handle),
    },
  }))
}
