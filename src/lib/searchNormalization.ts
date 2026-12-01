export function normalizeSearchText(value: string) {
  return value.normalize('NFC').toLowerCase().replace(/ё/g, 'е').normalize('NFD')
    .replace(/\p{Script=Greek}\p{M}+/gu, letter => letter[0])
    .replace(/(?<=\p{Script=Cyrillic})\u0301/gu, '')
    .replace(/ς/g, 'σ').normalize('NFC').trim().replace(/\s+/gu, ' ')
}
