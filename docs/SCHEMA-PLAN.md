# Storage · Архитектура схемы сущностей и свойств (v2)

## Главный принцип
В приложении нет «жёстко зашитых» встроенных типов карточек или неснимаемых полей. Все стандартные типы (`Task`, `Note`, `File`) — это **пресеты** поверх единой схемы `LibrarySchema`. Пользователь может изменять, дополнять или удалять любые пресеты и создавать собственные типы.

## Модель данных (`packages/contracts/schema.ts`)

- **`PropertyType`**:
  - `text` — короткий или длинный текст (`string`)
  - `number` — число (`number`)
  - `checkbox` — флаг (`boolean`)
  - `select` — один вариант из списка `options[]` (`string`)
  - `multi_select` — несколько вариантов из списка `options[]` (`string[]`)
  - `date` — дата `YYYY-MM-DD` (`string`)
  - `url` — ссылка (`string`)
  - `relation` — ссылки на другие карточки (`string[]` ID карточек)
  - `files` — вложения (`Attachment[]` / привязка к `card.files`)
  - `color` — цвет метки (`LabelColor`)
  - `reminder` — напоминание ISO datetime (`string`)

- **`PropertyDefinition`**:
  - `id`: уникальный slug/id внутри типа
  - `name`: отображаемое имя поля
  - `type`: `PropertyType`
  - `options?`: `{ id: string; label: string; color?: LabelColor }[]` (для `select` / `multi_select`)
  - `defaultValue?`: значение по умолчанию при создании карточки

- **`EntityTypeDefinition`**:
  - `id`: уникальный id типа (пресеты: `task`, `note`, `file`; пользовательские — uuid/slug)
  - `name`: отображаемое имя типа
  - `icon`: имя Lucide-иконки (позже + эмодзи)
  - `color?`: акцентный цвет
  - `properties`: `PropertyDefinition[]` (упорядоченный список полей)
  - `defaultBody?`: шаблон описания

- **`LibrarySchema`**:
  - `version: number` (оптимистичная блокировка при сохранении)
  - `entityTypes: EntityTypeDefinition[]`

- **Хранение на карточке (`Card`)**:
  - `entityType?: string` — ссылка на `EntityTypeDefinition.id`
  - `props?: Record<string, PropertyValue>` — значения кастомных свойств

- **Хранение на сервере (`apps/server/schema.ts`)**:
  - В таблице `preferences` под ключом `'librarySchema'`.
  - Если ключ отсутствует, возвращается `defaultLibrarySchema()`.
  - RPC: `getSchema` (чтение), `saveSchema` (запись, только UI).
