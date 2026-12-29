import {
  BookOpen,
  Bug,
  CalendarCheck,
  Lightbulb,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Card } from "../../../../packages/contracts";
import { day } from "../../lib/data";
import { normalizeTags } from "../../../../packages/contracts/tags";

type TemplateSpec = {
  id: string;
  icon: LucideIcon;
  name: string;
  type: 31 | 32;
  tags: string[];
  dueToday?: boolean;
  body: string;
  steps?: string[];
};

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
  const templates: TemplateSpec[] = [
    {
      id: "daily",
      icon: CalendarCheck,
      name: ru ? "План дня" : "Daily plan",
      type: 31,
      tags: ["daily"],
      dueToday: true,
      body: ru
        ? "## Главный фокус\n- \n\n## Заметки\n\n## Итоги дня\n"
        : "## Main focus\n- \n\n## Notes\n\n## End-of-day review\n",
      steps: ru
        ? ["Определить 3 главные задачи", "Проверить входящие", "Подвести итоги"]
        : ["Pick top 3 priorities", "Clear inbox", "Wrap up and review"],
    },
    {
      id: "meeting",
      icon: Users,
      name: ru ? "Встреча" : "Meeting",
      type: 31,
      tags: ["meeting"],
      body: ru
        ? "## Участники\n- \n\n## Повестка\n- \n\n## Решения\n- "
        : "## Participants\n- \n\n## Agenda\n- \n\n## Decisions\n- ",
      steps: ru
        ? ["Подготовить повестку", "Зафиксировать договорённости", "Разослать итоги"]
        : ["Prepare the agenda", "Capture action items", "Share meeting notes"],
    },
    {
      id: "bug",
      icon: Bug,
      name: ru ? "Баг" : "Bug fix",
      type: 31,
      tags: ["bug"],
      body: ru
        ? "## Как воспроизвести\n1. \n\n## Ожидаемый результат\n\n## Фактический результат\n"
        : "## Steps to reproduce\n1. \n\n## Expected result\n\n## Actual result\n",
      steps: ru
        ? ["Воспроизвести ошибку", "Исправить", "Проверить исправление"]
        : ["Reproduce the issue", "Fix the issue", "Verify the fix"],
    },
    {
      id: "idea",
      icon: Lightbulb,
      name: ru ? "Фича / Идея" : "Feature spec",
      type: 31,
      tags: ["idea"],
      body: ru
        ? "## Проблема\n\n## Решение\n\n## Критерии готовности\n- "
        : "## Problem\n\n## Proposed solution\n\n## Acceptance criteria\n- ",
      steps: ru
        ? ["Продумать сценарии", "Реализовать", "Протестировать"]
        : ["Outline user flow", "Implement", "Test"],
    },
    {
      id: "note",
      icon: BookOpen,
      name: ru ? "Конспект" : "Study note",
      type: 32,
      tags: ["notes"],
      body: ru
        ? "## Ключевые мысли\n- \n\n## Вопросы\n- \n\n## Источники\n- "
        : "## Key takeaways\n- \n\n## Open questions\n- \n\n## References\n- ",
    },
  ];

  return (
    <div className="templateChips" role="group" aria-label={ru ? "Шаблоны" : "Templates"}>
      <span className="templateChipsLabel">{ru ? "Шаблон:" : "Template:"}</span>
      {templates.map((tpl) => {
        const Icon = tpl.icon;
        return (
          <button
            key={tpl.id}
            type="button"
            className="templateChip"
            onClick={() =>
              update({
                ...draft,
                type: tpl.type,
                name: draft.name.trim() ? draft.name : tpl.name,
                body: tpl.body,
                bodyFormat: "markdown",
                due: tpl.dueToday ? draft.due || day() : draft.due,
                tags: normalizeTags([...(draft.tags ?? []), ...tpl.tags]),
                steps: tpl.steps
                  ? tpl.steps.map((name) => ({ name, done: false }))
                  : draft.steps,
              })
            }
          >
            <Icon />
            {tpl.name}
          </button>
        );
      })}
    </div>
  );
}
