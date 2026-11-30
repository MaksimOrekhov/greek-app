// Independent review keys organised by the form and meaning each prompt requires.
// These strings are maintained separately from the exercise bank and its option IDs.
export const p73GapKeys = {
  'present-tense-actions': `
speak-we|μιλάμε
speak-i|μιλάω
speak-you|μιλάς
speak-they|μιλάνε
speak-not|μιλάτε
hungry-i|πεινάω
hungry-singular|πεινάς
hungry-children|πεινάνε
hungry-group|πεινάτε
thirsty-you|διψάς
thirsty-we|διψάμε
thirsty-not|διψάει
love-one|αγαπάει
love-grandma|αγαπάω
love-music|αγαπάνε
stop-bus|σταματάει
stop-we|σταματάμε
sing-one|τραγουδάει
sing-they|τραγουδάνε
study-i|μελετάω
study-you|μελετάτε
pass-bus|περνάει
pass-we|περνάμε
ask-you|ρωτάς
ask-class|ρωτάνε
go-we|Πάμε
go-friends|πηγαίνουν
go-vocative|πας
neither-drinks|ούτε
neither-wait|περιμένω`,
  'directions-and-movement': `
right-first|δεξιά
left-town|αριστερά
straight-square|ευθεία
inside-rain|μέσα
outside-children|έξω
near-stop|κοντά
far-museum|μακριά
opposite-school|απέναντι
at-corner|γωνία
two-blocks|παρακάτω
upstairs|ανεβαίνω
downstairs|κατεβαίνω
enter|μπαίνουμε
leave|βγαίνουμε
take-bus|με το λεωφορείο
on-foot|με τα πόδια
turn|στρίβετε
pass-theatre|περνάει
sequence|αριστερά
past-square|μετά
meet-outside|έξω
inside-home|μέσα
up-home|επάνω
off-bus|κατεβαίνουμε`,
  'days-and-parts-of-day': `
monday|Τη Δευτέρα
tuesday|Την Τρίτη
wednesday|Την Τετάρτη
thursday|Την Πέμπτη
friday|Την Παρασκευή
saturday|Το Σάββατο
sunday|Την Κυριακή
morning|Το πρωί
noon|Το μεσημέρι
afternoon|Το απόγευμα
evening|Το βράδυ
every-monday|Δευτέρα
every-saturday|Σάββατο
every-evening|βράδυ
every-afternoon|απόγευμα
article-monday|Τη
article-friday|Την
article-noon|Το
article-evening|Το
answer-weekend|Το σαββατοκύριακο
answer-morning|Αύριο το πρωί
combined-thursday|το βράδυ
combined-tuesday|Την Τρίτη
every-sunday|Κάθε`,
  'age-and-numbers': `
ask-friend|είσαι
ask-daughter|είναι
ask-parents|είναι
i-thirty|είμαι
he-six|είναι
we-twenty|είμαστε
you-forty|είστε
one-21|ενός
three-23|τριών
four-24|τεσσάρων
one-41|ενός
three-43|τριών
four-34|τεσσάρων
age-not-where|Πόσων χρονών
age-not-time|Πόσων χρονών
dialogue-twenty-one|Είμαι
twins|είμαστε
same-age|είναι
older-count|εβδομήντα
age-child|εννιά`,
  'object-pronouns': `
p73-see-reply|σε
p73-call-reply|σε
p73-name|Με
p73-wait|Σε
p73-understand|με
p73-see-not|σε
p73-hear-short|Μ’
p73-love-short|Σ’
p73-thanks|Σε
p73-speaker-understands|με
p73-who-sees|τη
p73-find-key|το`,
} as const

// Different spellings of one possible answer must never compete in T3.
export const equivalentAnswers = [
  ['μιλάω', 'μιλώ'], ['μιλάει', 'μιλά'], ['μιλάμε', 'μιλούμε'], ['μιλάν', 'μιλάνε', 'μιλούν', 'μιλούνε'],
  ['πεινάω', 'πεινώ'], ['πεινάει', 'πεινά'], ['πεινάν', 'πεινάνε', 'πεινούν'],
  ['διψάω', 'διψώ'], ['διψάει', 'διψά'], ['διψάμε', 'διψούμε'],
  ['αγαπάω', 'αγαπώ'], ['αγαπάει', 'αγαπά'], ['αγαπάνε', 'αγαπάν', 'αγαπούν'],
  ['σταματάει', 'σταματά'], ['τραγουδάει', 'τραγουδά'], ['τραγουδάνε', 'τραγουδάν', 'τραγουδούν'],
  ['μελετάω', 'μελετώ'], ['περνάει', 'περνά'], ['ρωτάει', 'ρωτά'], ['ρωτάνε', 'ρωτούν'],
  ['πάμε', 'πηγαίνουμε'], ['πας', 'πηγαίνεις'], ['πάει', 'πηγαίνει'],
  ['πάνε', 'παν', 'πηγαίνουν'], ['είστε', 'είσαστε'],
  ['επάνω', 'πάνω'], ['με', 'μ’', "μ'"], ['σε', 'σ’', "σ'"], ['τη', 'την'],
  ['πόσων χρονών', 'πόσο χρονών'],
] as const

