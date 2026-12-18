<script setup lang="ts">
import { computed, nextTick, useTemplateRef } from 'vue'
import { ArrowRight, Check, X } from '@lucide/vue'
import { trainerButtonElement } from '../../lib/trainers/buttonElement.ts'
import Button from '../ui/button/Button.vue'
import TrainerFeedback from './TrainerFeedback.vue'
import { getOrderItemsCorrectOrder, formatOrderItemsValue, type OrderItemsItem, type OrderItemsQuestion } from '../../lib/trainers/orderItems/orderItems.ts'
import { focusOrderItemsChoiceButton, registerOrderItemsChoiceButton } from '../../lib/trainers/orderItems/focusChoiceButton.ts'

const props = defineProps<{
  question: OrderItemsQuestion
  selectedOrder: string[]
  cardOrder: string[]
  checked: boolean
  isCorrect: boolean | null
  continueLabel: string
}>()

const emit = defineEmits<{
  selectCard: [itemId: string]
  removeCard: [itemId: string]
  resetAnswer: []
  checkAnswer: []
  advance: []
}>()

const instructionElement = useTemplateRef<HTMLHeadingElement>('instruction')
const choiceButtons = new Map<string, HTMLButtonElement>()
const slots = [1, 2, 3, 4]
const selectedIds = computed(() => new Set(props.selectedOrder))
const choiceItems = computed<OrderItemsItem[]>(() => props.cardOrder
  .map((id) => props.question.items.find((item) => item.id === id))
  .filter((item): item is OrderItemsItem => item !== undefined))
const selectedItems = computed(() => props.selectedOrder
  .map((id) => props.question.items.find((item) => item.id === id) ?? null))
const correctOrder = computed(() => getOrderItemsCorrectOrder(props.question))
function focusQuestion(): void {
  instructionElement.value?.focus()
}

defineExpose({ focusQuestion })

function toggleChoice(itemId: string): void {
  if (props.checked) return
  if (selectedIds.value.has(itemId)) emit('removeCard', itemId)
  else emit('selectCard', itemId)
}

function removeFromAnswer(itemId: string): void {
  emit('removeCard', itemId)
  void nextTick(() => focusOrderItemsChoiceButton(choiceButtons, itemId))
}

function reset(): void {
  const firstChoice = choiceItems.value[0]
  emit('resetAnswer')
  if (firstChoice) void nextTick(() => focusOrderItemsChoiceButton(choiceButtons, firstChoice.id))
}

function setChoiceButton(itemId: string, element: unknown): void {
  registerOrderItemsChoiceButton(choiceButtons, itemId, trainerButtonElement(element))
}
</script>

