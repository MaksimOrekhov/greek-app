# Study 2.4A — дизайн-система и карточки

База изменений `d5d51b172dde311a60baeefa112532c70883831b`. В [UI/UX-аудите](ui-ux-audit.md) описаны 10 подтверждённых дефектов со снимками и шагами воспроизведения. Исправлены UX-01–UX-05 и UX-10. UX-06–UX-07 отнесены к Study 2.4B, UX-08–UX-09 к Study 2.4C. Study 2.4D включает сквозную проверку переходов между мигрированными экранами. [Дорожная карта](study-roadmap.md)

## Оболочка и ежедневное занятие

- Визуальная основа восстановлена по исходному `main`. Вернулись тёплый фон, логотип λέξη. с точкой, белый активный пункт меню, декоративные α и ω, компактная белая поверхность занятия и светлые стороны карточки с тонкими окружностями. «В контексте» снова использует цитату и отдельные карточки примеров. Мобильное меню, Lucide и поведение общих компонентов сохранены.
- В верхней навигации на широком экране шесть разделов. На узком экране доступны «Карточки», «Словарь», «Темы», «Теория» и «Ещё». «Ещё» открывает глаголы, тренажёры и правила чтения. Группы подсвечиваются на вложенных маршрутах. Нижний отступ страницы включает высоту навигации и safe area.
- При увеличении текста шапка переносит кнопку аккаунта на следующую строку при нехватке места. Нижняя навигация переносит кнопки целиком. Измеренная высота панели задаёт нижний отступ страницы и прокрутки.
- Панель аккаунта использует состояние браузера и существующие признаки доступности учебного профиля, синхронизации и ожидания. Успешная надпись появляется после подтверждения прогресса при загруженном профиле и отсутствии активных сообщений о незавершённой синхронизации. Кнопка и окно поддерживают управление с клавиатуры.
- План показывает две цели и размер очереди. Карточка оставляет место для длинных слов и переводов, меню и озвучивания. Оценки используют те же четыре подписи и вычисленные интервалы. Настройки обучения и частоты используют один Dialog/Sheet. Свободная практика и словарь получают обновление общих компонентов при сохранении своих сценариев.
- Переворот карточки анимирован в обе стороны. Высота определяется обеими сторонами, поэтому длинный перевод помещается и во время переворота. При `prefers-reduced-motion: reduce` сторона меняется сразу.
- Режимы «Сегодня», «Повторить» и «Новые» используют Lucide CalendarDays, RefreshCw и Plus. При узкой строке иконки располагаются над подписями. Когда увеличенному тексту требуется больше места, сегменты выстраиваются в столбец.
- «Закрепить слова · N» запускает существующую очередь повторных попыток. Название учитывает все слова, уже оценённые сегодня и снова доступные. Незавершённая порция записывается в том же локальном объекте порции с привязкой к аккаунту, теме и дню. При возвращении состав перепроверяется, а карточка открывается с лицевой стороны. Существующие записи порций читаются без миграции. Счётчик обновляется существующим 30-секундным таймером и при возвращении к вкладке. Повторная оценка записывается в журнал с видом `retry`.
- Панель «Закрепление слов» заменяет основные режимы повторной порции. Она показывает позицию курсора, индикатор и пояснение о дневном лимите. «Вернуться к основному плану» восстанавливает сохранённую порцию как во время закрепления, так и после его завершения. Если закрепление запущено с экрана плана, действие возвращает на этот экран.

## Компоненты и версии

`Button`, `Card`, `Badge`, `Input`, `Switch`, `ResponsiveDialog` для Dialog/Sheet, `ToggleGroup`, `Progress`, `Alert` и `Skeleton`. Уведомление с отменой входит в сценарий исключения слова. Токены, варианты и правила добавления компонентов описаны в [дизайн-системе](design-system.md).

| Зависимость | Версия |
| --- | --- |
| Реестр shadcn-vue, проверка конфигурации CLI | New York v4, CLI 2.9.0 |
| Reka UI | 2.11.0 |
| Tailwind CSS и плагин Vite | 4.3.5 |
| Lucide Vue | `@lucide/vue` 1.84.0 |
| DM Sans, Manrope и Noto Sans Variable | 5.3.0 |
| VueUse, уже используемый Reka UI | 14.4.0 |
| CVA, clsx, tailwind-merge | 0.7.1, 2.1.1, 3.6.0 |

## Сравнение скриншотов

Снимки восстановления хранятся локально в `artifacts/screenshots/study-2-4a-original/`. Для сравнения `main` и обновлённого PR использована одна гостевая порция с карточкой `περιμένω` и одинаковым состоянием раскрытия. Снимки закрепления и нового мобильного меню сделаны в обновлённом PR, где доступны эти сценарии.

Проверены восемь ширин от 320 до 1440 px, длинные карточки, текст 200% и короткие окна. На тех же ширинах проверены словарь, темы, теория, глаголы и тренажёры. Chromium подтвердил отрисовку латиницы DM Sans, кириллицы Manrope и греческих букв с ударениями Noto Sans из локальных файлов. Нижний отступ проверен с имитацией safe area 26 px. Проверка проведена в Chromium с эмуляцией мобильных размеров. Safari и реальные устройства отдельно не проверялись.

Ниже находится архив исходного аудита и исправлений перед восстановлением стилистики.

