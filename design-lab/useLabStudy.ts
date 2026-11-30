import { computed, ref, shallowRef } from 'vue'
import type { WordCard } from '../src/data/words'
import { longWords, newWords, retryWords, reviewWords, todayWords, type Frequency } from './content'

export type FrontLanguage = 'greek' | 'russian'
export type StudyMode = 'today' | 'review' | 'new'

const decks = { today: todayWords, review: reviewWords, new: newWords }
const initialCounts = { reviews: 12, newWords: 2, due: 134, retries: 5 }

export function useLabStudy() {
  const mode = shallowRef<StudyMode>('today')
  const mainDeck = shallowRef<readonly WordCard[]>(todayWords)
  const mainPosition = shallowRef(0)
  const retryPosition = shallowRef(0)
  const practicing = shallowRef(false)
  const showLong = shallowRef(false)
  const flipped = shallowRef(false)
  const frontLanguage = shallowRef<FrontLanguage>('greek')
  const counts = ref({ ...initialCounts })
  const preferences = ref<Record<string, Frequency>>({})
  const retryDeck = shallowRef<readonly WordCard[]>(retryWords)
  const reviewedRetries = new Set<string>()

  const position = computed(() => practicing.value ? retryPosition.value : mainPosition.value)
  const word = computed<WordCard | undefined>(() => practicing.value ? retryDeck.value[retryPosition.value] : mainDeck.value[mainPosition.value])

  function restartDeck() {
    mainDeck.value = showLong.value ? longWords : decks[mode.value]
    mainPosition.value = 0
    flipped.value = false
  }

  function selectMode(value: StudyMode) {
    if (practicing.value) return
    mode.value = value
    restartDeck()
  }

  function move(step: -1 | 1) {
    if (practicing.value) {
      retryPosition.value = Math.max(0, Math.min(retryDeck.value.length, retryPosition.value + step))
    } else {
      mainPosition.value = (mainPosition.value + step + mainDeck.value.length) % mainDeck.value.length
    }
    flipped.value = false
  }

  function shuffle() {
    if (practicing.value) return
    const current = word.value
    const shuffled = [...mainDeck.value].filter(item => item !== current)
    // Keep the new card distinct from the one already shown.
    for (let i = shuffled.length - 1; i > 0; i--) {
      const other = Math.floor(Math.random() * (i + 1))
      ;[shuffled[i], shuffled[other]] = [shuffled[other], shuffled[i]]
    }
    if (current) shuffled.push(current)
    mainDeck.value = shuffled
    mainPosition.value = 0
    flipped.value = false
  }

  function rate() {
    if (!flipped.value || !word.value) return
    if (practicing.value) {
      reviewedRetries.add(word.value.greek)
      counts.value.retries = retryWords.length - reviewedRetries.size
    }
    else if (mode.value === 'new') counts.value.newWords = Math.min(5, counts.value.newWords + 1)
    else {
      counts.value.reviews = Math.min(30, counts.value.reviews + 1)
      counts.value.due = Math.max(0, counts.value.due - 1)
    }
    move(1)
  }

  function startRetry() {
    if (!counts.value.retries) return
    retryDeck.value = retryWords.filter(item => !reviewedRetries.has(item.greek))
    retryPosition.value = 0
    practicing.value = true
    flipped.value = false
  }

  function returnToPlan() {
    practicing.value = false
    flipped.value = false
  }

  function setFront(value: FrontLanguage) {
    frontLanguage.value = value
    flipped.value = false
  }

  function setLong(value: boolean) {
    if (practicing.value) return
    showLong.value = value
    restartDeck()
  }

  function setFrequency(value: Frequency) {
    if (word.value) preferences.value[word.value.greek] = value
  }

  return {
    mode, retryDeck, position, practicing, showLong, flipped, frontLanguage, counts, preferences,
    word, selectMode, move, shuffle, rate, startRetry, returnToPlan, setFront, setLong, setFrequency,
  }
}
