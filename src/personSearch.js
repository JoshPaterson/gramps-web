/*
A looser search for people by name, run next to the normal search.

The search of the API needs every word of the query to be a complete word of
the object, except the last one, which can be the start of a word. For the
names of people, this module lets every word be

- the start of a name: "ed kaiser" and "richard e kaiser" find Richard Edward
  Kaiser,
- a nickname of a name: "bill smith" finds William Smith,
- a middle name recorded as an initial: "john henry smith" finds John H Smith.

The API searches all text of a person and does not know that "john j smith"
needs two names starting with J, so its results are checked against the names
here, and sorted with the closest matches first.
*/

import {prefixSearchQuery} from './util.js'

// The most people fetched for one query. The check and the sorting need all
// of them at once; larger searches keep to the normal results.
export const MAX_PEOPLE = 300

// Longer queries are not names
const MAX_WORDS = 6

// Nicknames that are not the start of the name they stand for; "ed", "fred"
// or "sam" need no entry, as they are found as the start of a name
const NICKNAMES = {
  abby: ['abigail'],
  addie: ['adelaide', 'adeline', 'ada'],
  aggie: ['agnes', 'agatha'],
  annie: ['ann', 'anna', 'anne'],
  becky: ['rebecca'],
  bella: ['isabella', 'arabella'],
  bernie: ['bernard'],
  bert: ['albert', 'herbert', 'robert', 'gilbert', 'hubert'],
  bertie: ['albert', 'herbert', 'bertha'],
  bess: ['elizabeth'],
  bessie: ['elizabeth'],
  beth: ['elizabeth'],
  betsey: ['elizabeth'],
  betsy: ['elizabeth'],
  betty: ['elizabeth'],
  biddy: ['bridget'],
  bill: ['william'],
  billy: ['william'],
  bob: ['robert'],
  bobby: ['robert'],
  carrie: ['caroline'],
  charley: ['charles'],
  charlie: ['charles'],
  chuck: ['charles'],
  cindy: ['cynthia', 'lucinda'],
  connie: ['constance'],
  debby: ['deborah', 'debra'],
  dick: ['richard'],
  dolly: ['dorothy', 'dorothea'],
  dora: ['theodora', 'dorothy'],
  dot: ['dorothy'],
  dottie: ['dorothy'],
  eddie: ['edward', 'edwin', 'edgar', 'edmund'],
  ella: ['eleanor'],
  ellie: ['eleanor', 'ellen', 'elizabeth'],
  fannie: ['frances'],
  fanny: ['frances'],
  frank: ['francis', 'franklin'],
  frankie: ['francis', 'franklin', 'frances'],
  freddie: ['frederick', 'alfred'],
  gene: ['eugene'],
  gertie: ['gertrude'],
  gus: ['augustus', 'august', 'gustav', 'gustave'],
  hal: ['henry', 'harold'],
  hank: ['henry'],
  hannah: ['johanna'],
  hans: ['johannes', 'johann'],
  harry: ['henry', 'harold', 'harrison'],
  hattie: ['harriet', 'henrietta'],
  hetty: ['henrietta', 'hester', 'mehitable'],
  jack: ['john'],
  jake: ['jacob'],
  jennie: ['jane', 'jennifer', 'virginia'],
  jenny: ['jane', 'jennifer', 'virginia'],
  jerry: ['gerald', 'jeremiah', 'jerome'],
  jim: ['james'],
  jimmy: ['james'],
  joe: ['joseph'],
  joey: ['joseph'],
  johnnie: ['john'],
  johnny: ['john'],
  josie: ['josephine'],
  kate: ['katherine', 'catherine', 'catharine', 'katharine', 'kathryn'],
  kathy: ['katherine', 'catherine', 'kathleen', 'katharine', 'kathryn'],
  katie: ['katherine', 'catherine', 'catharine', 'katharine', 'kathryn'],
  kit: ['christopher', 'katherine', 'catherine'],
  kitty: ['katherine', 'catherine', 'catharine', 'katharine'],
  larry: ['lawrence', 'laurence'],
  lena: ['helena', 'magdalena'],
  lettie: ['letitia', 'lettice'],
  libby: ['elizabeth'],
  liz: ['elizabeth'],
  liza: ['elizabeth', 'eliza'],
  lizzie: ['elizabeth'],
  lottie: ['charlotte'],
  lou: ['louis', 'louise', 'louisa', 'lucinda'],
  madge: ['margaret'],
  mae: ['mary', 'may'],
  maggie: ['margaret'],
  mamie: ['mary', 'margaret'],
  mandy: ['amanda'],
  maisie: ['margaret'],
  matt: ['matthew', 'matthias'],
  mattie: ['martha', 'matilda'],
  meg: ['margaret'],
  mick: ['michael'],
  mike: ['michael'],
  millie: ['mildred', 'amelia', 'millicent', 'emily'],
  minnie: ['wilhelmina', 'mary', 'minerva'],
  molly: ['mary'],
  nan: ['ann', 'anna', 'anne', 'nancy'],
  nancy: ['ann', 'anna', 'anne'],
  ned: ['edward', 'edmund', 'edwin'],
  nell: ['ellen', 'helen', 'eleanor'],
  nellie: ['ellen', 'helen', 'eleanor'],
  nettie: ['annette', 'antoinette', 'henrietta', 'jeanette'],
  nora: ['honora', 'eleanor', 'leonora'],
  patsy: ['martha', 'patricia', 'patrick'],
  patty: ['martha', 'patricia'],
  peg: ['margaret'],
  peggy: ['margaret'],
  polly: ['mary'],
  rick: ['richard', 'frederick'],
  rob: ['robert'],
  ron: ['ronald'],
  sadie: ['sarah'],
  sally: ['sarah'],
  sandy: ['alexander', 'sandra'],
  sukey: ['susan', 'susanna', 'susannah'],
  susie: ['susan', 'susanna', 'susannah'],
  ted: ['edward', 'theodore'],
  teddy: ['edward', 'theodore'],
  tess: ['theresa', 'teresa'],
  tilly: ['matilda'],
  tina: ['christina', 'christine'],
  tom: ['thomas'],
  tommy: ['thomas'],
  tony: ['anthony', 'antonio'],
  trudy: ['gertrude'],
  winnie: ['winifred'],
}

