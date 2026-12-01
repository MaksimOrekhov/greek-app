<script setup lang="ts">
import { Ellipsis } from '@lucide/vue'
import { PART_OF_SPEECH_LABELS } from '../../data/words'
import { DICTIONARY_STATUSES, type DictionaryEntry } from '../../lib/dictionaryFilters'
import { WORD_FREQUENCIES } from '../../lib/wordPreferences'
import Checkbox from '../ui/Checkbox.vue'
import { Button } from '../ui/button'

defineProps<{ entries: readonly DictionaryEntry[]; selecting: boolean; selection: ReadonlySet<string>; canManage: boolean }>()
const emit = defineEmits<{ select: [id: string, checked: boolean]; settings: [id: string, event: MouseEvent] }>()
</script>

<template>
  <table class="dictionary-table" role="table" aria-label="Слова">
    <colgroup>
      <col v-if="selecting" class="dictionary-select-col">
      <col class="dictionary-word-col">
      <col>
      <col class="dictionary-type-col">
      <col class="dictionary-status-col">
      <col class="dictionary-actions-col">
    </colgroup>
    <thead role="rowgroup">
      <tr role="row">
        <th v-if="selecting" scope="col" role="columnheader"><span class="visually-hidden">Выбор</span></th>
        <th scope="col" role="columnheader">Слово и транскрипция</th>
        <th scope="col" role="columnheader">Перевод</th>
        <th scope="col" role="columnheader">Тип слова</th>
        <th scope="col" role="columnheader">Статус</th>
        <th scope="col" role="columnheader"><span class="visually-hidden">Настройки</span></th>
      </tr>
    </thead>
    <tbody role="rowgroup">
      <tr v-for="entry in entries" :key="entry.greek" class="dictionary-word-row" role="row"
        :data-selected="selection.has(entry.greek)">
        <td v-if="selecting" class="dictionary-word-select" role="cell">
          <Checkbox :label="`Выбрать ${entry.greek}`" :model-value="selection.has(entry.greek)" :disabled="!canManage"
            @update:model-value="emit('select', entry.greek, $event)" />
        </td>
        <td class="dictionary-word" role="cell">
          <span class="dictionary-greek" lang="el">{{ entry.greek }}</span>
          <span class="dictionary-transliteration">{{ entry.transliteration }}</span>
        </td>
        <td class="dictionary-translation" role="cell">{{ entry.russian }}</td>
        <td class="dictionary-part-of-speech" role="cell">{{ entry.partOfSpeech.map(type => PART_OF_SPEECH_LABELS[type]).join(', ') }}</td>
        <td class="dictionary-word-status" role="cell">
          <span class="dictionary-status" :data-status="entry.status">{{ DICTIONARY_STATUSES[entry.status] }}</span>
          <span v-if="entry.frequency !== 'normal'" class="dictionary-word-frequency">{{ WORD_FREQUENCIES[entry.frequency].label }}</span>
          <span v-if="entry.prioritized && entry.frequency !== 'paused'" class="dictionary-word-frequency">В приоритетной очереди</span>
        </td>
        <td class="dictionary-word-actions" role="cell">
          <Button type="button" variant="ghost" size="icon" :aria-label="`Настройки слова ${entry.greek}`" aria-haspopup="dialog"
            :disabled="!canManage" @click="emit('settings', entry.greek, $event)">
            <Ellipsis :size="20" aria-hidden="true" />
          </Button>
        </td>
      </tr>
    </tbody>
  </table>
</template>
