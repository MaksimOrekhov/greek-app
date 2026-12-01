import { createApp, h, shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import VocabularyDictionary from '../../src/components/VocabularyDictionary.vue'
import Checkbox from '../../src/components/ui/Checkbox.vue'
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

export function mountCheckboxStates() {
  const target = document.createElement('div')
  document.body.append(target)
  const checked = shallowRef(false)
  const app = createApp({
    render: () => [
      h(Checkbox, { label: 'Проверочный флажок', modelValue: checked.value, 'onUpdate:modelValue': value => { checked.value = value } }),
      h(Checkbox, { label: 'Недоступный флажок', modelValue: true, disabled: true }),
    ],
  })
  app.mount(target)
}
