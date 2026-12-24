/*
Step-parents on a chain of family links. The server links a stepchild to a
step-parent directly, like a birth parent, and names the relationship by the
generations alone, such as "third great stepgrandfather". Here the chain
goes through the birth parent and their marriage to the step-parent, and the
relationship is described from the stepchild: "stepfather of second great
grandfather".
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

// The index of the person on a chain whose step relative the rest of the
// chain leads to: the stepchild, when it goes up to a parent and across to
// the parent's partner, or the step-parent, when it goes across to a partner
// and down to the partner's child. 0 if there is none.
function stepFrom(steps) {
  for (let i = 1; i < steps.length; i += 1) {
    if (steps[i].link === LINKS.spouse) {
      if (steps[i - 1].link === LINKS.parent) {
        return i - 2
      }
      if (steps[i + 1]?.link === LINKS.child) {
        return i - 1
      }
    }
  }
  return 0
}

/*
The relationship of the last person on a chain, as {label, steps}. A step
relationship is described from the person it starts at, using the chain
`fetchSteps(fromHandle, toHandle)` returns from there. A stepgrandparent or
stepgrandchild keeps that name. The names by generation are dropped from the
steps past that person, as they are not used in the description.
*/
export async function describeStep(steps, fetchSteps) {
  const label = steps.at(-1).relationship_string
  const from = isStep(label) ? stepFrom(steps) : 0
  const links = steps
    .slice(1)
    .map(s => s.link)
    .join()
  if (
    from === 0 ||
    links === 'parent,parent,spouse' ||
    links === 'child,spouse,child' ||
    !steps[from].relationship_string
  ) {
    return {label, steps}
  }
  const rest = await fetchSteps(steps[from].handle, steps.at(-1).handle)
  const restLabel = rest?.at(-1)?.relationship_string
  if (!isStep(restLabel)) {
    return {label, steps}
  }
  const whole = `${restLabel} of ${steps[from].relationship_string}`
  return {
    label: whole,
    steps: steps.map((step, i) => {
      if (i === steps.length - 1) {
        return {...step, relationship_string: whole}
      }
      return i > from && isStep(step.relationship_string)
        ? {...step, relationship_string: ''}
        : step
    }),
  }
}
