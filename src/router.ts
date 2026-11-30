import { createRouter, createWebHashHistory } from 'vue-router'
import { legacyReadingRoute, theoryRoutes } from './data/theory/routes'
import { trainerRoutes } from './data/trainers/routes'
import { resolveScrollBehavior } from './lib/scrollBehavior'

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/cards' },
    { path: '/cards', name: 'cards', component: () => import('./pages/CardsPage.vue') },
    legacyReadingRoute,
    ...theoryRoutes,
    { path: '/dictionary', name: 'dictionary', component: () => import('./pages/DictionaryPage.vue') },
    { path: '/topics', name: 'topics', component: () => import('./pages/StudyTopicsPage.vue') },
    { path: '/topics/:theme', name: 'topic', component: () => import('./pages/StudyTopicPage.vue') },
    { path: '/topics/:theme/practice', name: 'topic-practice', component: () => import('./pages/StudyPracticePage.vue') },
    { path: '/verbs', name: 'verbs', component: () => import('./pages/VerbsPage.vue') },
    ...trainerRoutes,
    { path: '/:pathMatch(.*)*', redirect: '/cards' },
  ],
  scrollBehavior: resolveScrollBehavior,
})

export default router