<template>
  <section class="trainer-exercise order-items-exercise" aria-labelledby="order-items-instruction">
    <h2 id="order-items-instruction" ref="instruction" tabindex="-1">{{ question.instruction }}</h2>

    <section class="order-answer-area" aria-labelledby="order-answer-title">
      <div class="order-area-heading">
        <h3 id="order-answer-title">Твой порядок</h3>
        <Button v-if="!checked" class="order-reset-button" variant="outline" type="button" :disabled="selectedOrder.length === 0" @click="reset">
          Сбросить
        </Button>
      </div>
      <ol class="order-answer-slots" aria-label="Позиции ответа">
        <li v-for="slot in slots" :key="slot" class="order-answer-slot">
          <span class="order-slot-number" aria-hidden="true">{{ slot }}</span>
          <!-- One hidden stack sizes all rows to the longest possible answer at this width. -->
          <span v-if="slot === 1 && !checked" aria-hidden="true" class="order-slot-size" lang="el">
            <span v-for="item in choiceItems" :key="item.id">{{ item.greek }}</span>
          </span>
          <Button
            v-if="selectedItems[slot - 1]"
            class="trainer-option order-answer-card" variant="outline"
            type="button"
            :disabled="checked"
            :aria-label="checked
              ? `Позиция ${slot}: ${selectedItems[slot - 1]!.greek} — ${formatOrderItemsValue(selectedItems[slot - 1]!)}`
              : `Убрать из ответа, позиция ${slot}: ${selectedItems[slot - 1]!.greek}`"
            @click="removeFromAnswer(selectedItems[slot - 1]!.id)"
          >
            <span class="order-card-greek" lang="el">{{ selectedItems[slot - 1]!.greek }}</span>
            <span v-if="checked" class="order-card-value">{{ formatOrderItemsValue(selectedItems[slot - 1]!) }}</span>
            <X v-else :size="16" class="order-remove-mark" aria-hidden="true" />
          </Button>
          <span v-else class="order-empty-slot">Позиция {{ slot }}</span>
        </li>
      </ol>
    </section>

    <section v-if="!checked" class="order-available-area" aria-labelledby="order-available-title">
      <h3 id="order-available-title">Карточки</h3>
      <p class="order-helper">Нажимай на карточки в нужном порядке. Выбранную можно нажать ещё раз, чтобы убрать.</p>
      <div class="order-available-cards" role="group" aria-label="Греческие карточки для ответа">
        <Button
          v-for="item in choiceItems"
          :key="item.id"
          :ref="(element) => setChoiceButton(item.id, element)"
          class="trainer-option order-choice-card" variant="outline"
          :class="{ 'is-selected': selectedIds.has(item.id) }"
          type="button"
          :disabled="checked"
          :aria-pressed="selectedIds.has(item.id)"
          :aria-label="selectedIds.has(item.id)
            ? `${item.greek}: выбрано, нажмите, чтобы убрать из ответа`
            : `${item.greek}: нажмите, чтобы добавить в ответ`"
          @click="toggleChoice(item.id)"
        >
          <span class="order-option-text" lang="el">{{ item.greek }}</span>
          <Check v-if="selectedIds.has(item.id)" :size="16" aria-hidden="true" />
        </Button>
      </div>
    </section>

    <Button v-if="!checked" class="trainer-action" variant="primary" type="button" :disabled="selectedOrder.length !== 4" @click="emit('checkAnswer')">
      Проверить
    </Button>

    <template v-else>
      <TrainerFeedback :tone="isCorrect ? 'success' : 'error'" :title="isCorrect ? 'Верно!' : 'Пока неверно'">
        <div v-if="!isCorrect" class="order-correct-answer">
          <strong>Правильный порядок:</strong>
          <ol>
            <li v-for="item in correctOrder" :key="item.id">
              <span lang="el">{{ item.greek }}</span>
              <span class="order-card-value">{{ formatOrderItemsValue(item) }}</span>
            </li>
          </ol>
        </div>
        <p>{{ question.explanation }}</p>
      </TrainerFeedback>
      <Button class="trainer-action" variant="primary" type="button" @click="emit('advance')">
        {{ continueLabel }} <ArrowRight :size="16" aria-hidden="true" />
      </Button>
    </template>
  </section>
</template>

<style scoped>
.order-answer-area, .order-available-area { display: grid; min-width: 0; gap: var(--ui-space-2); }
.order-area-heading { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--ui-space-2); }
.order-answer-slots, .order-available-cards { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 8rem), 1fr)); gap: var(--ui-space-2); }
.order-answer-slots { grid-auto-rows: 1fr; margin: 0; padding: 0; list-style: none; }
/* All slots must give the text the same width, even with proportional digits. */
.order-answer-slot {
  min-width: 0;
  min-height: var(--ui-control);
  display: grid;
  grid-template-columns: calc(1ch + 2 * var(--ui-space-1)) minmax(0, 1fr);
  gap: var(--ui-space-1);
}
.order-slot-number, .order-empty-slot { display: grid; place-items: center; padding: var(--ui-space-1); border-radius: var(--ui-radius-control); background: var(--muted); color: var(--muted-foreground); }
.order-empty-slot { border: 1px dashed var(--control-border); font-size: .875rem; }
.order-answer-slot > :not(.order-slot-number) { grid-area: 1 / 2; }
.order-slot-size {
  visibility: hidden;
  padding: var(--ui-space-2) var(--ui-space-3);
  border: 1px solid transparent;
  font-weight: 600;
  line-height: 1.375;
}
.order-slot-size > span { grid-area: 1 / 1; min-width: 0; text-wrap: balance; }
.order-items-exercise :is(.order-slot-size, .order-choice-card, .order-answer-card) {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px;
  gap: var(--ui-space-2);
}
.order-answer-card:disabled { grid-template-columns: minmax(0, 1fr); }
.order-card-greek, .order-option-text { min-width: 0; text-wrap: balance; }
.order-card-value, .order-helper { color: var(--muted-foreground); font-size: .9375rem; }
.order-card-value { font-weight: 650; }
.order-remove-mark { flex: none; }
.order-correct-answer ol { display: grid; gap: var(--ui-space-1); margin: var(--ui-space-1) 0 0; padding-inline-start: 1.5em; }
.order-correct-answer .order-card-value { display: block; }
</style>