// Full completions for contexts where the position or scope of the blank matters.
export const contextualCompletions: Readonly<Record<string, string>> = {
  'present-tense-actions-neither-drinks': 'Δεν πίνουμε ούτε καφέ ούτε τσάι.',
  'present-tense-actions-go-vocative': 'Κώστα, πού πας τώρα;',
  'directions-and-movement-opposite-school': 'Η τράπεζα είναι απέναντι από το σχολείο.',
  'directions-and-movement-past-square': 'Στρίβετε δεξιά μετά την πλατεία.',
  'days-and-parts-of-day-article-monday': 'Πότε δουλεύεις; — Τη Δευτέρα.',
  'days-and-parts-of-day-article-friday': 'Πότε πάμε στο θέατρο; — Την Παρασκευή.',
  'days-and-parts-of-day-every-monday': 'Κάθε Δευτέρα δουλεύω εδώ.',
  'age-and-numbers-one-21': 'Η Ελένη είναι είκοσι ενός χρονών.',
  'age-and-numbers-three-43': 'Ο πατέρας μου είναι σαράντα τριών χρονών.',
  'age-and-numbers-four-34': 'Η αδελφή μου είναι τριάντα τεσσάρων χρονών.',
  'object-pronouns-p73-see-reply': 'Με βλέπεις; — Ναι, σε βλέπω.',
  'object-pronouns-p73-hear-short': 'Μ’ ακούς τώρα;',
  'object-pronouns-p73-love-short': 'Σ’ αγαπάω πολύ.',
}

// Landmark, tense, person, and age contrasts most vulnerable to losing context.
export const p73PairReference = [
  ['present-tense-actions-speak-greek', 'Я говорю по-гречески.', 'Μιλάω ελληνικά.'],
  ['present-tense-actions-call-nikos', 'Никос, подойди!', 'Έλα, Νίκο!'],
  ['present-tense-actions-no-coffee-or-juice', 'Он не пьёт ни кофе, ни сок.', 'Δεν πίνει ούτε καφέ ούτε χυμό.'],
  ['directions-and-movement-left-school', 'После школы поверните налево.', 'Μετά το σχολείο στρίβετε αριστερά.'],
  ['directions-and-movement-opposite-theatre', 'Почта напротив театра.', 'Το ταχυδρομείο είναι απέναντι από το θέατρο.'],
  ['directions-and-movement-off-bus', 'Мы выходим из автобуса на остановке после музея.', 'Κατεβαίνουμε από το λεωφορείο στη στάση μετά το μουσείο.'],
  ['days-and-parts-of-day-study-monday', 'В понедельник у меня урок.', 'Τη Δευτέρα έχω μάθημα.'],
  ['days-and-parts-of-day-noon-lunch', 'Мы едим дома в полдень.', 'Το μεσημέρι τρώμε στο σπίτι.'],
  ['days-and-parts-of-day-every-sunday', 'Мы играем в нарды каждое воскресенье.', 'Παίζουμε τάβλι κάθε Κυριακή.'],
  ['age-and-numbers-ask-son', 'Сколько лет твоему сыну?', 'Πόσων χρονών είναι ο γιος σου;'],
  ['age-and-numbers-father-41', 'Моему папе сорок один год.', 'Ο πατέρας μου είναι σαράντα ενός χρονών.'],
  ['age-and-numbers-sister-34', 'Моей сестре тридцать четыре года.', 'Η αδελφή μου είναι τριάντα τεσσάρων χρονών.'],
  ['object-pronouns-p73-hear', 'Ты меня слышишь?', 'Μ’ ακούς;'],
  ['object-pronouns-p73-understand-reply', 'Ты меня понимаешь? — Да, я тебя понимаю.', 'Με καταλαβαίνεις; — Ναι, σε καταλαβαίνω.'],
] as const

