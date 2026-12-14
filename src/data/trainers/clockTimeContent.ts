/** The first slot represents twelve on a twelve-hour clock. */
export const clockHours = ['δώδεκα', 'μία', 'δύο', 'τρεις', 'τέσσερις', 'πέντε', 'έξι', 'επτά', 'οκτώ', 'εννιά', 'δέκα', 'έντεκα'] as const
export const eventHours = ['στις δώδεκα', 'στη μία', 'στις δύο', 'στις τρεις', 'στις τέσσερις', 'στις πέντε', 'στις έξι', 'στις επτά', 'στις οκτώ', 'στις εννιά', 'στις δέκα', 'στις έντεκα'] as const

export const clockMinuteLabels = [
  '', 'πέντε', 'δέκα', 'δεκαπέντε', 'είκοσι', 'είκοσι πέντε',
  'τριάντα', 'τριάντα πέντε', 'σαράντα', 'σαράντα πέντε', 'πενήντα', 'πενήντα πέντε',
] as const

export const joinedHalfHours: Readonly<Record<number, string>> = { 1: 'μιάμιση', 2: 'δυόμισι', 5: 'πεντέμισι' }

export interface ClockEventTemplate {
  id: string
  greek: string
  /** One slot for the prepositional expression, including στη or στις. */
  prompt: string
  russian: string
  hours: readonly number[]
  dayClock?: boolean
}

export const clockEvents: readonly ClockEventTemplate[] = [
  { id: 'lesson-start', greek: 'Το βιβλίο είναι στην τσάντα μου. Το μάθημα αρχίζει {time}.', prompt: 'Во сколько начинается урок?', russian: 'Учебник у меня в сумке. Урок начинается в {time}.', hours: [1, 3, 10, 11] },
  { id: 'lesson-end', greek: 'Έχω μάθημα σήμερα. Το μάθημα τελειώνει {time}.', prompt: 'Во сколько заканчивается урок?', russian: 'Сегодня у меня занятие. Оно заканчивается в {time}.', hours: [3, 4, 5, 6] },
  { id: 'shop-open', greek: 'Το κατάστημα ανοίγει {time} το πρωί. Την Κυριακή είναι κλειστό.', prompt: 'Во сколько открывается магазин?', russian: 'Магазин открывается в {time} утра. В воскресенье он закрыт.', hours: [7, 8, 9, 10], dayClock: true },
  { id: 'shop-close', greek: 'Έχουμε ψωμί και γάλα. Το μαγαζί κλείνει {time} το απόγευμα.', prompt: 'Во сколько закрывается магазин?', russian: 'У нас есть хлеб и молоко. Магазин закрывается в {time}, после полудня.', hours: [16, 17, 18], dayClock: true },
  { id: 'bus', greek: 'Το λεωφορείο για το κέντρο φεύγει {time}. Η στάση είναι κοντά στην πλατεία.', prompt: 'Во сколько отправляется автобус в центр?', russian: 'Автобус в центр отправляется в {time}. Остановка рядом с площадью.', hours: [1, 4, 8, 12] },
  { id: 'meeting', greek: 'Σε περιμένω έξω από το μουσείο {time}. Πάμε μαζί στην πλατεία;', prompt: 'Во сколько встречаются у музея?', russian: 'Я жду тебя у музея в {time}. Пойдём вместе на площадь?', hours: [1, 3, 5, 6] },
  { id: 'home', greek: 'Δουλεύω σήμερα. Γυρίζω σπίτι {time} το βράδυ.', prompt: 'Во сколько человек возвращается домой?', russian: 'Сегодня я работаю. Я возвращаюсь домой в {time} вечера.', hours: [20, 21, 22], dayClock: true },
  { id: 'film', greek: 'Έχουμε τα εισιτήρια. Η ταινία αρχίζει {time} το βράδυ.', prompt: 'Во сколько начинается фильм?', russian: 'Билеты у нас. Фильм начинается в {time} вечера.', hours: [20, 21, 22], dayClock: true },
  { id: 'doctor', greek: 'Έχω ραντεβού με τον γιατρό {time} το πρωί. Πάω με τα πόδια.', prompt: 'На какое время записались к врачу?', russian: 'Я записан к врачу на {time} утра. Я иду пешком.', hours: [8, 9, 10], dayClock: true },
  { id: 'work-start', greek: 'Αρχίζω τη δουλειά {time} το πρωί. Πρώτα ανοίγω το μαγαζί.', prompt: 'Во сколько человек начинает работу?', russian: 'Я начинаю работу в {time} утра. Сначала открываю магазин.', hours: [7, 8, 9], dayClock: true },
  { id: 'work-end', greek: 'Τελειώνω τη δουλειά {time}. Μετά πάω στο ταχυδρομείο.', prompt: 'Во сколько человек заканчивает работу?', russian: 'Я заканчиваю работу в {time}. Потом иду на почту.', hours: [1, 2, 3, 4] },
  { id: 'bank', greek: 'Η τράπεζα ανοίγει {time} το πρωί και κλείνει στις δύο το μεσημέρι.', prompt: 'Во сколько открывается банк?', russian: 'Банк открывается в {time} утра и закрывается в два часа дня.', hours: [8, 9, 10], dayClock: true },
]
