/*
A short place label for a person's birth and death: the place with its
state if it is in the United States, otherwise with its country, such as
"Groton, Connecticut" or "Cheltenham, England". `full` is the place's full
title, most specific part first and comma separated; `name` is the place's
own name. A street address keeps its town: "48 Forest Street, Groton,
Connecticut".
*/

const US = /^(united states( of america)?|usa|u\.s\.a\.|us)$/i

export function placeWithRegion(full, name) {
  const parts = (full || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
  if (parts.length < 2) {
    return name || full || ''
  }
  const country = parts.at(-1)
  const region = US.test(country) ? parts.at(-2) : country
  const head =
    /^\d/.test(parts[0]) && parts.length > 2
      ? `${parts[0]}, ${parts[1]}`
      : parts[0]
  if (head === region || parts.slice(0, 2).includes(region)) {
    return parts.slice(0, parts.indexOf(region) + 1).join(', ')
  }
  return `${head}, ${region}`
}
