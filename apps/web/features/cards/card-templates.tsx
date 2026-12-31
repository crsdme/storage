import { msg } from "../../locales";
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
      name: msg(ru).cardsDailyPlan,
      type: 31,
      tags: ["daily"],
      dueToday: true,
      body: msg(ru).cardsMainFocusNotesEnd,
      steps: msg(ru).tplDailySteps.split("\n"),
    },
    {
      id: "meeting",
      icon: Users,
      name: msg(ru).cardsMeeting,
      type: 31,
      tags: ["meeting"],
      body: msg(ru).cardsParticipantsAgendaDecisions,
      steps: msg(ru).tplMeetingSteps.split("\n"),
    },
    {
      id: "bug",
      icon: Bug,
      name: msg(ru).cardsBugFix,
      type: 31,
      tags: ["bug"],
      body: msg(ru).cardsStepsToReproduce1,
      steps: msg(ru).tplBugSteps.split("\n"),
    },
    {
      id: "idea",
      icon: Lightbulb,
      name: msg(ru).cardsFeatureSpec,
      type: 31,
      tags: ["idea"],
      body: msg(ru).cardsProblemProposedSolutionAcceptance,
      steps: msg(ru).tplFeatureSteps.split("\n"),
    },
    {
      id: "note",
      icon: BookOpen,
      name: msg(ru).cardsStudyNote,
      type: 32,
      tags: ["notes"],
      body: msg(ru).cardsKeyTakeawaysOpenQuestions,
    },
  ];

  return (
    <div className="flex flex-wrap items-center gap-1.5 py-0.5" role="group" aria-label={msg(ru).cardsTemplates}>
      <span className="text-[11.5px] text-muted">{msg(ru).cardsTemplate}</span>
      {templates.map((tpl) => {
        const Icon = tpl.icon;
        return (
          <button
            key={tpl.id}
            type="button"
            className="py-1 px-2 gap-[5px] text-xs rounded-[7px] border border-edge bg-subtle text-fg hover:bg-hover hover:border-edge-strong [&_svg]:w-[12.5px] [&_svg]:h-[12.5px] [&_svg]:text-muted"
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
