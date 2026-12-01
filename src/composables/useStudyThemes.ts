import { computed } from 'vue'
import { topicStats } from '../lib/topicStats'
import { useSpacedRepetition } from './useSpacedRepetition'
import { studyThemes } from './studyCollectionState'
import { wordPreferences } from './wordPreferenceState'

export function useStudyThemes() {
  const study = useSpacedRepetition()
  const themeStats = computed(() => topicStats(
    studyThemes.value, study.progress.value, study.introductions.value, wordPreferences.value, study.now.value,
  ))
  return { ...study, themeStats }
}
