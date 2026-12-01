export type PracticeRating = 'known' | 'unknown'
export interface PracticeState {
  ids: string[]
  position: number
  seen: string[]
  ratings: Record<string, PracticeRating>
}

export function createPractice(ids: Iterable<string>): PracticeState {
  const order = [...new Set(ids)]
  return { ids: order, position: 0, seen: order.length ? [order[0]] : [], ratings: {} }
}

export function practicePosition(state: PracticeState, position: number): PracticeState {
  const next = Math.max(0, Math.min(state.ids.length, position))
  const id = state.ids[next]
  return { ...state, position: next, seen: id && !state.seen.includes(id) ? [...state.seen, id] : state.seen }
}

export function ratePractice(state: PracticeState, rating: PracticeRating): PracticeState {
  const id = state.ids[state.position]
  if (!id) return state
  return practicePosition({ ...state, ratings: { ...state.ratings, [id]: rating } }, state.position + 1)
}

export function repeatUnknown(state: PracticeState, allowed?: ReadonlySet<string>) {
  return createPractice(state.ids.filter(id => state.ratings[id] === 'unknown' && (allowed?.has(id) ?? true)))
}

export function practiceResult(state: PracticeState) {
  const values = Object.values(state.ratings)
  return {
    total: state.ids.length,
    seen: state.seen.length,
    known: values.filter(value => value === 'known').length,
    unknown: values.filter(value => value === 'unknown').length,
    unrated: state.seen.filter(id => !Object.hasOwn(state.ratings, id)).length,
  }
}

export function shufflePractice(state: PracticeState, random = Math.random) {
  const ids = [...state.ids]
  for (let index = ids.length - 1; index > state.position; index--) {
    const other = state.position + Math.floor(random() * (index - state.position + 1))
    ;[ids[index], ids[other]] = [ids[other], ids[index]]
  }
  return practicePosition({ ...state, ids }, state.position)
}

export function restorePractice(value: unknown, allowed: ReadonlySet<string>): PracticeState | null {
  const saved = value as Partial<PracticeState> | null
  if (!saved || !Array.isArray(saved.ids) || !Array.isArray(saved.seen)
    || !Number.isInteger(saved.position) || saved.position! < 0 || saved.position! > saved.ids.length
    || !saved.ratings || typeof saved.ratings !== 'object') return null
  const ids = [...new Set(saved.ids.filter(id => allowed.has(id)))]
  const valid = new Set(ids)
  const current = saved.ids.slice(saved.position).find(id => valid.has(id))
  const restored: PracticeState = {
    ids,
    position: current ? ids.indexOf(current) : ids.length,
    seen: [...new Set(saved.seen.filter(id => valid.has(id)))],
    ratings: Object.fromEntries(Object.entries(saved.ratings)
      .filter(([id, rating]) => valid.has(id) && (rating === 'known' || rating === 'unknown'))),
  }
  return practicePosition(restored, restored.position)
}
