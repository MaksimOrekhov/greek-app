<script setup lang="ts">
import { computed } from 'vue'
import AccountPanel from './components/AccountPanel.vue'
import AppHeader from './components/layout/AppHeader.vue'
import { planSyncPending } from './composables/studyPlanState'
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
const accountEmail = computed(() => cloudUser.value?.email ?? null)
const cloudPending = computed(() => planSyncPending.value || Boolean(collectionSyncMessage.value || wordPreferenceSyncMessage.value))
</script>

<template>
  <div class="page-shell">
    <div class="page-decoration" aria-hidden="true"><span>α</span><span>ω</span></div>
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

    <main id="app-content" class="app-content">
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
