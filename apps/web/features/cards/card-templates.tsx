import type { Card } from "../../../../packages/contracts";

export function CardTemplates({
  draft,
  update,
  ru,
}: {
  draft: Card;
  update: (next: Card) => void;
  ru: boolean;
}) {
  if (draft.type === 33 || draft.body || draft.steps?.length) return null;
  const templates = [
    {
      name: ru ? "Встреча" : "Meeting",
      body: ru
        ? "Участники\n\nПовестка\n\nРешения"
        : "Participants\n\nAgenda\n\nDecisions",
      steps: ru
        ? ["Подготовить повестку", "Разослать итоги"]
        : ["Prepare the agenda", "Share meeting notes"],
    },
    {
      name: ru ? "Исправление ошибки" : "Bug fix",
      body: ru
        ? "Как воспроизвести\n\nОжидаемый результат\n\nФактический результат"
        : "Steps to reproduce\n\nExpected result\n\nActual result",
      steps: ru
        ? ["Воспроизвести ошибку", "Исправить", "Проверить исправление"]
        : ["Reproduce the issue", "Fix the issue", "Verify the fix"],
    },
  ];
  return (
    <details className="cardTemplates">
      <summary>{ru ? "Шаблоны задач" : "Task templates"}</summary>
      {templates.map(({ name, body, steps }) => (
        <button
          key={name}
          type="button"
          onClick={() =>
            update({
              ...draft,
              type: 31,
              name: draft.name.trim() ? draft.name : name,
              body,
              steps: steps.map((name) => ({ name, done: false })),
            })
          }
        >
          {name}
        </button>
      ))}
    </details>
  );
}
