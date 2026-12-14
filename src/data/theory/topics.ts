export interface TheoryTopic {
  id: string
  title: string
  greekTitle?: string
  category: string
  description: string
  order: number
  keywords: string[]
  summary: string
  explanation: string
  related: string[]
}

export const theoryTopics: TheoryTopic[] = [
  {
    id: 'definite-article',
    title: 'Определённый артикль',
    greekTitle: 'Οριστικό άρθρο',
    category: 'Грамматика',
    description: 'Формы артикля и его употребление в современном греческом.',
    order: 1,
    keywords: ['род', 'число', 'падеж', 'ο', 'η', 'το', 'артикли'],
    summary: 'content/definite-article/summary.md',
    explanation: 'content/definite-article/explanation.md',
    related: ['indefinite-article', 'noun-gender', 'noun-masculine', 'noun-cases', 'personal-pronouns-accusative'],
  },
  {
    id: 'indefinite-article',
    title: 'Неопределённый артикль',
    greekTitle: 'Αόριστο άρθρο',
    category: 'Грамматика',
    description: 'Формы ένας, μία и ένα и их употребление в современном греческом.',
    order: 2,
    keywords: ['неопределённый артикль', 'артикль', 'один', 'ένας', 'έναν', 'ενός', 'μία', 'μια', 'ένα', 'падеж'],
    summary: 'content/indefinite-article/summary.md',
    explanation: 'content/indefinite-article/explanation.md',
    related: ['definite-article', 'noun-gender'],
  },
  {
    id: 'noun-gender',
    title: 'Род существительных',
    greekTitle: 'Γένος των ουσιαστικών',
    category: 'Грамматика',
    description: 'Три грамматических рода, типичные окончания и согласование слов.',
    order: 3,
    keywords: ['род', 'род существительных', 'мужской', 'женский', 'средний', 'ο', 'η', 'το', 'окончания', 'согласование'],
    summary: 'content/noun-gender/summary.md',
    explanation: 'content/noun-gender/explanation.md',
    related: ['definite-article', 'indefinite-article', 'noun-cases', 'noun-masculine', 'noun-feminine', 'noun-neuter', 'adjective-agreement'],
  },
  {
    id: 'noun-cases',
    title: 'Падежи существительных',
    greekTitle: 'Οι πτώσεις των ουσιαστικών',
    category: 'Грамматика',
    description: 'Как падеж и артикль показывают роль существительного в предложении.',
    order: 4,
    keywords: ['падеж', 'падежи', 'именительный', 'родительный', 'винительный', 'звательный', 'πτώσεις', 'ονομαστική', 'γενική', 'αιτιατική', 'κλητική', 'артикль', 'склонение', 'обращение', 'έλα', 'Νίκο'],
    summary: 'content/noun-cases/summary.md',
    explanation: 'content/noun-cases/explanation.md',
    related: ['definite-article', 'indefinite-article', 'noun-gender', 'noun-masculine', 'noun-feminine', 'noun-neuter', 'present-tense-verbs', 'personal-pronouns-accusative', 'adjective-agreement', 'basic-prepositions'],
  },
  {
    id: 'noun-masculine',
    title: 'Склонение существительных мужского рода',
    greekTitle: 'Κλίση αρσενικών ουσιαστικών',
    category: 'Грамматика',
    description: 'Основные падежные формы мужских существительных на -ος, -ας, -ης и -ές.',
    order: 5,
    keywords: ['мужской род', 'мужские существительные', 'мужских существительных', 'склонение мужских', 'склонение', 'падежи', 'окончания', '-ος', '-ας', '-ης', '-ές', 'φίλος', 'άντρας', 'μαθητής', 'καφές'],
    summary: 'content/noun-masculine/summary.md',
    explanation: 'content/noun-masculine/explanation.md',
    related: ['noun-cases', 'noun-gender', 'definite-article', 'noun-feminine', 'noun-neuter'],
  },
  {
    id: 'noun-feminine',
    title: 'Склонение существительных женского рода',
    greekTitle: 'Κλίση θηλυκών ουσιαστικών',
    category: 'Грамматика',
    description: 'Падежные формы женских существительных на -α и -η, а также особые модели.',
    order: 6,
    keywords: ['женский род', 'женские существительные', 'склонение женских', 'падежи', 'окончания', '-α', '-η', '-εις', '-ος', '-ού', 'γυναίκα', 'θάλασσα', 'φωνή', 'φίλη', 'πόλη', 'οδός', 'αλεπού'],
    summary: 'content/noun-feminine/summary.md',
    explanation: 'content/noun-feminine/explanation.md',
    related: ['noun-cases', 'noun-gender', 'noun-masculine', 'noun-neuter'],
  },
  {
    id: 'noun-neuter',
    title: 'Склонение существительных среднего рода',
    greekTitle: 'Κλίση ουδέτερων ουσιαστικών',
    category: 'Грамматика',
    description: 'Основные модели среднего рода на -ο, -ι и -μα, падежные формы и ударение.',
    order: 7,
    keywords: ['средний род', 'средние существительные', 'склонение средних', 'склонение существительных среднего рода', 'падежи', 'родительный', '-ο', '-ι', '-μα', 'βιβλίο', 'σπίτι', 'παιδί', 'όνομα', 'πρόβλημα', 'μέρος', 'φως'],
    summary: 'content/noun-neuter/summary.md',
    explanation: 'content/noun-neuter/explanation.md',
    related: ['noun-cases', 'noun-gender', 'noun-masculine', 'noun-feminine'],
  },
  {
    id: 'personal-pronouns-genitive',
    title: 'Личные местоимения в родительном падеже',
    greekTitle: 'Αδύνατοι τύποι προσωπικών αντωνυμιών',
    category: 'Грамматика',
    description: 'Слабые формы μου, σου, του, της, μας, σας и τους: принадлежность и дополнение.',
    order: 8,
    keywords: ['местоимения', 'личные местоимения', 'слабые формы', 'родительный падеж', 'принадлежность', 'μου', 'σου', 'του', 'της', 'μας', 'σας', 'τους'],
    summary: 'content/personal-pronouns-genitive/summary.md',
    explanation: 'content/personal-pronouns-genitive/explanation.md',
    related: ['noun-cases', 'definite-article', 'personal-pronouns-accusative'],
  },
  {
    id: 'present-tense-verbs',
    title: 'Глаголы в настоящем времени',
    greekTitle: 'Ρήματα στον ενεστώτα',
    category: 'Грамматика',
    description: 'Как формы настоящего времени показывают, кто выполняет действие.',
    order: 9,
    keywords: ['глагол', 'глаголы', 'настоящее время', 'ενεστώτας', 'γράφω', 'βλέπω', 'πίνω', 'ρωτάω', 'ρωτώ', 'αγοράζω', 'спряжение', 'μιλάω', 'μιλώ', 'πάω', 'πηγαίνω', 'ни ни', 'ούτε'],
    summary: 'content/present-tense-verbs/summary.md',
    explanation: 'content/present-tense-verbs/explanation.md',
    related: ['noun-cases', 'definite-article', 'directions-and-movement', 'days-and-parts-of-day'],
  },
  {
    id: 'numbers-0-20',
    title: 'Числительные от 0 до 20',
    greekTitle: 'Αριθμοί από το 0 έως το 20',
    category: 'Числительные',
    description: 'Названия чисел, варианты произношения и согласование с существительными.',
    order: 1,
    keywords: ['числительные', 'числа', 'счёт', '0', '20', 'μηδέν', 'ένα', 'δύο', 'τρία', 'τέσσερα', 'δεκατρία', 'δεκατέσσερα', 'род', 'падеж'],
    summary: 'content/numbers-0-20/summary.md',
    explanation: 'content/numbers-0-20/explanation.md',
    related: ['indefinite-article', 'noun-gender', 'ordinal-numbers', 'age-and-numbers', 'telling-time'],
  },
  {
    id: 'numbers-20-100',
    title: 'Числительные от 20 до 100',
    greekTitle: 'Αριθμοί από το 20 έως το 100',
    category: 'Числительные',
    description: 'Десятки, составные числа и согласование последней части с существительным.',
    order: 2,
    keywords: ['числительные', 'числа', 'десятки', '100', 'είκοσι', 'τριάντα', 'σαράντα', 'πενήντα', 'εξήντα', 'εβδομήντα', 'ογδόντα', 'ενενήντα', 'εκατό', 'согласование'],
    summary: 'content/numbers-20-100/summary.md',
    explanation: 'content/numbers-20-100/explanation.md',
    related: ['numbers-0-20', 'noun-gender', 'age-and-numbers', 'telling-time'],
  },
  {
    id: 'numbers-100-200',
    title: 'Числительные от 100 до 200',
    greekTitle: 'Αριθμοί από το 100 έως το 200',
    category: 'Числительные',
    description: 'Формы εκατόν в числах 101–199 и согласование слова διακόσια.',
    order: 3,
    keywords: ['числительные', 'числа', '100', '101', '200', 'εκατό', 'εκατόν', 'διακόσια', 'διακόσιοι', 'диакосиа'],
    summary: 'content/numbers-100-200/summary.md',
    explanation: 'content/numbers-100-200/explanation.md',
    related: ['numbers-20-100', 'noun-gender'],
  },
  {
    id: 'numbers-200-plus',
    title: 'Числительные от 200 и выше',
    greekTitle: 'Αριθμοί από το 200 και πάνω',
    category: 'Числительные',
    description: 'Крупные числа, тысячи и названия больших величин.',
    order: 4,
    keywords: ['числительные', 'числа', 'сотни', 'тысячи', 'миллион', 'миллиард', 'διακόσια', 'τριακόσια', 'χίλια', 'εκατομμύριο', 'δισεκατομμύριο'],
    summary: 'content/numbers-200-plus/summary.md',
    explanation: 'content/numbers-200-plus/explanation.md',
    related: ['numbers-100-200', 'noun-gender'],
  },
  {
    id: 'personal-pronouns-accusative',
    title: 'Местоимения: меня, тебя, его, её и это',
    greekTitle: 'Αδύνατοι τύποι προσωπικών αντωνυμιών — αιτιατική',
    category: 'Грамматика',
    description: 'Короткие формы με, σε, τον, τη / την и το в вопросах и ответах.',
    order: 10,
    keywords: ['местоимения', 'меня', 'тебя', 'με', 'σε', 'его', 'её', 'это', 'винительный', 'τον', 'την', 'το'],
    summary: 'content/personal-pronouns-accusative/summary.md',
    explanation: 'content/personal-pronouns-accusative/explanation.md',
    related: ['personal-pronouns-genitive', 'noun-cases', 'definite-article'],
  },
  {
    id: 'adjective-agreement',
    title: 'Как правильно описывать предметы',
    greekTitle: 'Συμφωνία επιθέτων',
    category: 'Грамматика',
    description: 'Согласование артикля, прилагательного и существительного в простых фразах.',
    order: 11,
    keywords: ['согласование', 'прилагательные', 'цвета', 'винительный', 'одежда'],
    summary: 'content/adjective-agreement/summary.md',
    explanation: 'content/adjective-agreement/explanation.md',
    related: ['noun-gender', 'noun-cases', 'definite-article', 'indefinite-article'],
  },
  {
    id: 'ordinal-numbers',
    title: 'Порядковые числительные от 1 до 5',
    greekTitle: 'Τακτικά αριθμητικά από το 1 έως το 5',
    category: 'Числительные',
    description: 'Как назвать первый, второй и другие этажи, дни и предметы по порядку.',
    order: 5,
    keywords: ['порядковые', 'этажи', 'первый', 'второй', 'πρώτος', 'πέμπτος'],
    summary: 'content/ordinal-numbers/summary.md',
    explanation: 'content/ordinal-numbers/explanation.md',
    related: ['numbers-0-20', 'adjective-agreement', 'noun-cases'],
  },
  {
    id: 'directions-and-movement',
    title: 'Как спросить и объяснить дорогу',
    greekTitle: 'Πώς θα πάω εκεί;',
    category: 'Грамматика',
    description: 'Ориентиры, короткие маршруты и глаголы движения.',
    order: 12,
    keywords: ['дорога', 'маршрут', 'направо', 'налево', 'ευθεία', 'στρίβω', 'απέναντι', 'τετράγωνο'],
    summary: 'content/directions-and-movement/summary.md',
    explanation: 'content/directions-and-movement/explanation.md',
    related: ['noun-cases', 'definite-article', 'present-tense-verbs'],
  },
  {
    id: 'days-and-parts-of-day',
    title: 'Дни недели и время суток',
    greekTitle: 'Ημέρες της εβδομάδας',
    category: 'Грамматика',
    description: 'Как сказать, в какой день и в какую часть дня что-то происходит.',
    order: 13,
    keywords: ['дни недели', 'понедельник', 'время суток', 'Δευτέρα', 'Τετάρτη', 'Σάββατο', 'μεσημέρι', 'απόγευμα'],
    summary: 'content/days-and-parts-of-day/summary.md',
    explanation: 'content/days-and-parts-of-day/explanation.md',
    related: ['noun-cases', 'definite-article', 'ordinal-numbers', 'time-frequency-and-reason', 'telling-time'],
  },
  {
    id: 'age-and-numbers',
    title: 'Как сказать, сколько тебе лет',
    greekTitle: 'Πόσων χρονών είσαι;',
    category: 'Числительные',
    description: 'Вопрос о возрасте и формы чисел в сочетаниях с χρονών.',
    order: 6,
    keywords: ['возраст', 'сколько лет', 'числительные', 'ηλικία', 'χρονών', 'ετών', 'είμαι'],
    summary: 'content/age-and-numbers/summary.md',
    explanation: 'content/age-and-numbers/explanation.md',
    related: ['numbers-0-20', 'numbers-20-100', 'present-tense-verbs'],
  },
  {
    id: 'basic-prepositions',
    title: 'Предлоги με, από, για, σε',
    greekTitle: 'Οι προθέσεις με, από, για, σε',
    category: 'Грамматика',
    description: 'Как говорить о компании, транспорте, происхождении, цели, месте и направлении.',
    order: 14,
    keywords: ['предлоги', 'с кем', 'от кого', 'для кого', 'με', 'από', 'για', 'σε', 'στον', 'στην'],
    summary: 'content/basic-prepositions/summary.md',
    explanation: 'content/basic-prepositions/explanation.md',
    related: ['noun-cases', 'definite-article', 'directions-and-movement', 'telling-time'],
  },
  {
    id: 'time-frequency-and-reason',
    title: 'Когда, почему и как часто',
    greekTitle: 'Πότε, όταν, γιατί και επιρρήματα συχνότητας',
    category: 'Грамматика',
    description: 'Как спрашивать о времени и причине и рассказывать о привычках.',
    order: 15,
    keywords: ['как часто', 'когда', 'почему', 'никогда', 'πάντα', 'κάπου κάπου', 'πρώτα', 'έπειτα', 'μετά'],
    summary: 'content/time-frequency-and-reason/summary.md',
    explanation: 'content/time-frequency-and-reason/explanation.md',
    related: ['days-and-parts-of-day', 'present-tense-verbs', 'telling-time'],
  },
  {
    id: 'telling-time',
    title: 'Как сказать, который час',
    greekTitle: 'Τι ώρα είναι;',
    category: 'Грамматика',
    description: 'Время на часах и время событий: целый час, минуты, половина и четверть.',
    order: 16,
    keywords: ['время', 'часы', 'который час', 'во сколько', 'четверть', 'παρά', 'ώρα', 'π.μ.', 'μ.μ.'],
    summary: 'content/telling-time/summary.md',
    explanation: 'content/telling-time/explanation.md',
    related: ['numbers-0-20', 'numbers-20-100', 'days-and-parts-of-day', 'time-frequency-and-reason', 'basic-prepositions'],
  },
]

