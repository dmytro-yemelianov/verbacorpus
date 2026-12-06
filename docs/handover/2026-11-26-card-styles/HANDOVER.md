# Хендовер: Verba API, картки, шрифти й UPA — оновлено 2026-12-06

Для наступного агента (Gemini / Codex). Читай цей файл повністю перед будь-якою дією.
Мова роботи з Дмитром — українська. Рішення, які змінюють продакшн (злиття, розгортання, DNS, нові репо),
— тільки після явного «так» Дмитра.

## 00. Що змінилося 5–6.12 — читай перед розділом 0

- **Шрифти рамок UPA тепер із Nasinnia, і це живе.** План `upa-archive` PR #26 виконано:
  - `upa-archive` #31: збірка сайту качає 22 шрифти з `GET /v1/fonts/{id}`, звіряє кожен з
    `data/frame-fonts.lock.json` (SHA-256) і кешує в `site/.generated/nasinnia-fonts/`.
  - Verba #37 і #38: пін `upa-release` і `actions/cache` для цих шрифтів у релізному job.
  - Живий `non.verbacorpus.org/upa/page-fonts.json` віддає 22 шрифти, у `cozette` і `cozette_full`
    baseline 12 (раніше 10). Поля `textedRevision` і `librarySha256` прибрано.
  - Холодна збірка UPA тепер потребує Nasinnia або теплого кешу.
  - Змінити шрифт рамки: правка → `pnpm fonts:pack` → імпорт і розгортання в `nasinnia` →
    `pnpm fonts:lock` → коміт (див. `upa-archive/docs/TEXTED-FONTS.md`, розділ «Where the site gets its frame fonts»).
- **Nasinnia** `main` = `7be8b6d`, Worker `f35f4dd4` (відкат — `a8716536`). Завантаження шрифту віддає
  `metrics`, `provenance` і `licenseText`.
- **Пастка релізу (виправлено).** Перше розгортання #37 двічі впало у WebKit на тесті рамки з
  `prefers-reduced-motion`. Причина: WebKit оновлює збережений `MediaQueryList` лише з наступним кадром.
  Виправлено в `upa-archive` #32 (`site/src/embroidery.ts` питає `matchMedia` на кожному тику).
- **upa-archive** #33: `data/page-fonts.json` і імпортер теж кажуть baseline 12 для Cozette. Тест lock більше
  нічого не підмінює.
- **upa-archive**, решта:
  - #29: `pnpm audit` чистий.
  - #30: раннер `raps-ci` сам стартує після перезавантаження (`@reboot` у crontab;
    `ssh raps-ci 'bash -s -- autostart 1' < scripts/ci/provision-raps-ci-runner.sh`).
  - #28 закрито: тире на картках лагодимо у Verba (`app/src/card/glyphs.ts`), окремим планом.
- **Пункт 0.3.1 нижче виконано.** Наступне за рішенням Дмитра: план для `para.verbacorpus.org/fonts` →
  оглядач Nasinnia (п. 0.3.2), далі план 4 (догфудинг). §8 UPA (ліцензія, публічність) відкладено.

## 0. Стан на 2026-11-30

Сесія 29–30.11 велася з теки `~/github/upa-archive` і зачепила три репозиторії: `upa-archive`, `verbacorpus`,
`nasinnia`. Розділи 1–3 і 5–7 нижче чинні з правками; розділ 4 — історія: стилі карток і «гачки» вже в `main`.

### 0.1 Що зроблено й живе

- **upa-archive.** Робоча тека на `main`, старі локальні гілки прибрано. CI репозиторію вперше справді працює:
  self-hosted раннер `upa-archive-ci-x64` на сервері `raps-ci` (`.github/workflows/checks.yml`, прогін ≈8,5 хв).
  Раннер запущено через `nohup`, тож після перезавантаження сервера його треба підняти:
  `ssh raps-ci 'bash -s -- start 1' < scripts/ci/provision-raps-ci-runner.sh`.
