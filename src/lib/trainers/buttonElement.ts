export function trainerButtonElement(value: unknown): HTMLButtonElement | null {
  if (value instanceof HTMLButtonElement) return value
  if (value && typeof value === 'object' && '$el' in value && value.$el instanceof HTMLButtonElement) {
    return value.$el
  }
  return null
}