export interface TheoryResource {
  title: string
  category: string
  description: string
  keywords: string[]
  to: string
}

export const theoryResources: TheoryResource[] = [
  {
    title: 'Как читать по-гречески',
    category: 'Произношение',
    description: 'Буквы и сочетания букв: приблизительное чтение по-русски.',
    keywords: ['произношение', 'чтение', 'буквы', 'транскрипция'],
    to: '/theory/reading',
  },
]

export function getTheoryTopic(id: string): TheoryTopic | undefined {
  return theoryTopics.find((topic) => topic.id === id)
}

export function validateTheoryTopics(topics: TheoryTopic[] = theoryTopics): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  for (const topic of topics) {
    if (ids.has(topic.id)) errors.push(`Повторяется идентификатор: ${topic.id}`)
    ids.add(topic.id)
    if (!topic.id || !topic.title || !topic.category || !topic.description) errors.push(`Неполные метаданные темы: ${topic.id}`)
    if (!topic.summary || !topic.explanation) errors.push(`Не заданы Markdown-файлы темы: ${topic.id}`)
  }
  for (const topic of topics) {
    for (const relatedId of topic.related) {
      if (!ids.has(relatedId)) errors.push(`Тема ${topic.id} ссылается на неизвестную тему ${relatedId}`)
    }
  }
  return errors
}