// How well a word of the query matches a name, best first
const WHOLE_NAME = 0
const START_OF_NAME = 1
const NICKNAME = 2
const INITIAL_OF_WORD = 3
const NO_MATCH = 4

// Words in lower case and without accents. Initials written together, such as
// "J.H.", are separate words.
function nameWords(string) {
  return (
    String(string ?? '')
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .match(/[\p{L}\p{N}]+/gu) ?? []
  )
}

// The words of a query for a name, or an empty list if it is none: it has
// digits, search operators or too many words
export function personQueryWords(query) {
  if (/["*()\p{N}]/u.test(query)) {
    return []
  }
  const words = nameWords(query)
  return words.length > MAX_WORDS || words.some(w => w === 'or' || w === 'and')
    ? []
    : words
}

function nicknameOf(word) {
  return Object.hasOwn(NICKNAMES, word) ? NICKNAMES[word] : []
}

// Only a middle name can be recorded as its initial: "john smith" should not
// find every J Smith
function canBeInitial(words, i) {
  return i > 0 && i < words.length - 1 && words[i].length > 1
}

// The query for the API that finds all people the words can match
export function loosePersonQuery(words) {
  return words
    .map((word, i) =>
      [
        `${word}*`,
        ...nicknameOf(word),
        ...(canBeInitial(words, i) ? [word[0]] : []),
      ].join(' OR ')
    )
    .join(' ')
}

function matchWord(words, i, name) {
  const word = words[i]
  if (name === word) return WHOLE_NAME
  if (name.startsWith(word)) return START_OF_NAME
  if (nicknameOf(word).includes(name)) return NICKNAME
  if (canBeInitial(words, i) && name === word[0]) return INITIAL_OF_WORD
  return NO_MATCH
}

// The matches of all words, each with a name of its own, that have the
// lowest sum; null if a word is left without a name
function matchWords(words, names, i = 0) {
  if (i === words.length) {
    return []
  }
  let best = null
  let bestSum = Infinity
  names.forEach((name, j) => {
    const match = matchWord(words, i, name)
    if (match === NO_MATCH) return
    const rest = matchWords(words, names.toSpliced(j, 1), i + 1)
    if (!rest) return
    const matches = [match, ...rest]
    const sum = matches.reduce((a, b) => a + b, 0)
    if (sum < bestSum) {
      best = matches
      bestSum = sum
    }
  })
  return best
}

// All names of a person, from the birth name and all others together: a
// query can combine a given name with a married name
function namesOf(person) {
  const names = [person?.primary_name, ...(person?.alternate_names ?? [])]
    .filter(Boolean)
    .flatMap(name => [
      name.first_name,
      name.call,
      name.nick,
      name.title,
      name.suffix,
      name.famnick,
      ...(name.surname_list ?? []).flatMap(s => [
        s.prefix,
        s.surname,
        s.connector,
      ]),
    ])
  return [...new Set(names.flatMap(nameWords))]
}

// The people whose name matches all words, closest first. Each has `loose`:
// whether the normal search misses them.
export function rankPeople(words, results) {
  return results
    .map(result => ({
      result,
      matches: matchWords(words, namesOf(result.object)),
    }))
    .filter(({matches}) => matches)
    .map(({result, matches}) => ({
      result: {
        ...result,
        loose: matches.some(
          (match, i) =>
            match > (i === words.length - 1 ? START_OF_NAME : WHOLE_NAME)
        ),
      },
      // the worst match counts first: one nickname is further off than two
      // starts of names
      worst: Math.max(...matches),
      sum: matches.reduce((a, b) => a + b, 0),
    }))
    .sort((a, b) => a.worst - b.worst || a.sum - b.sum)
    .map(({result}) => result)
}

// Searches people by name. Returns null if the query is not a name, matches
// too many people, or fails; the normal results are enough then.
export async function searchPeople(appState, query) {
  const words = personQueryWords(query)
  if (!words.length) {
    return null
  }
  const params = new URLSearchParams({
    query: loosePersonQuery(words),
    locale: appState.i18n.lang || 'en',
    profile: 'self',
    page: 1,
    pagesize: MAX_PEOPLE,
    type: 'person',
  })
  const data = await appState.apiGet(`/api/search/?${params}`)
  if (!('data' in data) || parseInt(data.total_count, 10) > MAX_PEOPLE) {
    return null
  }
  return rankPeople(words, data.data)
}

// The normal results without the people listed above them
export function withoutPeople(results, people) {
  const handles = new Set(people.map(({handle}) => handle))
  return results.filter(
    ({object_type: type, handle}) => type !== 'person' || !handles.has(handle)
  )
}

// Searches only people: all matches by name, then the people the normal
// search finds by other text, such as an address. Returns null if there are
// too many for one list.
export async function searchOnlyPeople(appState, query) {
  const params = new URLSearchParams({
    query: prefixSearchQuery(query),
    locale: appState.i18n.lang || 'en',
    profile: 'self',
    page: 1,
    pagesize: MAX_PEOPLE,
    type: 'person',
  })
  const [people, data] = await Promise.all([
    searchPeople(appState, query),
    appState.apiGet(`/api/search/?${params}`),
  ])
  if (
    !people ||
    !('data' in data) ||
    parseInt(data.total_count, 10) > MAX_PEOPLE
  ) {
    return null
  }
  return [...people, ...withoutPeople(data.data, people)]
}
