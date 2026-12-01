<script setup lang="ts">
import { computed } from 'vue'
import { approximateReading, VERB_PERSONS } from '../../data/verbs'

const props = defineProps<{ label: string; forms: readonly string[] }>()
const rows = computed(() => VERB_PERSONS.map((person, index) => ({
  ...person, form: props.forms[index], reading: approximateReading(props.forms[index]),
})))
</script>

<template>
  <div class="verb-paradigm">
    <h3 id="verb-tense-heading" aria-live="polite">{{ label }}</h3>
    <table class="verb-table" role="table" aria-labelledby="verb-tense-heading">
      <thead role="rowgroup">
        <tr role="row">
          <th scope="col" role="columnheader">Лицо</th>
          <th scope="col" role="columnheader">Форма глагола</th>
          <th scope="col" role="columnheader">Примерное чтение</th>
        </tr>
      </thead>
      <tbody role="rowgroup">
        <tr v-for="row in rows" :key="row.greek" role="row">
          <th scope="row" role="rowheader" class="verb-person">
            <span lang="el" class="verb-person-greek">{{ row.greek }}</span>
            <span lang="ru" class="verb-person-russian">{{ row.russian }}</span>
          </th>
          <td lang="el" role="cell" class="verb-form">{{ row.form }}</td>
          <td lang="ru" role="cell" class="verb-reading">{{ row.reading }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>