// Reviewed fact and form anchors for the other T1 pairs.
export const p73PairAnchors = {
  'present-tense-actions': `
speak-english|Ваш сын|Ο γιος σας μιλάει αγγλικά
thirst|хочешь пить|Διψάς
hunger|хотите есть|Πεινάτε
love-music|Мы любим музыку|Αγαπάμε τη μουσική
sing-together|Они поют вместе|Τραγουδάνε μαζί
bus-stop|у театра|σταματάει στο θέατρο
bus-square|мимо площади|περνάει από την πλατεία
study-greek|занимается греческим дома|μελετάει ελληνικά στο σπίτι
ask-driver|спрашиваю водителя|Ρωτάω τον οδηγό
go-theatre|Пойдём в театр|Πάμε στο θέατρο
go-museum|Они идут в музей|Πηγαίνουν στο μουσείο
no-thirst|Я не хочу пить|Δεν διψάω
stop-here|мы останавливаемся|σταματάμε`,
  'directions-and-movement': `
right-bank|У банка поверните направо|Στην τράπεζα στρίβετε δεξιά
straight|прямо до площади|ευθεία μέχρι την πλατεία
near-station|Аптека рядом с остановкой|Το φαρμακείο είναι κοντά στη στάση
far-centre|Гостиница далеко от центра|Το ξενοδοχείο είναι μακριά από το κέντρο
blocks|на два квартала дальше|δύο τετράγωνα παρακάτω
upstairs|Моя комната наверху|Το δωμάτιό μου είναι επάνω
downstairs|Элени ждёт внизу|Η Ελένη περιμένει κάτω
inside|Заходи, на улице холодно|Έλα μέσα, κάνει κρύο έξω
outside|снаружи у школы|έξω από το σχολείο
enter-hotel|входим в гостиницу|Μπαίνουμε στο ξενοδοχείο
leave-house|выхожу из дома|Βγαίνω από το σπίτι
up-floor|поднимаемся на второй этаж|Ανεβαίνουμε στον δεύτερο όροφο
by-foot|в центр пешком|στο κέντρο με τα πόδια`,
  'days-and-parts-of-day': `
monday|понедельник|η Δευτέρα
tuesday|вторник|η Τρίτη
wednesday|среда|η Τετάρτη
thursday|четверг|η Πέμπτη
friday|пятница|η Παρασκευή
saturday|суббота|το Σάββατο
sunday|воскресенье|η Κυριακή
visit-thursday|В четверг мы идём в театр|Την Πέμπτη πάμε στο θέατρο
morning-coffee|Утром я пью кофе|Το πρωί πίνω καφέ
afternoon-study|После полудня я занимаюсь греческим|Το απόγευμα μελετάω ελληνικά
evening|Вечером я смотрю телевизор|Το βράδυ βλέπω τηλεόραση
weekend|На выходных мы едем к морю|Το σαββατοκύριακο πάμε στη θάλασσα
tomorrow|Завтра утром я работаю|Αύριο το πρωί δουλεύω`,
  'age-and-numbers': `
ask-friend|тебе лет|Πόσων χρονών είσαι
ask-polite|вам лет|Πόσων χρονών είστε
ask-mother|твоей маме|η μητέρα σου
i-21|Мне двадцать один|Είμαι είκοσι ενός χρονών
i-23|Мне двадцать три|Είμαι είκοσι τριών χρονών
i-24|Мне двадцать четыре|Είμαι είκοσι τεσσάρων χρονών
we-20|Нам по двадцать лет|Είμαστε είκοσι χρονών
kid-6|Моей дочери шесть|Η κόρη μου είναι έξι
uncle-43|Моему дяде сорок три|Ο θείος μου είναι σαράντα τριών
they-18|Их дочерям по восемнадцать|Οι κόρες τους είναι δεκαοκτώ
you-30|Тебе тридцать лет|Είσαι τριάντα χρονών
grandma-70|Моей бабушке семьдесят|Η γιαγιά μου είναι εβδομήντα
grandpa-80|Моему дедушке восемьдесят|Ο παππούς μου είναι ογδόντα`,
  'object-pronouns': `
p73-name|Меня зовут Петрос|Με λένε Πέτρο
p73-wait-station|жду тебя на остановке|Σε περιμένω στη στάση
p73-love|тебя очень люблю|Σ’ αγαπάω πολύ
p73-thank|Спасибо тебе за подарок|Σε ευχαριστώ για το δώρο
p73-see-not|тебя отсюда не вижу|Δε σε βλέπω από εδώ
p73-need|Анна, ты меня ждёшь|Άννα, με περιμένεις`,
} as const
