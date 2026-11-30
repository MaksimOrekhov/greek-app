import { computed } from 'vue'
import { words } from '../data/words'
import { useSpacedRepetition } from './useSpacedRepetition'
import { studyThemes } from './studyCollectionState'

export function useStudyThemes() {
  const study = useSpacedRepetition()
  const themeStats = computed(() => {
    const dueIds = new Set<string>()
    const freshIds = new Set<string>()
    for (const { greek: id } of words) {
      const status = study.getWordLearningStatus(id)
      if (status === 'due') dueIds.add(id)
      if (status === 'new' && study.introductions.value[id] === undefined) freshIds.add(id)
    }
    return new Map(studyThemes.value.map(theme => {
      let due = 0
      let fresh = 0
      for (const id of theme.ids) {
        if (dueIds.has(id)) due++
        if (freshIds.has(id)) fresh++
      }
      return [theme.key, { due, fresh }]
    }))
  })
  return { ...study, themeStats }
}
