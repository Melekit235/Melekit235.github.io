# 03. Инструменты разработчика, игры и AI

Эта глава — про проекты, которые ближе к языкам программирования, developer tooling, приложениям и ML. Они хорошо прокачивают алгоритмическое мышление, работу с состоянием и проектирование интерфейсов.

> Для каждой категории: что строите, что изучаете, какой MVP реалистичен, и несколько репрезентативных туториалов (полный список — в [оригинальном репозитории](https://github.com/codecrafters-io/build-your-own-x)).

---

## 1. Programming Language (интерпретатор / компилятор)

### Что именно строишь
Маленький язык программирования: интерпретатор, который выполняет код, или компилятор, который превращает код в байткод/ассемблер/другой язык.

### Ключевые концепции
- Лексический анализ (tokenizer/lexer).
- Парсинг (recursive descent, Pratt, grammar) и AST.
- Семантика: области видимости, окружения, замыкания.
- Вычисление выражений, управление потоком, функции.
- (Дальше) типы, garbage collection, байткод-VM, оптимизации.

### Минимальный MVP
Калькулятор-язык с переменными и функциями: умеет парсить выражения, присваивания и вызовы, выполнять их и печатать результат.

### Примерные шаги
1. Лексер: строка → токены.
2. Парсер выражений (`+ - * /`, скобки) → AST.
3. Интерпретатор AST (eval).
4. Переменные и окружение (scope).
5. Функции и условия.
6. (Дальше) REPL, строки/списки, замыкания, байткод.

### Примеры проектов
- [Build Your Own Lisp (C)](http://www.buildyourownlisp.com/) — доступный путь в язык + C.
- [Crafting Interpreters (Bob Nystrom)](https://craftinginterpreters.com/) — фундаментальная книга (tree-walk + bytecode VM).
- [Writing An Interpreter In Go](https://interpreterbook.com/) / [Writing A Compiler In Go](https://compilerbook.com/) — практичные книги.
- [Let’s Build A Simple Interpreter (Python)](https://ruslanspivak.com/lsbasi-part1/) — серия статей.
- [mal - Make a Lisp (any language)](https://github.com/kanaka/mal#mal---make-a-lisp) — проект-спецификация на многих языках.

---

## 2. Regex Engine

### Что именно строишь
Движок регулярных выражений: принимает паттерн и строку, отвечает «совпадает/не совпадает» (и опционально возвращает группы).

### Ключевые концепции
- Формальная грамматика паттернов и парсинг.
- Конечные автоматы: NFA/DFA, ε-переходы.
- Thompson’s construction (паттерн → NFA).
- Backtracking vs линейное время (почему бывают ReDoS).
- Метасимволы: литералы, `.`, `*`, `+`, `?`, `|`, `()`, классы.

### Минимальный MVP
Матчер для подмножества: литералы, `.`, `*`, конкатенация и `^$` (якоря). Этого достаточно, чтобы понять ядро.

### Примерные шаги
1. Матчинг литералов и `.`.
2. Оператор `*` (и `+`, `?`).
3. Разбиение по `|` и группы `()`.
4. Парсер паттерна в AST.
5. (Дальше) компиляция в NFA/DFA, множества символов, захват групп.

### Примеры проектов
- [A Regular Expression Matcher (C)](https://www.cs.princeton.edu/courses/archive/spr09/cos333/beautiful.html) — элегантный минимальный матчер.
- [Regular Expression Matching Can Be Simple And Fast](https://swtch.com/~rsc/regexp/regexp1.html) — обязательное объяснение NFA vs backtracking.
- [Build a Regex Engine in Less than 40 Lines of Code (JS)](https://nickdrane.com/build-your-own-regex/) — быстрый практический старт.
- [Implementing a Regular Expression Engine (JS)](https://deniskyashif.com/2019/02/17/implementing-a-regular-expression-engine/) — NFA и парсинг.
- [How to build a regex engine from scratch (Go)](https://rhaeguard.github.io/posts/regex) — пошаговый разбор.

---

## 3. Text Editor

### Что именно строишь
Текстовый редактор (обычно терминальный): отображает файл, позволяет двигать курсор, редактировать текст и сохранять изменения.

### Ключевые концепции
- Терминальный ввод/вывод: raw mode, escape-последовательности.
- Буфер текста (array of lines, gap buffer, rope — на выбор).
- Курсор, прокрутка, viewport.
- Редактирование: вставка/удаление, undo/redo.
- Поиск, подсветка синтаксиса (опционально).

### Минимальный MVP
Открыть файл, показать его на экране, перемещать курсор, редактировать символы, сохранить по клавише.

### Примерные шаги
1. Raw mode терминала и обработка клавиш.
2. Экранный вывод и очистка/перерисовка.
3. Просмотр файла (read-only viewer).
4. Курсор и прокрутка.
5. Редактирование и сохранение.
6. (Дальше) поиск, подсветка синтаксиса, undo.

### Примеры проектов
- [Build Your Own Text Editor (C, kilo)](https://viewsourcecode.org/snaptoken/kilo/) — лучший пошаговый туториал.
- [Hecto: Build your own text editor in Rust](https://philippflenker.com/hecto/) — современный аналог kilo на Rust.
- [Python Tutorial: Make Your Own Text Editor](https://www.youtube.com/watch?v=xqDonHEYPgA) — простой GUI-вариант.

---

## 4. Search Engine

### Что именно строишь
Мини-поисковик по набору документов: индексирует тексты и отвечает на запрос списком релевантных документов.

### Ключевые концепции
- Краулинг/сбор документов (или локальный корпус).
- Токенизация, нормализация, стоп-слова, стемминг (базово).
- Инвертированный индекс (term → список документов).
- Ранжирование: TF-IDF/BM25 (упрощённо).
- Сниппеты и подсветка совпадений.

### Минимальный MVP
Индексатор локальной папки `.txt`/`.md` + CLI/веб-форма поиска, которая возвращает top-N документов по запросу.

### Примерные шаги
1. Загрузить корпус документов.
2. Разбить на токены и нормализовать.
3. Построить инвертированный индекс.
4. Поиск по одному слову.
5. Ранжирование по TF-IDF и запрос из нескольких слов.
6. (Дальше) фразовый поиск, сниппеты, веб-краулер.

### Примеры проектов
- [Building a full-text search engine in 150 lines of Python code](https://bart.degoe.de/building-a-full-text-search-engine-150-lines-of-code/) — компактный TF-IDF пример.
- [Building a search engine using Redis and redis-py (Python)](http://www.dr-josiah.com/2010/07/building-search-engine-using-redis-and.html) — практический индекс.
- [How to implement a search engine (Python)](https://medium.com/analytics-vidhya/how-to-implement-a-search-engine-part-3-ranking-pages-d6f7e4ecf147) — обзорный разбор (ранжирование).

> Ссылки на ещё варианты (Go, Rust, Java) — в оригинальном каталоге build-your-own-x.

---

## 5. Game

### Что именно строишь
Небольшую игру: игровой цикл, ввод, обновление состояния, отрисовка, правила победы/поражения.

### Ключевые концепции
- Game loop (fixed timestep / variable timestep).
- Состояние игры и сущности (игрок, враги, объекты).
- Обработка ввода и событий.
- Коллизии, физика (упрощённо), таймеры.
- Рендеринг (2D/3D), ассеты, звук (опционально).

### Минимальный MVP
2D-игра с одним уровнем: игрок двигается, есть цель/препятствие, есть условие победы/проигрыша.

### Примерные шаги
1. Окно/холст и игровой цикл.
2. Спрайт/объект игрока и ввод.
3. Обновление состояния и отрисовка кадров.
4. Коллизии и правила игры.
5. Счёт, рестарт, меню.
6. (Дальше) уровни, анимации, звук, ИИ противников.

### Примеры проектов
- [Handmade Hero (C)](https://handmadehero.org/) — глубокий курс по созданию игры/движка с нуля.
- [How to Program an NES game in C](https://nesdoug.com/) — ретро-платформа, сильное понимание ограничений.
- [Code-It-Yourself! First Person Shooter (C++)](https://www.youtube.com/watch?v=xW8skO7MFYw) — наглядный 3D-проект.
- [Python: Making Games with Pygame](https://inventwithpython.com/makinggames.pdf) — доступный старт.

Совет: выберите знакомый жанр (Snake, Tetris, Breakout), чтобы фокус был на механике и архитектуре, а не на дизайне.

---

## 6. Neural Network

### Что именно строишь
Нейросеть «с нуля»: прямой проход, функция потерь, обратное распространение ошибки и обучение на небольшом датасете.

### Ключевые концепции
- Тензоры/матрицы, линейная алгебра.
- Прямой проход (forward pass) и функции активации.
- Loss function и градиентный спуск.
- Backpropagation (цепное правило).
- Численная стабильность, нормализация, инициализация.

### Минимальный MVP
Двухслойная сеть (MLP), которая учится классифицировать простой датасет (XOR, Iris, MNIST-подмножество) и показывает падение loss.

### Примерные шаги
1. Реализовать матричные операции (или использовать только базовые массивы).
2. Forward pass для одного слоя/MLP.
3. Посчитать loss.
4. Реализовать backprop и обновление весов.
5. Обучить на игрушечном датасете и проверить точность.
6. (Дальше) мини-автоград, свёрточные слои, оптимизаторы.

### Примеры проектов
- [Neural Networks: Zero to Hero (Andrej Karpathy)](https://karpathy.ai/zero-to-hero.html) — лучший путь от основ до автограда/LLM-интуиции.
- [A Neural Network in 11 lines of Python](https://iamtrask.github.io/2015/07/12/basic-python-network/) — минимальный пример backprop.
- [Machine Learning for Beginners: An Introduction to Neural Networks (Python)](https://victorzhou.com/blog/intro-to-neural-networks/) — понятное введение.
- [Optical Character Recognition using a Neural Network (C#)](https://www.codeproject.com/Articles/11285/Neural-Network-OCR) — прикладной пример.

---

## 7. Другие треки (кратко)

| Категория | Что строите | Ключевые концепции | MVP | Пример |
|---|---|---|---|---|
| Emulator / VM | Интерпретатор байткода/CPU (CHIP-8, LC-3) | Регистры, память, цикл fetch-decode-execute | CHIP-8, запускающий простую ROM | [Write your Own Virtual Machine (C)](https://justinmeiners.github.io/lc3-vm/) |
| Front-end Framework | Мини-reactive UI библиотека | Virtual DOM/diff, состояние, компоненты | Рендер списка + обновление по событию | [A DIY guide to build your own React](https://github.com/pomber/didact) |
| 3D Renderer | Растеризатор или ray tracer | Векторы, матрицы, камеры, освещение | Ray tracer со сферами и тенями | [Ray Tracing in One Weekend](https://raytracing.github.io/) |
| BitTorrent Client | Клиент для обмена файлами по протоколу | Bencode, peer protocol, куски/хеши | Скачать один торрент по .torrent файлу | [Building a BitTorrent client from the ground up in Go](https://blog.jse.li/posts/torrent/) |
| Blockchain | Цепочка блоков с простым консенсусом | Хеши, подписи, proof-of-work, p2p | Локальная цепочка с майнингом блоков | [Learn Blockchains by Building One (Python)](https://hackernoon.com/learn-blockchains-by-building-one-117428612f46) |
| Web Browser | Простой движок рендеринга | Парсинг HTML/CSS, layout, paint | Отобразить HTML с базовым CSS | [Browser Engineering (Python)](https://browser.engineering) |

---

## Как выбирать из этой главы

| Если хотите... | Берите | Почему |
|---|---|---|
| Понять языки программирования | Interpreter | Быстро даёт «вау, мой язык работает» |
| Прокачать алгоритмы/автоматы | Regex Engine | Маленький scope, глубокая теория |
| Практичный системный tooling | Text Editor | Много инженерии ввода/состояния |
| Поработать с данными/IR | Search Engine | Понятный пайплайн и измеримый результат |
| Наглядный результат | Game / 3D Renderer | Видно сразу, весело демо |
| Основы ML изнутри | Neural Network | Разбирает магию backprop |

## Чеклист

- [ ] Выбрал проект с понятным демо-результатом.
- [ ] Понимаю главный алгоритм/механизм категории.
- [ ] Ограничил MVP до 1–2 ключевых фич.
- [ ] Подготовил тест/датасет/сценарий для проверки.
