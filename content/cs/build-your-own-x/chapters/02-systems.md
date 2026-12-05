# 02. Системные проекты

Эта глава покрывает проекты, которые объясняют, как устроены ОС, оболочки, контейнеры, сеть, хранилища и веб-инфраструктура. Они дают сильную базу по системному мышлению: процессы, файлы, сокеты, изоляция, формат данных на диске.

> Для каждой категории: что строите, что изучаете, какой MVP реалистичен, и несколько репрезентативных туториалов (полный список — в [оригинальном репозитории](https://github.com/codecrafters-io/build-your-own-x)).

---

## 1. Operating System (ОС)

### Что именно строишь
Упрощённую операционную систему: загрузчик, который передаёт управление ядру, и маленькое ядро, умеющее выводить текст, обрабатывать прерывания и (опционально) переключать задачи.

### Ключевые концепции
- Boot process: BIOS/UEFI, boot sector, переход в protected/long mode.
- Прерывания и таблицы (IDT/GDT), взаимодействие с железом.
- Управление памятью: физическая/виртуальная память, paging.
- Контекст переключения задач, планировщик (на продвинутом этапе).
- Драйверы устройств (клавиатура, экран, диск) в минимальном виде.

### Минимальный MVP
Загрузчик + kernel, который печатает сообщение на экран и обрабатывает ввод с клавиатуры (или таймерное прерывание). Этого уже достаточно, чтобы понять путь от включения питания до работающего кода.

### Примерные шаги
1. Boot sector, который печатает символ/строку.
2. Переход из 16-bit real mode в 32-bit protected mode.
3. Маленькое kernel на C: вывод на VGA/serial.
4. Обработка прерываний (таймер/клавиатура).
5. (Дальше) paging, простая многозадачность, syscall.

### Примеры проектов
- [Writing a Tiny x86 Bootloader (Assembly)](http://joebergeron.io/posts/post_two.html) — короткий вход в boot.
- [The little book about OS development (C)](https://littleosbook.github.io/) — пошаговая маленькая ОС.
- [Operating Systems: From 0 to 1 (C)](https://tuhdo.github.io/os01/) — от железа до базовой ОС.
- [Writing an OS in Rust](https://os.phil-opp.com/) — современный и подробный трек на Rust.
- [Baking Pi – Operating Systems Development (Assembly)](http://www.cl.cam.ac.uk/projects/raspberrypi/tutorials/os/index.html) — OS для Raspberry Pi.

---

## 2. Shell

### Что именно строишь
Командную оболочку: цикл «прочитать команду → разобрать → запустить программу → показать результат». Это мини-интерфейс к возможностям ОС.

### Ключевые концепции
- Процессы: `fork`, `exec`, `wait`, коды возврата.
- Файловые дескрипторы, перенаправления (`>`, `<`), пайпы (`|`).
- Сигналы (Ctrl+C, SIGCHLD), управление foreground/background.
- Парсинг командной строки, кавычки, переменные окружения.
- Встроенные команды (`cd`, `exit`, `export`).

### Минимальный MVP
REPL, который читает строку, разбивает на аргументы и запускает внешнюю программу через `fork/exec` (или аналог в вашей ОС). Поддержка `cd` и `exit`.

### Примерные шаги
1. Цикл чтения строки и вывода prompt.
2. Токенизация аргументов.
3. Запуск внешней команды (`fork` + `execvp` + `waitpid`).
4. Встроенные команды (`cd`, `exit`).
5. Пайпы и редиректы.
6. (Дальше) история, job control, кавычки.

### Примеры проектов
- [Tutorial - Write a Shell in C](https://brennan.io/2015/01/16/write-a-shell-in-c/) — классический короткий старт.
- [Build Your Own Shell (C)](https://github.com/tokenrove/build-your-own-shell) — пошаговый workshop.
- [Writing a UNIX Shell (C)](https://indradhanush.github.io/blog/writing-a-unix-shell-part-1/) — серия статей.
- [Build Your Own Shell using Rust](https://www.joshmcguigan.com/blog/build-your-own-shell-rust/) — вариант на Rust.

---

## 3. Docker (контейнеры)

### Что именно строишь
Упрощённый контейнерный рантайм: программу, которая запускает процесс в изолированном окружении с отдельной файловой системой и ограничениями ресурсов.

### Ключевые концепции
- Linux namespaces (pid, mount, uts, net, user) — что именно изолируем.
- `chroot`/pivot_root и образ файловой системы.
- cgroups — лимиты CPU/памяти.
- Слои образа/overlay (на продвинутом этапе).
- Сетевые виртуальные интерфейсы (bridge, veth) — упрощённо.

### Минимальный MVP
Запуск команды в новом PID/UTS/mount namespace с отдельным rootfs (chroot). Без образов и сети — но с реальной изоляцией процесса.

### Примерные шаги
1. Запустить дочерний процесс с `clone()`/`unshare()` и новыми namespaces.
2. Сменить hostname внутри контейнера.
3. Сделать `chroot`/`pivot_root` в подготовленную директорию.
4. Смонтировать `/proc`.
5. (Дальше) cgroups, простая сеть, упаковка образа.

### Примеры проектов
- [Linux containers in 500 lines of code (C)](https://blog.lizzie.io/linux-containers-in-500-loc.html) — компактное и понятное объяснение.
- [Building a container from scratch in Go](https://www.youtube.com/watch?v=8fi7uSYlOdc) — популярный практический разбор.
- [Build Your Own Container Using Less than 100 Lines of Go](https://www.infoq.com/articles/build-a-container-golang) — короткая версия.
- [Docker implemented in around 100 lines of bash](https://github.com/p8952/bocker) — учебная минималистичная реализация.

---

## 4. Network Stack / сетевые протоколы

### Что именно строишь
Упрощённый сетевой стек или протокол поверх сокетов: от ручной работы с TCP/UDP до мини-реализации ARP/TCP/IP или VPN-туннеля.

### Ключевые концепции
- Модель слоёв (link / network / transport / application) и инкапсуляция.
- Сокеты, адреса, порты, байтовый порядок.
- Надёжная доставка: sequence numbers, ACK, retransmit, окно.
- Handshake/состояния соединения (на примере TCP).
- Парсинг бинарных заголовков пакетов.

### Минимальный MVP
Два процесса, обменивающихся сообщениями по собственному простому протоколу поверх UDP: фиксированный заголовок, подтверждения (ACK), повторная отправка по таймауту.

### Примерные шаги
1. Echo-сервер/клиент на UDP или TCP (освоить сокеты).
2. Определить формат кадра/пакета (заголовок + payload).
3. Добавить номера сообщений и ACK.
4. Добавить retransmit и таймауты.
5. (Дальше) окно, фрагментация, простой туннель/VPN.

### Примеры проектов
- [Let's code a TCP/IP stack (C)](http://www.saminiir.com/lets-code-tcp-ip-stack-1-ethernet-arp/) — от Ethernet/ARP к TCP.
- [Beej's Guide to Network Programming (C)](http://beej.us/guide/bgnet/) — базовый фундамент по сокетам (must-read).
- [Build your own VPN/Virtual Switch (C/Python)](https://github.com/peiyuanix/build-your-own-zerotier) — практический сетевой проект.
- [How to build a network stack in Ruby](https://medium.com/geckoboard-under-the-hood/how-to-build-a-network-stack-in-ruby-f73aeb1b661b) — высокий уровень, понятная логика.

---

## 5. Database (БД)

### Что именно строишь
Небольшое хранилище данных: от key-value движка до мини-SQL базы. Главная цель — понять, как данные переживают перезапуск и как по ним быстро искать.

### Ключевые концепции
- Формат хранения на диске: страницы, записи, сериализация.
- Индексы: B-Tree / hash / LSM-идея.
- Буферизация, запись на диск, durability.
- WAL (write-ahead log) и восстановление после сбоя.
- (Дальше) парсинг SQL, план выполнения, транзакции/изоляция.

### Минимальный MVP
Key-value store с двумя операциями (`set`, `get`), который сохраняет данные в append-only файл и восстанавливает состояние при старте.

### Примерные шаги
1. In-memory `set/get/delete`.
2. Append-only журнал на диске + восстановление.
3. Компакция/ротация журнала.
4. Простой индекс (hash map в памяти или B-Tree на диске).
5. (Дальше) таблицы/SQL-подмножество, WAL, транзакции.

### Примеры проектов
- [Let's Build a Simple Database (C)](https://cstack.github.io/db_tutorial/) — классика: SQLite-подобная БД с B-Tree.
- [Build Your Own Database from Scratch (Go)](https://build-your-own.org/database/) — от B+Tree до SQL.
- [Build Your Own Redis from Scratch (C++)](https://build-your-own.org/redis) — KV/сеть/структуры данных.
- [An Archaeology-Inspired Database (Clojure)](http://aosabook.org/en/500L/an-archaeology-inspired-database.html) — архитектурный взгляд.

---

## 6. Web Server

### Что именно строишь
HTTP-сервер, который принимает TCP-соединения, разбирает HTTP-запросы и отдаёт ответы (статику, простые маршруты, ошибки).

### Ключевые концепции
- TCP sockets: listen/accept/read/write.
- Формат HTTP: request line, headers, body, status codes.
- Маршрутизация и статические файлы.
- Concurrency: потоки, процессы, event loop.
- Безопасность базово: path traversal, лимиты, таймауты.

### Минимальный MVP
Сервер, который слушает порт и отдаёт `200 OK` с HTML/текстом на `GET /`, а на неизвестный путь — `404`.

### Примерные шаги
1. TCP listener + ответ фиксированной строкой.
2. Парсинг request line (`GET /path HTTP/1.1`).
3. Отдача файла с диска + Content-Type.
4. Корректные статусы (200/400/404/500).
5. Несколько соединений (thread pool или async).
6. (Дальше) keep-alive, chunked, CGI/proxy.

### Примеры проектов
- [Let's Build A Web Server (Python)](https://ruslanspivak.com/lsbaws-part1/) — понятная серия по устройству web server/WSGI.
- [Build Your Own Web Server From Scratch In JavaScript (Node.js)](https://build-your-own.org/webserver/) — шаг за шагом на JS.
- [Writing a Web Server from Scratch (C#)](https://www.codeproject.com/Articles/859108/Writing-a-Web-Server-from-Scratch) — вариант на C#.
- [A Simple Web Server (Python)](http://aosabook.org/en/500L/a-simple-web-server.html) — компактный архитектурный пример.

---

## 7. Git (система контроля версий)

### Что именно строишь
Упрощённый локальный VCS: сохраняет снимки файлов, хранит историю коммитов и позволяет посмотреть diff/лог. Это отличный проект про контент-адресуемое хранилище.

### Ключевые концепции
- Объекты: blob, tree, commit (и tag) + SHA-хеш как идентификатор.
- Индекс (staging area) и рабочая директория.
- DAG коммитов, ссылки (refs), HEAD, ветки.
- Diff/merge (на базовом уровне).
- Неизменяемость объектов и целостность данных.

### Минимальный MVP
Локальный репозиторий с командами `init`, `add`, `commit`, `log`, который реально сохраняет версии файлов в каталоге `.mygit`.

### Примерные шаги
1. `init`: создать структуру каталогов и HEAD.
2. `hash-object`/`cat-file`: сохранять и читать blob-объекты.
3. `add`: собрать индекс (staging).
4. `commit`: записать tree + commit, обновить ref.
5. `log`: пройти по цепочке родителей.
6. (Дальше) ветки, checkout, простой diff.

### Примеры проектов
- [Write yourself a Git! (Python)](https://wyag.thb.lt/) — один из лучших пошаговых туториалов.
- [Gitlet (JavaScript)](http://gitlet.maryrosecook.com/docs/gitlet.html) — Git в JS с объяснениями.
- [Build GIT - Learn GIT (JavaScript)](https://kushagra.dev/blog/build-git-learn-git/) — практический разбор.
- [ugit: Learn Git Internals by Building Git Yourself (Python)](https://www.leshenko.net/p/ugit/) — понятный минимальный подход.

---

## Как выбирать из этой главы

| Если хотите... | Берите | Первый результат |
|---|---|---|
| Быстро увидеть системный эффект | Shell или Web Server | Рабочая команда/HTTP-ответ за 1–2 дня |
| Понять ОС по-настоящему | OS или Docker | Загрузка/изолированный процесс |
| Прокачать структуры данных и диск | Database или Git | Сохранение и чтение данных после перезапуска |
| Понять сеть на байтах | Network Stack | Обмен пакетами по своему протоколу |

## Чеклист

- [ ] Понимаю, какую подсистему «настоящей» технологии воспроизводит мой MVP.
- [ ] Знаю 3–5 ключевых концепций, которые должен освоить.
- [ ] MVP помещается в 1–3 недели.
- [ ] Есть план проверки (тесты/сравнение с реальным инструментом).
