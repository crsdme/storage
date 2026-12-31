# Storage · User & Operations Guide

Подробная справка по установке, локальным обновлениям, CLI, MCP и обслуживанию библиотеки.

---

## Установка и возврат сборки (Windows x64)

- **Установщик (`Storage-*-win-x64-Setup.exe`):** ставит программу в `%LOCALAPPDATA%\Programs\Storage`, создаёт ярлык в меню «Пуск» и добавляет `%LOCALAPPDATA%\Programs\Storage\bin` в пользовательский `PATH`. Библиотека по умолчанию хранится отдельно в `%LOCALAPPDATA%\Storage\Library`.
- **Откат к предыдущей версии:** перед обновлением сделайте резервную копию, закройте Storage через трей и отключите MCP. Установщик сохраняет предыдущую сборку в `%LOCALAPPDATA%\Programs\Storage.previous`; для возврата снова запустите установщик и выберите «Вернуть предыдущую сборку».
- **Переносная сборка (`npm run desktop` / `npm run portable`):** распакуйте ZIP и запустите `Storage.exe` (или `Storage.lnk` в корне проекта). `PATH` не меняется, CLI вызывается через `.\bin\storage.cmd`.
- **Трей:** крестик сворачивает окно в трей; для полного выхода выберите **Quit Storage** в меню значка трея. Автозапуск в трее включается в **Settings → General**.

## Локальные обновления

Storage проверяет папку `%LOCALAPPDATA%\Storage\Updates` при запуске, каждые 30 минут и по кнопке **Check** в **Settings → General** (интернет не требуется).

Чтобы собрать и опубликовать локальное обновление из исходников:

```powershell
# 1. Поднимите version в package.json
# 2. Соберите инсталлятор и скопируйте в %LOCALAPPDATA%\Storage\Updates:
npm run update:local
```

После этого нажмите **Check** в приложении.

## Командная строка (CLI)

```powershell
storage status
storage add "Идея" --body "Сравнить варианты упаковки"
storage add "Проверить макет" --task --due 2027-01-18 --remind 2027-01-17T16:30 --step "Открыть исходник"
storage search "макет"
storage folders
storage read <ID>
storage schema
storage digest --list "Product"
storage check
storage stop
```

- `--folder <UUID>` — поместить карточку в конкретный список.
- `--request-id <UUID>` — идемпотентный повтор запроса.
- `--operation-id <UUID>` — группировка нескольких карточек одного поручения в журнале **Activity**.
- `--model <name>` — указать модель AI-агента, создавшего карточку.
- `storage check` — проверяет SHA-256 всех вложений и их версий (код выхода `2` при пропаже/повреждении).

## MCP и права AI-агентов

Скопируйте готовую JSON-конфигурацию в **Settings → Storage → MCP**.

- `storage_schema` — read-only схема типов сущностей, свойств, опций и видов.
- `storage_search` — поиск и фильтрация по `entityType` и кастомным свойствам `prop: { id, value }`.
- `storage_add` / `storage_update_props` — создание и обновление карточек с учётом `agentAccess` (`none`, `read`, `review`, `write`). В режиме `review` изменения попадают в очередь **Proposals**.
- `storage_digest` — сводка по библиотеке/списку со статистикой по типам сущностей.

## Разработка и проверки

```powershell
npm.cmd --silent run check -- typecheck      # tsc + arch-check + oxlint
npm.cmd --silent run check -- test           # полный набор тестов
npm.cmd --silent run check -- --failed       # перезапуск только упавших
npm.cmd --silent run check -- desktop        # сборка и проверка portable EXE
```

См. также [docs/MAP.md](MAP.md) и [docs/ARCHITECTURE.md](ARCHITECTURE.md).
