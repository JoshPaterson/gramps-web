/*
Says "half" in the relationships along a chain of family links, such as
half-aunt or half first cousin. The server says it for siblings only. A
relationship is half when the chain turns from going up to going down
between two people who share exactly one birth parent. An unknown parent is
no proof of that, so nothing is added then. English labels only.
*/

const BIRTH = 'Birth'

// "aunt" becomes "half-aunt" and "first cousin" "half first cousin".
// Step relationships and labels that say half already stay as they are.
export function halfLabel(label) {
  if (!label || /\b(half|step|distant)/.test(label)) {
    return label
  }
  return label.includes(' ') ? `half ${label}` : `half-${label}`
}

// The first two siblings on a chain, as [index, handle1, handle2], index
// being the position of the second one, or null. A chain goes across to a
// sibling directly or, between children of different families, up to their
// shared parent and down again.
export function siblingTurn(steps) {
  for (let i = 1; i < (steps?.length ?? 0); i += 1) {
    if (steps[i].link === 'sibling') {
      return [i, steps[i - 1].handle, steps[i].handle]
    }
    if (i > 1 && steps[i].link === 'child' && steps[i - 1].link === 'parent') {
      return [i, steps[i - 2].handle, steps[i].handle]
    }
  }
  return null
}

// The parents of a person in the given families, as {father, mother,
// others}: the birth parents, or '' if unknown, and all other parents
function parentsOf(handle, families) {
  const parents = {father: '', mother: '', others: []}
  for (const family of families) {
    const ref = family.child_ref_list?.find(r => r.ref === handle)
    if (ref) {
      for (const [role, relation] of [
        ['father', ref.frel],
        ['mother', ref.mrel],
      ]) {
        const parent = family[`${role}_handle`]
        if (parent && (relation || BIRTH) !== BIRTH) {
          parents.others.push(parent)
        } else if (parent && !parents[role]) {
          parents[role] = parent
        }
      }
    }
  }
  return parents
}

// Whether two people share one birth parent and are known not to share the
// other: both are known and differ, or the birth parent of one is an
// adoptive or step parent of the other
export function areHalfSiblings(handle1, handle2, families) {
  const a = parentsOf(handle1, families)
  const b = parentsOf(handle2, families)
  const same = role => Boolean(a[role]) && a[role] === b[role]
  const differ = role =>
    (a[role] && b[role] && a[role] !== b[role]) ||
    (!b[role] && b.others.includes(a[role])) ||
    (!a[role] && a.others.includes(b[role]))
  return Boolean(
    (same('father') && differ('mother')) || (same('mother') && differ('father'))
  )
}

/*
The chains with "half" added to the relationships past a pair of half
siblings. `fetchObjects(endpoint, handles, keys)` returns the API objects
with the given handles.
*/
export async function markHalf(chains, fetchObjects) {
  const turns = chains.map(siblingTurn)
  const handles = [
    ...new Set(turns.flatMap(turn => (turn ? turn.slice(1) : []))),
  ]
  if (!handles.length) {
    return chains
  }
  const people = await fetchObjects(
    'people',
    handles,
    'handle,parent_family_list'
  )
  const familyHandles = [
    ...new Set(people.flatMap(p => p.parent_family_list ?? [])),
  ]
  const families = familyHandles.length
    ? await fetchObjects(
        'families',
        familyHandles,
        'handle,father_handle,mother_handle,child_ref_list'
      )
    : []
  return chains.map((steps, n) => {
    const turn = turns[n]
    if (!turn || !areHalfSiblings(turn[1], turn[2], families)) {
      return steps
    }
    return steps.map((step, i) =>
      i < turn[0]
        ? step
        : {...step, relationship_string: halfLabel(step.relationship_string)}
    )
  })
}
