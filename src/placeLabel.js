/*
A short place label for a person's birth and death: the place with its
state if it is in the United States, its island if it is on a Caribbean
island belonging to a European country, otherwise with its country, such as
"Groton, Connecticut" or "Cheltenham, England". `full` is the place's full
title, most specific part first and comma separated; `name` is the place's
own name. A street address keeps its town: "48 Forest Street, Groton,
Connecticut".
*/

const US = /^(united states( of america)?|usa|u\.s\.a\.|us)$/i

// Caribbean islands that belong to a European country: a place on one is
// labelled with the island, such as "Grand-Case, Saint-Martin", rather than
// with the country
const ISLANDS = new RegExp(
  '^(saint-martin|saint martin|st\\.? martin|sint maarten|' +
    'saint-barth[e\u00e9]lemy|saint barth[e\u00e9]lemy|st\\.? barth[e\u00e9]lemy|' +
    'guadeloupe|martinique|cura[c\u00e7]ao|bonaire|aruba|saba|' +
    'sint eustatius|montserrat|anguilla|british virgin islands|' +
    'cayman islands|turks and caicos islands|bermuda)$',
  'i'
)

export function placeWithRegion(full, name) {
  const parts = (full || '')
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
  if (parts.length < 2) {
    return name || full || ''
  }
  const country = parts.at(-1)
  const island = parts
    .slice(1, -1)
    .reverse()
    .find(part => ISLANDS.test(part))
  let region = country
  if (island) {
    region = island
  } else if (US.test(country)) {
    region = parts.at(-2)
  }
  const head =
    /^\d/.test(parts[0]) && parts.length > 2
      ? `${parts[0]}, ${parts[1]}`
      : parts[0]
  if (head === region || parts.slice(0, 2).includes(region)) {
    return parts.slice(0, parts.indexOf(region) + 1).join(', ')
  }
  return `${head}, ${region}`
}
