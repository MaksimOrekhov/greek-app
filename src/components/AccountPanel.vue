<script setup lang="ts">
import { CircleUserRound, CloudAlert, CloudCheck, CloudOff, CloudUpload, Clock3, LoaderCircle } from '@lucide/vue'
import { useOnline } from '@vueuse/core'
import { computed, shallowRef } from 'vue'
import type { CloudStatus } from '../composables/useCloudProgressSync'
import type { StudyProfileStatus } from '../composables/studyPlanState'
import Alert from './ui/Alert.vue'
import Input from './ui/Input.vue'
import ResponsiveDialog from './ui/ResponsiveDialog.vue'
import { Button } from './ui/button'

const props = defineProps<{
  configured: boolean
  userEmail: string | null
  status: CloudStatus
  profileStatus: StudyProfileStatus
  message: string
  pending: boolean
}>()

const emit = defineEmits<{
  sendLink: [email: string]
  signOut: []
}>()

const online = useOnline()
const email = shallowRef('')
const busy = computed(() => props.status === 'loading' || props.profileStatus === 'loading')
const account = computed(() => {
  if (!online.value) return { icon: CloudOff, short: 'Офлайн', detail: 'Нет подключения к интернету' }
  if (busy.value) return { icon: LoaderCircle, short: 'Подключение', detail: 'Подключаемся…' }
  if (props.status === 'syncing') return { icon: CloudUpload, short: 'Синхронизация', detail: 'Сохраняем прогресс…' }
  if (props.status === 'error' || props.profileStatus === 'error') return { icon: CloudAlert, short: 'Ошибка', detail: 'Синхронизация недоступна' }
  if (props.userEmail && props.pending) return { icon: Clock3, short: 'Ожидание', detail: 'Изменения ожидают синхронизации' }
  if (props.userEmail && props.status === 'synced' && props.profileStatus === 'ready') {
    return { icon: CloudCheck, short: 'Синхронизировано', detail: 'Прогресс синхронизирован' }
  }
  if (props.userEmail) return { icon: CircleUserRound, short: 'На устройстве', detail: 'Прогресс сохранён на устройстве' }
  return { icon: CircleUserRound, short: 'Гость', detail: 'Прогресс хранится в этом браузере' }
})

function submitEmail() {
  const value = email.value.trim()
  if (value) emit('sendLink', value)
}
</script>

<template>
  <ResponsiveDialog title="Аккаунт" close-label="Закрыть аккаунт">
    <template #trigger>
      <Button class="account-trigger" type="button" variant="outline" :title="account.detail" :aria-label="'Аккаунт · ' + account.short">
        <component :is="account.icon" :size="18" aria-hidden="true" />
        <span>Аккаунт</span>
      </Button>
    </template>
    <p v-if="userEmail" class="account-email">{{ userEmail }}</p>
    <Alert :variant="status === 'error' ? 'error' : !online || pending ? 'warning' : 'info'">
      <component :is="account.icon" :size="16" aria-hidden="true" />
      <span>{{ account.detail }}</span>
    </Alert>
    <p v-if="message" class="account-copy" role="status">{{ message }}</p>
    <p v-if="userEmail && pending && (!online || status === 'error')" class="account-copy" role="status">
      Изменения ожидают синхронизации.
    </p>
    <Button v-if="userEmail" variant="outline" type="button" @click="emit('signOut')">Выйти</Button>
    <template v-else-if="configured">
      <p class="account-copy">Войдите по ссылке из письма, чтобы продолжить на другом устройстве.</p>
      <form class="account-form" @submit.prevent="submitEmail">
        <label for="account-email">Электронная почта</label>
        <Input id="account-email" v-model="email" type="email" autocomplete="email" required placeholder="you@example.com" />
        <Button :disabled="busy || !online" :aria-busy="busy" type="submit">Получить ссылку</Button>
      </form>
      <Alert v-if="status === 'link-sent'">Проверьте почту и откройте ссылку на этом устройстве.</Alert>
    </template>
  </ResponsiveDialog>
  <span class="visually-hidden" role="status" aria-atomic="true">{{ account.detail }}</span>
</template>

<style scoped>
.account-email { margin: 0; font-weight: 650; }
.account-copy { margin: 0; font-size: .875rem; color: var(--muted-foreground); }
.account-form { display: grid; gap: var(--ui-space-2); }
.account-form label { font-size: .875rem; font-weight: 600; }
</style>