| Состояние | До | После |
| --- | --- | --- |
| Карточка и режимы, 320 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/cards-320.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/cards-320.png) · [Текст 200%](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/cards-text-200-320.png) |
| Карточка и план, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/cards-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/cards-390.png) |
| Карточка и план, 1440 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/cards-1440.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/cards-1440.png) |
| Обратная сторона и оценки, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/card-back-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/card-back-390.png) |
| Длинный перевод, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/card-long-translation-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/card-long-translation-390.png) |
| Настройки, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/study-settings-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/study-settings-390.png) |
| Частота слова, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/word-frequency-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/word-frequency-390.png) |
| Повторные попытки, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/retry-ready-390.png) | [Действие](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/retry-ready-390.png) · [Возврат](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/retry-active-390.png) |
| Активное закрепление, 320 и 1440 px | | [320 px](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/retry-active-320.png) · [1440 px](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/retry-active-1440.png) |
| Гостевой аккаунт, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/account-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/account-390.png) |
| Ожидание синхронизации, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/account-pending-390.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/account-pending-390.png) |
| Завершение тематической порции, 1440 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/complete-1440.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/complete-1440.png) |
| Мобильная навигация, 390 px | [До](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/before/cards-390.png) | [Все разделы](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/mobile-more-390.png) |
| Шапка и нижняя навигация, 320 px и текст 200% | [До](https://github.com/MaksimOrekhov/greek-app/blob/56c9edfedebadde57ad3f510afd97ed18d8b73aa/docs/study-2-4a-screenshots/after/cards-text-200-320.png) | [После](https://github.com/MaksimOrekhov/greek-app/blob/c55884acd654e0f8dd5d8107cf81c7faab73c368/docs/study-2-4a-screenshots/after/shell-text-200-320.png) |

## Проверки

- `npm test` — 234 теста. `npm run build` и `git diff --check` прошли.
- Браузерные наборы — 13 тестов. Проверены сохранение журнала, данных SRS и первых знакомств при входе и выходе из режима закрепления, повторное открытие после reload, отдельные общая и тематическая порции, счётчик на границе 10 минут, оценки и действия при изменении состава темы из второй вкладки.
- Размеры 320, 360, 375, 390, 430, 768, 1024 и 1440 CSS px. При размере текста 100% и 200% проверены целостность подписей по прямоугольникам текста, высота сегментов, длинная греческая фраза и длинный русский перевод, четыре оценки над нижней навигацией, позиция закрепления, завершение и возврат к приостановленной порции. Дополнительно проверены фокус в окнах, Escape, клавиатурный выбор языка, укороченный viewport до 445 px и блокировка шрифтовых запросов.
- Дополнительные регрессии проверяют границы логотипа и кнопки аккаунта, перенос целых пунктов при 200%, сброс нижнего отступа на десктопе и реальное промежуточное положение вращающейся карточки. На 320 и 708 px проверены высота обеих сторон и длинный перевод. Отдельно проверено мгновенное переключение при сокращённом движении.
- Chromium с эмуляцией iPhone и Pixel использовался для мобильных проверок. Safari iOS, Chrome Android на устройстве, экранная клавиатура и физические safe area остались без проверки на реальных устройствах.
- Браузерный сценарий с перехватом ответов Supabase покрывает вход, загрузку, сохранение, ожидание, офлайн, ошибку и смену тестовых аккаунтов. Голосовое воспроизведение инициировано браузером. Качество устройств, голосов и доставки реальной почты требует отдельной проверки.

Для воспроизведения браузерных наборов используйте Node 22 и доступный через `NODE_PATH` пакет `playwright-core`. По умолчанию используется установленный Chrome. `STUDY_CHROME_PATH` позволяет указать другой путь к браузеру. Для сохранения снимков укажите `STUDY_SCREENSHOTS_DIR=artifacts/screenshots`. В `artifacts/browser-tests/` и `artifacts/reports/` можно хранить временные результаты и отчёты.

```bash
STUDY_SCREENSHOTS_DIR=artifacts/screenshots node --experimental-strip-types --test --test-concurrency=1 tests/browser/study-2-3.test.mts tests/browser/study-2-4a.test.mts
```

```sh
node --experimental-strip-types --test --test-concurrency=1 tests/browser/study-2-3.test.mts tests/browser/study-2-4a.test.mts
```

## Production-сборка

Суммы файлов `dist/assets` при настроенном клиенте Supabase, десятичные kB. Gzip рассчитан для каждого файла отдельно. Числа по всем файлам включают ленивые страницы.

| Файлы | До, kB | После, kB | Gzip до → после, kB |
| --- | ---: | ---: | ---: |
| JS, все чанки | 1620,5 | 1693,2 | 450,4 → 476,8 |
| JS, чанк index | 511,9 | 537,5 | 130,0 → 137,5 |
| CSS, все чанки | 121,6 | 137,8 | 29,2 → 33,8 |
| CSS, чанк index | 42,1 | 46,8 | 9,0 → 10,5 |

В начальный чанк вошли общая навигация, диалог Reka UI, система вариантов кнопок и используемые иконки. Четыре локальных файла WOFF2 занимают 88,4 kB суммарно, браузер выбирает подмножества по символам. Vite сохраняет предупреждение о чанке больше 500 kB. Ленивые маршруты и базовый путь `/greek-app/` сохранены. Следующие этапы покрывают миграцию соседних экранов и обзор чанков после неё.
