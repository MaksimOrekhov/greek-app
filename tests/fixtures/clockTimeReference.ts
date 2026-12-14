/** Reviewed reference, independent of production tables and formatter. */
const hours = [
  ['δώδεκα', 'στις δώδεκα', 'μία', 'στη μία'], ['μία', 'στη μία', 'δύο', 'στις δύο'],
  ['δύο', 'στις δύο', 'τρεις', 'στις τρεις'], ['τρεις', 'στις τρεις', 'τέσσερις', 'στις τέσσερις'],
  ['τέσσερις', 'στις τέσσερις', 'πέντε', 'στις πέντε'], ['πέντε', 'στις πέντε', 'έξι', 'στις έξι'],
  ['έξι', 'στις έξι', 'επτά', 'στις επτά'], ['επτά', 'στις επτά', 'οκτώ', 'στις οκτώ'],
  ['οκτώ', 'στις οκτώ', 'εννιά', 'στις εννιά'], ['εννιά', 'στις εννιά', 'δέκα', 'στις δέκα'],
  ['δέκα', 'στις δέκα', 'έντεκα', 'στις έντεκα'], ['έντεκα', 'στις έντεκα', 'δώδεκα', 'στις δώδεκα'],
] as const
const pass = [' ακριβώς', ' και πέντε', ' και δέκα', ' και τέταρτο', ' και είκοσι', ' και είκοσι πέντε', ' και μισή'] as const
const remaining = [' παρά είκοσι πέντε', ' παρά είκοσι', ' παρά τέταρτο', ' παρά δέκα', ' παρά πέντε'] as const

export const clockReference = hours.flatMap(([hour, event, nextHour, nextEvent], column) => [
  ...pass.map((suffix, index) => ({ time: column * 60 + 5 * index, greek: hour + suffix, event: event + (index ? suffix : '') })),
  ...remaining.map((suffix, index) => ({ time: column * 60 + 35 + 5 * index, greek: nextHour + suffix, event: nextEvent + suffix })),
])

// Reviewed cues and time windows. Chronology here describes real event order,
// independently of the order in which the learner reads the two statements.
export const eventReference = {
  'lesson-start': {
    prompt: 'Во сколько начинается урок?', lead: 'Το μάθημα αρχίζει ', other: 'Το μάθημα τελειώνει ', targetFirst: true,
    labels: ['начало урока', 'окончание урока'], periods: ['το πρωί', 'το πρωί'], hours: [[8], [10]], targetEarlier: true,
  },
  'lesson-end': {
    prompt: 'Во сколько заканчивается занятие по греческому?', lead: 'Το μάθημα ελληνικών τελειώνει ', other: 'Το μάθημα ελληνικών αρχίζει ', targetFirst: false,
    labels: ['окончание занятия', 'начало занятия'], periods: ['το απόγευμα', 'το απόγευμα'], hours: [[17, 18], [15]], targetEarlier: false,
  },
  'shop-open': {
    prompt: 'Во сколько открывается магазин?', lead: 'Το κατάστημα ανοίγει ', other: 'Το κατάστημα κλείνει ', targetFirst: true,
    labels: ['открытие магазина', 'закрытие магазина'], periods: ['το πρωί', 'το απόγευμα'], hours: [[8, 9, 10], [16, 17]], targetEarlier: true,
  },
  'shop-close': {
    prompt: 'Во сколько закрывается магазин?', lead: 'Το μαγαζί κλείνει ', other: 'Το φαρμακείο κλείνει ', targetFirst: false,
    labels: ['закрытие магазина', 'закрытие аптеки'], periods: ['το απόγευμα', 'το απόγευμα'], hours: [[17, 18], [16]], targetEarlier: false,
  },
  bus: {
    prompt: 'Во сколько отправляется автобус в центр?', lead: 'Το λεωφορείο για το κέντρο φεύγει ', other: 'Το λεωφορείο για την παραλία φεύγει ', targetFirst: false,
    labels: ['отправление в центр', 'отправление на пляж'], periods: ['το πρωί', 'το πρωί'], hours: [[7, 8], [9, 10]], targetEarlier: true,
  },
  meeting: {
    prompt: 'Во сколько встречаются у музея?', lead: 'Σε περιμένω έξω από το μουσείο ', other: 'Η ταινία αρχίζει ', targetFirst: false,
    labels: ['встреча у музея', 'начало фильма'], periods: ['το απόγευμα', 'το βράδυ'], hours: [[17, 18], [20, 21]], targetEarlier: true,
  },
  home: {
    prompt: 'Во сколько человек возвращается домой?', lead: 'Γυρίζω σπίτι ', other: 'Τελειώνω τη δουλειά ', targetFirst: false,
    labels: ['возвращение домой', 'окончание работы'], periods: ['το βράδυ', 'το απόγευμα'], hours: [[20, 21], [17, 18]], targetEarlier: false,
  },
  film: {
    prompt: 'Во сколько начинается фильм?', lead: 'Η ταινία αρχίζει ', other: 'Ο κινηματογράφος ανοίγει ', targetFirst: true,
    labels: ['начало фильма', 'открытие кинотеатра'], periods: ['το βράδυ', 'το απόγευμα'], hours: [[20, 21], [17, 18]], targetEarlier: false,
  },
  doctor: {
    prompt: 'На какое время записались к врачу?', lead: 'Έχω ραντεβού με τον γιατρό ', other: 'Το μάθημά μου αρχίζει ', targetFirst: true,
    labels: ['приём у врача', 'начало урока'], periods: ['το πρωί', 'το απόγευμα'], hours: [[8, 9, 10], [15, 16]], targetEarlier: true,
  },
  'work-start': {
    prompt: 'Во сколько человек начинает работу?', lead: 'Αρχίζω τη δουλειά ', other: 'Τελειώνω τη δουλειά ', targetFirst: false,
    labels: ['начало работы', 'окончание работы'], periods: ['το πρωί', 'το απόγευμα'], hours: [[8, 9], [16, 17]], targetEarlier: true,
  },
  'work-end': {
    prompt: 'Во сколько человек заканчивает работу?', lead: 'Τελειώνω τη δουλειά ', other: 'Το ταχυδρομείο κλείνει ', targetFirst: true,
    labels: ['окончание работы', 'закрытие почты'], periods: ['το απόγευμα', 'το απόγευμα'], hours: [[16, 17], [18]], targetEarlier: true,
  },
  bank: {
    prompt: 'Во сколько открывается банк?', lead: 'Η τράπεζα ανοίγει ', other: 'Η τράπεζα κλείνει ', targetFirst: true,
    labels: ['открытие банка', 'закрытие банка'], periods: ['το πρωί', 'το μεσημέρι'], hours: [[8, 9, 10], [13]], targetEarlier: true,
  },
} as const
