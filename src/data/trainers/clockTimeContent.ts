/** The first slot represents twelve on a twelve-hour clock. */
export const clockHours = ['δώδεκα', 'μία', 'δύο', 'τρεις', 'τέσσερις', 'πέντε', 'έξι', 'επτά', 'οκτώ', 'εννιά', 'δέκα', 'έντεκα'] as const
export const eventHours = ['στις δώδεκα', 'στη μία', 'στις δύο', 'στις τρεις', 'στις τέσσερις', 'στις πέντε', 'στις έξι', 'στις επτά', 'στις οκτώ', 'στις εννιά', 'στις δέκα', 'στις έντεκα'] as const

export const clockMinuteLabels = [
  '', 'πέντε', 'δέκα', 'δεκαπέντε', 'είκοσι', 'είκοσι πέντε',
  'τριάντα', 'τριάντα πέντε', 'σαράντα', 'σαράντα πέντε', 'πενήντα', 'πενήντα πέντε',
] as const

export const joinedHalfHours: Readonly<Record<number, string>> = { 1: 'μιάμιση', 2: 'δυόμισι', 5: 'πεντέμισι' }

export interface ClockEventLine {
  greek: string
  russian: string
  cue: string
  meaning: string
  hours: readonly number[]
}

export interface ClockEventTemplate {
  id: string
  prompt: string
  target: ClockEventLine
  other: ClockEventLine
  targetFirst: boolean
}

