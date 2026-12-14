import { approximateReading, type FutureAspect, type FutureForm, type VerbEntry } from '../data/verbs.ts'
import { normalizeSearchText } from './searchNormalization.ts'

const presentVariants: Readonly<Record<string, readonly string[]>> = {
  πηγαίνω: ['πάω', 'πας', 'πάει', 'πάμε', 'πάτε', 'πάνε', 'παν'],
  λέω: ['λεν'],
  τρώω: ['τρων'],
  ακούω: ['ακούν'],
  φταίω: ['φταιν'],
  κλαίω: ['κλαιν'],
}

export function indexVerbs(verbs: readonly VerbEntry[]) {
  return verbs.map(verb => {
    const reading = approximateReading(verb.lemma)
    return {
      verb,
      reading,
      lemma: normalizeSearchText(verb.lemma),
      readingQuery: normalizeSearchText(reading),
      meaning: normalizeSearchText(verb.meaning),
      forms: new Set([
        ...verb.forms.present,
        ...presentVariants[verb.lemma] ?? [],
        ...verb.forms.past,
        ...verb.future.flatMap(paradigm => paradigm.forms),
      ].map(normalizeSearchText)),
    }
  })
}

export function searchVerbs(index: ReturnType<typeof indexVerbs>, query: string): VerbEntry[] {
  const term = normalizeSearchText(query)
  if (!term) return index.map(item => item.verb)
  const ranks: VerbEntry[][] = [[], [], [], [], []]
  for (const { verb, lemma, readingQuery, meaning, forms } of index) {
    if (lemma === term) ranks[0].push(verb)
    else if (lemma.startsWith(term)) ranks[1].push(verb)
    else if (meaning.includes(term) || readingQuery.includes(term)) ranks[2].push(verb)
    else if (forms.has(term)) ranks[3].push(verb)
    else if (lemma.includes(term) || [...forms].some(form => form.includes(term))) ranks[4].push(verb)
  }
  return ranks.flat()
}

export function selectVerbFuture(verb: VerbEntry, preferred: FutureAspect): FutureForm {
  return verb.future.find(form => form.aspect === preferred) ?? verb.future[0]
}

export function verbFutureNote(verb: VerbEntry, selected: FutureForm): string | undefined {
  return selected.note ?? verb.future.find(form => form.note && form.forms.length === selected.forms.length
    && form.forms.every((value, index) => value === selected.forms[index]))?.note
}
