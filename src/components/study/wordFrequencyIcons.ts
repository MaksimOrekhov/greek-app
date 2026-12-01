import { ChevronsDown, ChevronsUp, CirclePause, RefreshCw, type LucideIcon } from '@lucide/vue'
import type { WordFrequency } from '../../lib/wordPreferences'

export const wordFrequencyIcons: Record<WordFrequency, LucideIcon> = {
  often: ChevronsUp,
  normal: RefreshCw,
  rare: ChevronsDown,
  paused: CirclePause,
}
