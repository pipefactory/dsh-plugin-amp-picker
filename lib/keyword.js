/**
 * Literal keyword matching shared by Host ranking and evidence rendering.
 *
 * Folding is deliberately locale-independent so the same name produces the
 * same match in Node and in the browser. matchRanges keeps a boundary map so
 * case expansions do not shift the highlighted span away from the source text.
 */

export function foldKeyword(value) {
  if (typeof value !== 'string') return ''
  let folded = ''
  for (const character of value) folded += character.toLowerCase()
  return folded
}

export function matchRanges(name, query) {
  if (typeof name !== 'string' || typeof query !== 'string' || query === '') return []
  const needle = foldKeyword(query)
  if (needle === '') return []

  const boundaries = []
  let folded = ''
  let offset = 0
  for (const character of name) {
    const lower = character.toLowerCase()
    for (let index = 0; index < lower.length; index += 1) {
      boundaries.push({ start: offset, end: offset + character.length })
    }
    folded += lower
    offset += character.length
  }

  const ranges = []
  let cursor = 0
  while (cursor + needle.length <= folded.length) {
    const found = folded.indexOf(needle, cursor)
    if (found === -1) break
    const start = boundaries[found].start
    const end = boundaries[found + needle.length - 1].end
    const previous = ranges[ranges.length - 1]
    if (previous !== undefined && start <= previous.end) previous.end = Math.max(previous.end, end)
    else ranges.push({ start, end })
    cursor = found + needle.length
  }
  return ranges
}
