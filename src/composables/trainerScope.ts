import type { ComputedRef, InjectionKey } from 'vue'

export const trainerScopeKey: InjectionKey<ComputedRef<string | null>> = Symbol('trainer profile')
