<script setup lang="ts">
import { computed, onBeforeUnmount, provide, shallowRef, useTemplateRef } from 'vue'
import { useRouter } from 'vue-router'
import AccountPanel from './components/AccountPanel.vue'
import AppHeader from './components/layout/AppHeader.vue'
import Alert from './components/ui/Alert.vue'
import { Button } from './components/ui/button'
import { trainerScopeKey } from './composables/trainerScope'
import { planStorageScope, planSyncPending } from './composables/studyPlanState'
import { collectionSyncMessage } from './composables/studyCollectionState'
import { wordPreferenceSyncMessage } from './composables/wordPreferenceState'
import { useCloudProgressSync } from './composables/useCloudProgressSync'

const {
  configured: cloudConfigured,
  user: cloudUser,
  status: cloudStatus,
  errorMessage: cloudMessage,
  profileStatus,
  canStudy,
  retryStudyProfile,
  sendSignInLink,
  signOut,
  syncRatedWord,
  syncIntroducedWord,
  syncStudySettings,
  syncWordPreferences,
  syncStudyCollections,
} = useCloudProgressSync()
const trainerScope = computed(() => profileStatus.value === 'ready' || cloudUser.value ? planStorageScope.value : null)
provide(trainerScopeKey, trainerScope)
const accountEmail = computed(() => cloudUser.value?.email ?? null)
const cloudPending = computed(() => planSyncPending.value || Boolean(collectionSyncMessage.value || wordPreferenceSyncMessage.value))
const router = useRouter()
const main = useTemplateRef<HTMLElement>('main')
const failedPath = shallowRef<string>()
const unregisterError = router.onError((_, to) => { failedPath.value = to.fullPath })
const unregisterNavigation = router.afterEach((_, __, failure) => {
  if (!failure) failedPath.value = undefined
})

onBeforeUnmount(() => {
  unregisterError()
  unregisterNavigation()
})

function reloadSection() {
  if (!failedPath.value) return
  const target = router.resolve(failedPath.value).href
  if (new URL(target, location.href).href !== location.href) history.pushState(null, '', target)
  location.reload()
}
</script>

<template>
  <div class="page-shell">
    <div class="page-decoration" aria-hidden="true"><span>α</span><span>ω</span></div>
    <a class="app-skip-link" href="#app-content" data-ui-focus @click.prevent="main?.focus()">К основному содержимому</a>
    <AppHeader>
      <AccountPanel
        :configured="cloudConfigured"
        :user-email="accountEmail"
        :status="cloudStatus"
        :profile-status="profileStatus"
        :message="cloudMessage"
        :pending="cloudPending"
        @send-link="sendSignInLink"
        @sign-out="signOut"
      />
    </AppHeader>

    <main id="app-content" ref="main" class="app-content" tabindex="-1">
      <div v-if="failedPath" class="app-route-error">
        <Alert role="alert" variant="error">
          <strong>Не удалось открыть раздел</strong>
          <Button type="button" variant="outline" @click="reloadSection">Повторить загрузку</Button>
        </Alert>
      </div>
      <RouterView v-slot="{ Component, route }">
        <component
          :is="Component"
          v-if="route.name === 'cards'"
          :profile-status="profileStatus"
          :can-study="canStudy"
          :retry-study-profile="retryStudyProfile"
          :sync-study-settings="syncStudySettings"
          :sync-word-preferences="syncWordPreferences"
          :sync-rated-word="syncRatedWord"
          :sync-introduced-word="syncIntroducedWord"
        />
        <component
          :is="Component"
          v-else-if="route.name === 'dictionary' || route.name === 'topics' || route.name === 'topic' || route.name === 'topic-practice'"
          :can-study="canStudy"
          v-bind="{
            ...(route.name !== 'topics' && { syncWordPreferences }),
            ...(route.name !== 'topic-practice' && { syncStudyCollections }),
          }"
        />
        <template v-else-if="String(route.name).startsWith('trainer')">
          <p v-if="!trainerScope && profileStatus === 'loading'" role="status">Загружаем профиль…</p>
          <component v-else :is="Component" :key="trainerScope + ':' + route.path" />
        </template>
        <component :is="Component" v-else />
      </RouterView>
    </main>

    <footer class="page-footer">
      <span lang="el">Μικρά βήματα, μεγάλη πρόοδος</span>
      <span class="footer-divider" aria-hidden="true"></span>
      <span>Маленькие шаги — большой прогресс</span>
    </footer>
  </div>
</template>

<style scoped>
.app-skip-link {
  position: absolute;
  z-index: 3;
  inset: 12px auto auto 12px;
  padding: var(--ui-space-3);
  max-width: calc(100% - 24px);
  border-radius: var(--ui-radius-control);
  color: var(--primary-foreground);
  background: var(--primary);
  overflow-wrap: anywhere;
}
.app-skip-link:not(:focus) { clip-path: inset(50%); }
.app-route-error { width: min(100% - 28px, var(--ui-study-width)); margin: var(--ui-space-4) auto 0; }
.page-decoration {
  position: absolute;
  inset: 0;
  overflow: clip;
  color: rgb(105 121 92 / 10%);
  pointer-events: none;
}
.page-decoration span { position: absolute; font: italic 230px/1 Georgia, serif; }
.page-decoration span:first-child { inset: 33% auto auto 2.5%; transform: rotate(-13deg); }
.page-decoration span:last-child { inset: auto 3% 13% auto; font-size: 200px; transform: rotate(9deg); }
@media (max-width: 600px) {
  .page-decoration span { font-size: 135px; }
  .page-decoration span:first-child { left: -35px; top: 39%; }
  .page-decoration span:last-child { right: -27px; bottom: 18%; font-size: 135px; }
}
</style>
