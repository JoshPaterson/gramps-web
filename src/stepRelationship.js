/*
Step-parents on a chain of family links. The server links a stepchild to a
step-parent directly, like a birth parent, and names the relationship by the
generations alone, so an ancestor of a step-parent is a "tenth great
stepgrandfather". Here the chain goes through the birth parent and their
marriage to the step-parent, and the relationship is described from the
step-parent: "sixth great grandfather of third great stepgrandfather".
*/

import {
  LINKS,
  childrenOnRoutes,
  linkKey,
  nonBirthLinks,
} from './relationshipDiagram.js'

const isStep = label => /step/.test(label || '')

// The birth parent through whom each step-parent in the families is one, by
// linkKey(step-parent, child)
export function marriedParents(families) {
  const steps = nonBirthLinks(families, ['Stepchild'])
  const others = nonBirthLinks(families)
  const found = new Map()
  for (const family of families || []) {
    const {father_handle: father, mother_handle: mother} = family
    for (const {ref} of family.child_ref_list || []) {
      for (const [parent, partner] of [
        [father, mother],
        [mother, father],
      ]) {
        if (
          parent &&
          partner &&
          steps.has(linkKey(parent, ref)) &&
          !others.has(linkKey(partner, ref))
        ) {
          found.set(linkKey(parent, ref), partner)
        }
      }
    }
  }
  return found
}

/*
The chains with each link between a stepchild and a step-parent replaced by
two: one to the birth parent and one for the marriage. A link stays as it is
if the birth parent is not recorded with the step-parent, or is on the chain
already. `fetchObjects(endpoint, handles, keys)` returns the API objects with
the given handles.
*/
export async function throughMarriage(chains, fetchObjects) {
  const children = childrenOnRoutes(chains)
  if (!children.length) {
    return chains
  }
  const people = await fetchObjects(
    'people',
    children,
    'handle,parent_family_list'
  )
  const handles = [...new Set(people.flatMap(p => p.parent_family_list ?? []))]
  if (!handles.length) {
    return chains
  }
  const partners = marriedParents(
    await fetchObjects(
      'families',
      handles,
      'handle,father_handle,mother_handle,child_ref_list'
    )
  )
  if (!partners.size) {
    return chains
  }
  return chains.map(steps => {
    const onChain = new Set(steps.map(s => s.handle))
    return steps.flatMap((step, i) => {
      const {link, handle} = step
      const before = steps[i - 1]?.handle
      const up = link === LINKS.parent
      if (i === 0 || !(up || link === LINKS.child)) {
        return [step]
      }
      const partner = partners.get(
        up ? linkKey(handle, before) : linkKey(before, handle)
      )
      if (!partner || onChain.has(partner)) {
        return [step]
      }
      return [
        {
          handle: partner,
          link: up ? LINKS.parent : LINKS.spouse,
          relationship_string: '',
          // a parent whose relationship is still to be filled in
          unnamed: up,
        },
        {...step, link: up ? LINKS.spouse : LINKS.child},
      ]
    })
  })
}

// The names that already say enough: a step-parent's parent or child and a
// stepchild's child
const SHORT = [
  'parent,spouse,parent',
  'parent,spouse,child',
  'spouse,child,child',
]

// The index of the step relative a chain goes through: the step-parent, when
// it goes up to a parent and across to the parent's partner, or the
// stepchild, when it goes across to a partner and down to the partner's
// child. 0 if there is none.
function stepRelative(steps) {
  for (let i = 1; i < steps.length; i += 1) {
    if (steps[i].link === LINKS.spouse) {
      if (steps[i - 1].link === LINKS.parent) {
        return i
      }
      if (steps[i + 1]?.link === LINKS.child) {
        return i + 1
      }
    }
  }
  return 0
}

/*
The relationship of the last person on a chain, as {label, steps}. A step
relationship past a step-parent or stepchild is described from them, using
the chain `fetchSteps(fromHandle, toHandle)` returns from there. The names by
generation are dropped from the steps past them, as they are not used in the
description.
*/
export async function describeStep(steps, fetchSteps) {
  const last = steps.length - 1
  const label = steps[last].relationship_string
  const via = isStep(label) ? stepRelative(steps) : 0
  const links = steps.slice(1).map(s => s.link)
  if (
    via === 0 ||
    via === last ||
    SHORT.includes(links.join()) ||
    !isStep(steps[via].relationship_string)
  ) {
    return {label, steps}
  }
  const rest = await fetchSteps(steps[via].handle, steps[last].handle)
  if (!rest?.at(-1)?.relationship_string) {
    return {label, steps}
  }
  const {label: restLabel} = await describeStep(rest, fetchSteps)
  const whole = `${restLabel} of ${steps[via].relationship_string}`
  return {
    label: whole,
    steps: steps.map((step, i) => {
      if (i === last) {
        return {...step, relationship_string: whole}
      }
      return i > via && isStep(step.relationship_string)
        ? {...step, relationship_string: ''}
        : step
    }),
  }
}