/** Each line has one slot for the full στη/στις phrase. Every line names a part of day. */
export const clockEvents: readonly ClockEventTemplate[] = [
  {
    id: 'lesson-start', prompt: 'Во сколько начинается урок?', targetFirst: true,
    target: { greek: 'Το μάθημα αρχίζει {time} το πρωί.', russian: 'Урок начинается утром в {time}.', cue: 'αρχίζει', meaning: 'начало урока', hours: [8] },
    other: { greek: 'Το μάθημα τελειώνει {time} το πρωί.', russian: 'Урок заканчивается утром в {time}.', cue: 'τελειώνει', meaning: 'окончание урока', hours: [10] },
  },
  {
    id: 'lesson-end', prompt: 'Во сколько заканчивается занятие по греческому?', targetFirst: false,
    target: { greek: 'Το μάθημα ελληνικών τελειώνει {time} το απόγευμα.', russian: 'Занятие по греческому заканчивается в {time}.', cue: 'τελειώνει', meaning: 'окончание занятия', hours: [17, 18] },
    other: { greek: 'Το μάθημα ελληνικών αρχίζει {time} το απόγευμα.', russian: 'Занятие по греческому начинается в {time}.', cue: 'αρχίζει', meaning: 'начало занятия', hours: [15] },
  },
  {
    id: 'shop-open', prompt: 'Во сколько открывается магазин?', targetFirst: true,
    target: { greek: 'Το κατάστημα ανοίγει {time} το πρωί.', russian: 'Магазин открывается утром в {time}.', cue: 'ανοίγει', meaning: 'открытие магазина', hours: [8, 9, 10] },
    other: { greek: 'Το κατάστημα κλείνει {time} το απόγευμα.', russian: 'Магазин закрывается в {time}.', cue: 'κλείνει', meaning: 'закрытие магазина', hours: [16, 17] },
  },
  {
    id: 'shop-close', prompt: 'Во сколько закрывается магазин?', targetFirst: false,
    target: { greek: 'Το μαγαζί κλείνει {time} το απόγευμα.', russian: 'Магазин закрывается в {time}.', cue: 'το μαγαζί κλείνει', meaning: 'закрытие магазина', hours: [17, 18] },
    other: { greek: 'Το φαρμακείο κλείνει {time} το απόγευμα.', russian: 'Аптека закрывается в {time}.', cue: 'το φαρμακείο κλείνει', meaning: 'закрытие аптеки', hours: [16] },
  },
  {
    id: 'bus', prompt: 'Во сколько отправляется автобус в центр?', targetFirst: false,
    target: { greek: 'Το λεωφορείο για το κέντρο φεύγει {time} το πρωί.', russian: 'Автобус в центр отправляется утром в {time}.', cue: 'για το κέντρο', meaning: 'отправление в центр', hours: [7, 8] },
    other: { greek: 'Το λεωφορείο για την παραλία φεύγει {time} το πρωί.', russian: 'Автобус на пляж отправляется утром в {time}.', cue: 'για την παραλία', meaning: 'отправление на пляж', hours: [9, 10] },
  },
  {
    id: 'meeting', prompt: 'Во сколько встречаются у музея?', targetFirst: false,
    target: { greek: 'Σε περιμένω έξω από το μουσείο {time} το απόγευμα.', russian: 'Я жду тебя у музея в {time}.', cue: 'σε περιμένω', meaning: 'встреча у музея', hours: [17, 18] },
    other: { greek: 'Η ταινία αρχίζει {time} το βράδυ.', russian: 'Фильм начинается вечером в {time}.', cue: 'η ταινία αρχίζει', meaning: 'начало фильма', hours: [20, 21] },
  },
  {
    id: 'home', prompt: 'Во сколько человек возвращается домой?', targetFirst: false,
    target: { greek: 'Γυρίζω σπίτι {time} το βράδυ.', russian: 'Я возвращаюсь домой вечером в {time}.', cue: 'γυρίζω σπίτι', meaning: 'возвращение домой', hours: [20, 21] },
    other: { greek: 'Τελειώνω τη δουλειά {time} το απόγευμα.', russian: 'Я заканчиваю работу в {time}.', cue: 'τελειώνω τη δουλειά', meaning: 'окончание работы', hours: [17, 18] },
  },
  {
    id: 'film', prompt: 'Во сколько начинается фильм?', targetFirst: true,
    target: { greek: 'Η ταινία αρχίζει {time} το βράδυ.', russian: 'Фильм начинается вечером в {time}.', cue: 'η ταινία αρχίζει', meaning: 'начало фильма', hours: [20, 21] },
    other: { greek: 'Ο κινηματογράφος ανοίγει {time} το απόγευμα.', russian: 'Кинотеатр открывается в {time}.', cue: 'ο κινηματογράφος ανοίγει', meaning: 'открытие кинотеатра', hours: [17, 18] },
  },
  {
    id: 'doctor', prompt: 'На какое время записались к врачу?', targetFirst: true,
    target: { greek: 'Έχω ραντεβού με τον γιατρό {time} το πρωί.', russian: 'У меня приём у врача утром в {time}.', cue: 'ραντεβού με τον γιατρό', meaning: 'приём у врача', hours: [8, 9, 10] },
    other: { greek: 'Το μάθημά μου αρχίζει {time} το απόγευμα.', russian: 'Мой урок начинается в {time}.', cue: 'το μάθημά μου αρχίζει', meaning: 'начало урока', hours: [15, 16] },
  },
  {
    id: 'work-start', prompt: 'Во сколько человек начинает работу?', targetFirst: false,
    target: { greek: 'Αρχίζω τη δουλειά {time} το πρωί.', russian: 'Я начинаю работу утром в {time}.', cue: 'αρχίζω τη δουλειά', meaning: 'начало работы', hours: [8, 9] },
    other: { greek: 'Τελειώνω τη δουλειά {time} το απόγευμα.', russian: 'Я заканчиваю работу в {time}.', cue: 'τελειώνω τη δουλειά', meaning: 'окончание работы', hours: [16, 17] },
  },
  {
    id: 'work-end', prompt: 'Во сколько человек заканчивает работу?', targetFirst: true,
    target: { greek: 'Τελειώνω τη δουλειά {time} το απόγευμα.', russian: 'Я заканчиваю работу в {time}.', cue: 'τελειώνω τη δουλειά', meaning: 'окончание работы', hours: [16, 17] },
    other: { greek: 'Το ταχυδρομείο κλείνει {time} το απόγευμα.', russian: 'Почта закрывается в {time}.', cue: 'το ταχυδρομείο κλείνει', meaning: 'закрытие почты', hours: [18] },
  },
  {
    id: 'bank', prompt: 'Во сколько открывается банк?', targetFirst: true,
    target: { greek: 'Η τράπεζα ανοίγει {time} το πρωί.', russian: 'Банк открывается утром в {time}.', cue: 'η τράπεζα ανοίγει', meaning: 'открытие банка', hours: [8, 9, 10] },
    other: { greek: 'Η τράπεζα κλείνει {time} το μεσημέρι.', russian: 'Банк закрывается в {time}.', cue: 'η τράπεζα κλείνει', meaning: 'закрытие банка', hours: [13] },
  },
]