- **`upa.verbacorpus.org`** — псевдонім: 308 на `non.verbacorpus.org/upa/…` зі збереженням шляху (Verba PR #34;
  домен висить на воркері `non-verba`; правило — `app/src/shared/site-addresses.ts`). Канонічна адреса UPA
  лишається `non.verbacorpus.org/upa/`.
- **Nasinnia** `main` = `f4ca20e`, Worker `a8716536` (попередня версія для відкату — `8a342de4`):
  тег `frames` на 22 записах шрифтів рамок UPA; `cozette` → `verba-cozette-13x15`, `cozette_full` →
  `texted-cozette-13x15` (раніше обидва вели на `cozette-13x15`, пікселі якого не збігаються з жодним);
  `GET /v1/fonts/{id}` віддає `metrics`. Порівняння з продакшном: 16 487 гліфів 22 шрифтів рамок UPA, 0 відмінностей.
- **План 3** (шрифти UPA → Nasinnia): зроблено 13 із 20 кроків. Позначки в плані й §13 специфікації були
  неправдиві; виправлено (Verba PR #35, злито; конвеєр `46315651970` пройшов, сайти відповідають 200).

### 0.2 Рішення Дмитра за цю сесію

- CI `upa-archive` іде на `raps-ci`; білінг GitHub не чіпаємо.
- `upa.verbacorpus.org` має працювати — зроблено як переадресацію.
- `upa.yemelianov.dev` не робимо; рядок викреслено зі специфікації сайту UPA.
- `para.verbacorpus.org/fonts`: «напевне Nasinnia», тобто інтерфейс Nasinnia замість каталогу UPA. Рішення м'яке:
  перед роботою покажи Дмитрові, чого оглядачу Nasinnia бракує (п. 0.3.2).
- Ролик 01 для соцмереж (`editorial/social/2026-11-16-frame-01`) поки не робимо.
- У хабі `stos` тека `~/github/upa-archive` належить до напряму `rnd`.

### 0.3 Незавершене — з чого почати

1. **План «шрифти рамок із Nasinnia»** написано, чекає перегляду Дмитра: `upa-archive` PR #26, файл
   `docs/superpowers/plans/2026-11-30-frame-fonts-from-nasinnia.md`. Шість завдань у `nasinnia` та `upa-archive`:
   збірка сайту качає 22 шрифти з API Nasinnia, звіряє з lock-файлом у репозиторії та кешує на диску. Він заміняє
   завдання 5 плану 3. Не починати без «так». Дешевшу альтернативу Дмитрові ще не названо: лишити локальні
   файли як є і додати тільки перевірку збігу з Nasinnia.
2. **`para.verbacorpus.org/fonts` → інтерфейс Nasinnia** (завдання 3 плану 3) — плану немає. Зараз сторінку
   віддає UPA (`app/src/upa.ts`, `isParaToolPath`). Оглядач Nasinnia (`nasinnia/src/explorer.js`,
   <https://nasinnia.miwaniza.workers.dev/>) проти каталогу UPA (`upa-archive/site/src/fonts-client.ts`):
   - тільки англійська (`lang="en"`), без оболонки й світлої теми Verba;
   - немає фільтрів «родина / покриття української / доступність» і позначки «для редактора»;
   - не читає `?font=<id>` з адреси, а на це спираються переадресації `…/upa/fonts?font=…`
     (`app/test/site-addresses.test.ts`);
   - з інтерфейсу качається лише PNG-таблиця; BDF і OTB, які дає каталог UPA, там немає;
   - 19 перевірок у `upa-archive/e2e/verba/integration.e2e.ts` прив'язані до теперішньої сторінки.
3. **Відкладені дрібниці рев'ю Nasinnia** та всі рішення виконавця — у леджері
   `verbacorpus/.superpowers/sdd/2026-11-26-font-library-nasinnia/progress.md` (тека не в git, лежить лише на цьому Маку).
4. **Рішення власника, що блокують публічний запуск UPA**: ліцензія на оцифровані дані та публічність репозиторію
   й пакетів — `upa-archive/docs/superpowers/specs/2026-10-22-upa-verbacorpus-site-design.md`, §8.

## 1. Навіщо все це

Verba Corpus — парасолька національних корпусів: `pro` прислів'я, `contra` «Українська без табу»,
`para` шрифти Nasinnia, `non` орнаменти UPA. Мета Дмитра — **догфудинг**: власні продукти (сайт, Telegram-бот,
картки для соцмереж) беруть дані тільки через публічне API, а не через знімки/копії. Пріоритети: публікації в
соцмережі, парасолька, сайт UPA.

Документи (у цьому репо, гілка `main`):
- Спека: `docs/superpowers/specs/2026-11-25-verba-api-design.md` (§5.3 права, §6 картки, §8, §9 порядок).
- План 1 (виконано): `docs/superpowers/plans/2026-11-26-verba-api-foundation.md`.
- План 2 (виконано): `docs/superpowers/plans/2026-11-26-verba-cards.md`.
- Експлуатація: розділ «Verba API» у `docs/CORPORA-HANDOVER.md`; `gateway/README.md`.
- Журнали виконання з усіма рішеннями й відкладеними дрібницями: `ledger-plan1.md`, `ledger-plan2.md` поруч із цим файлом.

## 2. Що живе зараз

| Що | Де | Як розгортається |
|---|---|---|
| Шлюз `verba-api` | `https://api.verbacorpus.org` (+ `verba-api.miwaniza.workers.dev`), код `gateway/` | **вручну**: `cd gateway && npm ci && npx vitest run && npx wrangler deploy`; відкат `npx wrangler rollback`. Остання версія `3a644087`. |
| Verba Worker `ukr-proverbs-corpus` | verbacorpus.org, pro./contra./re./para. | **CI при пуші в `main`** (`.github/workflows/ci.yml`, разом з UPA і non.verba) |
| UPA `upa-local-preview` | non.verbacorpus.org/upa; `upa.verbacorpus.org` переадресовує сюди | CI Verba (закріплена ревізія приватного UPA). Власний CI `upa-archive` — на `raps-ci`, він нічого не розгортає |
| Nasinnia `nasinnia` | `nasinnia.miwaniza.workers.dev` | вручну з `~/github/nasinnia`: **спершу** `npm run catalog:sync` (D1 + ~335 об'єктів R2, ≈15 хв), **потім** `wrangler deploy`; навпаки нові псевдоніми дають 404. Приватний репо `dmytro-yemelianov/nasinnia`, коміти прямо в `main` |

Шлюз: `/v1/corpora`, `/v1/{corpus}/meta|items|items/{id}|random`, `/v1/items/{globalId}`, `/v1/random?seed`,
`/v1/cards/{textId}.{png,gif,json}`, `/v1/cards/random.*`, `/v1/openapi.json`, `/v1/docs`. Глобальні ID `<корпус>:<id>`.
Картки рендерить Verba (`/card/render.*`), шлюз проксить через binding `PRO` на `https://pro.verbacorpus.org/card/render.*`.
Шрифт карток за замовчуванням — бітмап `para:cozette-13x15`; через `?font=para:<id>` доступні й інші гарнітури з повною абеткою (`verba-*`, `texted-*`); рамки — 46 червоно-чорних смуг UPA
(`app/content/card-frames.json`, генерує `app/scripts/curate-card-frames.mjs`). Стібок рамки **не обмежувати** (рішення Дмитра).

## 3. Незмінні обмеження

- Cron Verba тільки `"0 6 * * *"` (новинний вимкнений). Bindings Verba: `AI`, Vectorize `proverbs-bge-m3-v2`, `NEWS_KV`, `UPA`, `FONTS`, `DIAGNOSTICS_LIMITER`, `ASSETS` — не чіпати без потреби.
- Ніяких секретів у git/доках. `editorial/` не комітити.
- Права (§5.3): `pro` CC BY 4.0; `non` і `contra` — `terms-pending` з атрибуцією («Hough, 2025 / Габданк-Рогозинський»; «Л. Ставицька, „Українська мова без табу“»); `contra` у змішаному random і картках — лише за явним запитом; шрифти `metadata-only` не віддають растрів.
- UPA: видимість GitHub, історія, DNS, реєстри пакетів — лише за рішенням Дмитра.

## 4. Історія (сесія 26.11): стилі карток + «гачок»

> Станом на 2026-11-29 код стилів і гачків уже в `origin/main` (`stairR`, `invalid_hook` є в `app/src`), тож твердження
> нижче про «локальний, незакомічений» стан застаріли. Рішення Дмитра з 4.1 чинні.

### 4.1 Рішення Дмитра (зафіксовані)
- **Гачок** (частина тексту, що чіпляє увагу) обирає **модель**, а не правило і не вручну.
- Спершу був макет — зроблено: `styles.html` (відкривається з диска; тим самим шрифтом Nasinnia і рамками UPA).
  Лишаються **8 стилів**: базовий, гачок кольором (A червоний), гачок більший (зачин дрібніше, гачок окремим рядком ×1,6),
  тінь коротка (D на пів пікселя гліфа вниз-праворуч), тінь униз, хрестик (кожен піксель гачка — стібок «х»),
  інверсія (поле D, текст папером, гачок жовтим F), маркер (гачок на червоній смузі, літери папером).
- **Прибрано** (погано): дизеринг (нечитабельно), тінь на 2 пікселі («месиво»), об'ємна тінь, обидва контури.
- **Вирівнювання** — 5 варіантів: по лівому, по центру, по правому, драбинкою вправо, драбинкою вліво.
- Розділові знаки завжди приклеєні до слова; фінальна крапка **прибирається за замовчуванням**.
- Кольори — лише палітра UPA: `A #DC143C`, `C #0047AB`, `D #0A0A0A`, `E #1E7A2E`, `F #E3C20B`, `G #D2691E`, папір `#f4f1e8`, чорнило `#232520`.
- Гарнітури: 22 шрифти рамок UPA вже є в Nasinnia й доступні карткам (див. розділ 0).

### 4.2 Дизайн-документ
Дизайн-документ створено й погоджено: `docs/superpowers/specs/2026-11-26-card-styles-and-hooks-design.md`.
У ньому зафіксовані правила валідації, стилі, параметри API та дозвіл на порожній `hook` із `hook_source: "rule"`,
коли в тексті немає жодного фрагмента, який відповідає обмеженням.

### 4.3 Pass C — **завершено для `pro`**
- Усі **488/488 батчів** (`enrich/pass_c/done/`) оброблено: 48 787 записів із `corpus.csv`.
- Використаний безкоштовний Gemini API; остаточна модель — **Gemini 3.1 Flash-Lite**. Ключ читається з macOS Keychain
  (`VerbaCorpus Pass C Gemini`) або `GEMINI_API_KEY`; секрет не зберігати в репозиторії чи логах.
- Gemini 4 Hydrogen не був обмежений квотою: квота в AI Studio була доступна, але API повертав HTTP 503 через завантаження
  сервера; одна відповідь GenerateContent мала невалідний JSON. Gemini 3.5 Flash-Lite також повернув HTTP 503.
  Gemini 2.5 Flash-Lite повернув 404 як недоступна новим користувачам. На 3.1 Flash-Lite прогін завершився.
- 1 001 невалідний hook у 277 пакетах пройшов груповий ремонт. Після ремонту — **0 порушень**; джерела: 48 647 `model`,
  140 `rule`, включно з одним порожнім hook, для якого валідного фрагмента не знайшлося.
- Дані вже злиті у `corpus.csv`, `corpus.json` та `app/public/data/proverbs.json`. Скрипт злиття:
  `enrich/merge_pass_c.py`. Перевірка цілісності підтвердила по 48 787 записів у кожному експорті, однакові поля й відсутність
  проблем аудиту. Не запускати Pass C повторно з початку; runner має відновлюватися з наявних checkpoint-ів.
- Neon і Carbon — платні API-моделі; Argon не доступний на Free tier. Для безкоштовного продовження не перемикати модель
  на них без окремого погодження витрат. Квоти на скриншоті Дмитра: Gemini 3.1 Flash Lite — 15 RPM / 500 RPD,
  Hydrogen — 5 RPM / 20 RPD, Flash Lite 3.5 — 15 RPM / 500 RPD.
- `contra` в цьому Pass C **не збагачувався**.

### 4.4 Реалізація стилів карток і API — **код готовий, реліз не робився**
- Verba `app/src/card/`: 8 стилів (`base`, `color`, `big`, `shadowS`, `shadowD`, `stitch`, `invert`, `marker`),
  5 вирівнювань (`left`, `center`, `right`, `stairR`, `stairL`), `hook=auto|none|<рядок>`, перевірка `invalid_hook`,
  нерозривне `\u00A0—` і приховування фінальної крапки.
- Gateway: `style`, `align`, `hook` прокидаються до Verba; для випадкових карток стиль та вирівнювання детерміновані за
  `seed`; OpenAPI оновлено.
- Раніше прогнані результати: Verba `card-render.test.ts` — 48/48; gateway — 103/103 локальних, 8 live-тестів пропущено.
  **У цій сесії після завершення злиття не запускати тестовий набір автоматично**; окремо перевірити його перед наступним
  релізним кроком, якщо Дмитро попросить.
- Зразки карток: `/Users/dmytro/.gemini/antigravity-cli/brain/2c49ae0c-9337-4089-a85c-a3650f2bfeca/`
  (`sample-color-left.png`, `sample-big-center.png`, `sample-shadowS-left.png`, `sample-stitch-stairR.png`,
  `sample-invert-center.png`, `sample-marker-right.png`; `card-samples.md` у тій самій теці).
- Код і дані поки локальні/незакомічені. **Не робити push, PR, merge чи deploy без окремого явного рішення Дмитра.**

### 4.5 Наступні кроки
1. Продовжити з локального стану; не повторювати вже завершений Pass C.
2. Якщо Дмитро попросить іти до релізу — переглянути diff та свіжі результати тестів для `app/` і `gateway/`, після чого
   підготувати конкретний PR/деплой-крок. Gateway розгортається вручну, Verba — через CI.
3. План 3 виконано на 13 із 20 кроків — що лишилось, див. п. 0.3. План 4 (сайт та бот читають прислів'я через шлюз
   замість локальних JSON snapshot-ів) не має документа.

## 5. Відомі проблеми й відкладене

- Нестабільні тести CI (перезапуск проходив): WebKit-тест рамки з reduced motion в UPA (`e2e/verba/integration.e2e.ts:232`).
  `app/test/corpus-loading.test.ts` полагоджено (ледачий імпорт contra + 20 с), але стежити.
- Бот: помилка `editMessageMedia` (напр. «not modified», 429) запускає запасний шлях → можливий дубль повідомлення.
  Inline-мініатюри (`thumb_url`) без запасного шляху.
- Якщо одночасно впали Nasinnia і запасний рендер PT Serif — картка 500.
- Seed-кеш шлюзу (Cache API) тримає seeded `random` добу — після зміни рендера старі seed'и показують старе.
- Описані вище код та збагачені експорти ще не пройшли окремий релізний цикл; статус публікації не змінювався.
- Повний список дрібниць — у `ledger-plan1.md` / `ledger-plan2.md` (рядки «minor (deferred)» і «Parked»).

## 6. Пастки середовища (Мак Дмитра)

- Локальний DNS може кешувати NXDOMAIN для `api.verbacorpus.org` → `curl --resolve api.verbacorpus.org:443:104.21.88.29 …`
  (у zsh масив аргументів не розбивається — писати такі виклики в bash-скрипт).
- `ls` — аліас без виводу в non-tty → `/bin/ls`.
- GitHub: `gh auth switch -u dmytro-yemelianov` перед `gh` для цього репо.
- Vitest (pool-workers) не стартує, коли накопичились старі `workerd` — вбивати лише свої зависші процеси.
- `npm run build` в `app/` переписує `app/public/chrome.js` — не комітити цей шум.
- Хаб `stos` (MCP): журнал у `.stos/journal.md`, `.stos/` у git exclude.
- GitHub-hosted раннери заблоковані білінгом: запуск, що падає за 2–3 с без жодного кроку з текстом про «payments
  have failed», — не помилка коду. `upa-archive` тому йде на `raps-ci` (`ssh raps-ci`, користувач `runner`, без sudo).
- У `gh` кілька акаунтів, і активний можуть перемкнути інші сесії. Замість `gh auth switch` передавай токен на
  команду: `GH_TOKEN=$(gh auth token --user dmytro-yemelianov) gh …`; для `git push` по https —
  `git -c credential.helper= -c credential.helper='!gh auth git-credential' push …`.
- `nasinnia`: коміт блокується, якщо в ньому немає зміни `docs/development-journal.md` (запис у «Commit log» і,
  якщо є рішення, рядок `D-0xx`).
- Відповіді Nasinnia `/v1/fonts/{id}` ідуть з `immutable` на рік, а шлюз кешує елементи на краю до 4 год:
  після зміни псевдоніма перевіряй `curl`-ом напряму в Nasinnia, не через шлюз і не в браузері.
- Після появи нового піддомену локальний резолвер ще довго віддає NXDOMAIN: перевіряй через
  `curl --doh-url https://cloudflare-dns.com/dns-query …`.
- Playwright у `upa-archive` локально не має свого Chromium: для разового знімка — `pnpm exec playwright screenshot --channel chrome …`.
- Злиття в `main` Verba завжди запускає повний конвеєр розгортання, навіть для змін лише в документах.

## 7. Вміст цієї теки та інструменти Pass C

| Файл | Що |
|---|---|
| `docs/superpowers/specs/2026-11-26-card-styles-and-hooks-design.md` | погоджена специфікація Pass C та стилів карток |
| `enrich/pass_c.py`, `enrich/pass_c_gemini_api.py` | resumable runner і Gemini API transport |
| `enrich/pass_c/` | збережені batch checkpoints і ремонти; не видаляти для повторного запуску |
| `enrich/merge_pass_c.py` | злиття hook-полів у три corpus exports |
| `styles.html`, `hooks-compare.html`, `frames-preview.html` | макети й порівняння попередніх експериментів |
| `ledger-plan1.md`, `ledger-plan2.md` | журнали реалізації планів Verba API та карток |
| `../../superpowers/plans/2026-11-26-font-library-nasinnia.md` | план 3 з правдивими позначками й розділом «Стан на 2026-11-29» |
| `~/github/upa-archive/docs/superpowers/plans/2026-11-30-frame-fonts-from-nasinnia.md` | план «шрифти рамок із Nasinnia» (гілка `docs/plan-frame-fonts-from-nasinnia`, PR #26) |
| `~/github/upa-archive/.stos/journal.md` | щоденник сесії 29–30.11 з номерами прогонів і версій |

Оновлення цього файла від 2026-11-30 не закомічено (робоча тека Verba на `main`, інших змін немає). Запис нижче — із сесії 26.11:

`docs/handover/` та поточні зміни репозиторію ще не закомічені. `.stos/` уже додано до `.git/info/exclude`;
`.gitignore` не змінювати. У цій сесії MCP/CLI `stos` не був доступний, тож `whereami` і вхідну скриньку перевірити
не вдалося; `.stos/journal.md` оновлено вручну.
