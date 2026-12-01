import {
  BookOpen, Bus, CalendarDays, Clock, Coins, Folder, Globe, GraduationCap, House, MapPin, MessagesSquare,
  Palette, PawPrint, Plane, ShoppingBag, Sparkles, Utensils, Users, type LucideIcon,
} from '@lucide/vue'
import type { TopicGroupId } from '../../lib/topicCatalog'
import { topicGroupId } from '../../lib/topicCatalog'
import type { StudyTheme } from '../../lib/studyCollections'

export const topicGroupIcons: Record<TopicGroupId, LucideIcon> = {
  communication: MessagesSquare, people: Users, everyday: House, travel: MapPin,
  language: BookOpen, description: Clock, leisure: Sparkles, other: Folder,
}

const iconsByCategory = new Map<string, LucideIcon>([
  ['Еда и семья', Utensils], ['Еда и напитки', Utensils], ['Покупки', ShoppingBag], ['Деньги', Coins],
  ['Животные', PawPrint], ['Цвета', Palette], ['Дни недели', CalendarDays], ['Путешествия', Plane],
  ['Транспорт', Bus], ['В дороге', Bus], ['Страны', Globe], ['Языки и страны', Globe], ['Учёба', GraduationCap],
])

export function themeIcon(theme: StudyTheme) {
  return theme.kind === 'collection' ? Folder
    : iconsByCategory.get(theme.id) ?? topicGroupIcons[topicGroupId(theme.id)]
}
