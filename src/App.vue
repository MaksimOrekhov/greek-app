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
