import { createApp, h } from 'vue'
import { RouterLink } from 'vue-router'
import VocabularyDictionary from '../../src/components/VocabularyDictionary.vue'
import { words } from '../../src/data/words'

export function mountDictionaryScale(count: number) {
  const target = document.createElement('main')
  target.className = 'study-area is-dictionary'
  document.body.append(target)
  const fixture = Array.from({ length: count }, (_, index) => {
    const word = words[index % words.length]
    return index < words.length ? word : { ...word, greek: word.greek + ' ' + index }
  })
  const app = createApp({
    render: () => h(VocabularyDictionary, {
      words: fixture, canManage: () => true, hasIntroduced: () => false,
      getWordLearningStatus: () => 'new', progress: {}, now: Date.now(),
    }),
  })
  app.component('RouterLink', RouterLink)
  app.mount(target)
  return () => { app.unmount(); target.remove() }
}
