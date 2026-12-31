import { msg } from "../locales";
import React from "react";
import {
  BellRing,
  CheckCircle2,
  Clock3,
  Folder,
  Paperclip,
  SquareCheckBig,
  X,
} from "lucide-react";
import type { Card } from "../../../packages/contracts";
import { useLibrary } from "../contexts/library-context";
import { findEntityType } from "../lib/entity-types";
import { resolveListIcon } from "../lib/list-appearance";
import { ColorDot } from "./color-label";
import { localTime } from "../features/calendar/calendar";

type AlarmCard = Card & { remind: string };

type Props = {
  ru: boolean;
  deliveryError?: string | null;
  notificationsEnabled?: boolean;
  alarms: AlarmCard[];
  past: AlarmCard[];
  upcoming: AlarmCard[];
  reminderTime: (value: string | number) => string;
  folderName: (key?: string) => string;
  onOpen: (item: AlarmCard, day: string) => void;
  onClear: (item: AlarmCard) => void;
};

export function RemindersView(p: Props) {
  const { ru } = p;
  const { db, lang } = useLibrary();

  const sections: { label: string; items: AlarmCard[]; overdue: boolean }[] = [
    { label: msg(ru).cardsEarlier, items: p.past.slice().reverse(), overdue: true },
    { label: msg(ru).cardsUpcoming, items: p.upcoming, overdue: false },
  ];

  return (
    <div className="form agenda gap-4">
      {p.deliveryError && (
        <p role="alert">
          {msg(ru).cardsWindowsNotificationFailedStorage}
        </p>
      )}
      {!p.notificationsEnabled && (
        <small>
          {msg(ru).cardsWindowsNotificationsAreOff}
        </small>
      )}
      {p.alarms.length === 0 && (
        <p>
          {msg(ru).cardsNoRemindersYetSet}
        </p>
      )}
      {sections.map(
        ({ label, items, overdue }) =>
          items.length > 0 && (
            <section className="m-0 flex flex-col gap-0.5" key={label}>
              <h4 className="flex items-center gap-1.5 min-h-[22px] mb-1 px-1.5 text-[11.5px] font-semibold text-muted uppercase tracking-[0.04em]">
                <span
                  className={"w-1.5 h-1.5 rounded-full flex-none " + (overdue ? "bg-[#e59f38]" : "bg-muted")}
                  aria-hidden="true"
                />
                <span>{label}</span>
                <small className="ml-0.5 text-[11px] opacity-75">{items.length}</small>
              </h4>
              {items.map((item) => {
                const et = findEntityType(db.schema, item, lang);
                const stepsDone = item.steps?.filter((s) => s.done).length ?? 0;
                const stepsTotal = item.steps?.length ?? 0;
                const metaChipCls = "inline-flex items-center gap-1 [&_svg]:w-[11px] [&_svg]:h-[11px] [&_svg]:flex-none [&_svg]:opacity-85";
                return (
                  <div
                    key={item.id}
                    className="alarmRow group/alarm flex items-center gap-1 py-0.5 px-1 rounded-lg transition-colors duration-120 hover:bg-[var(--row-hover)]"
                  >
                    <button
                      type="button"
                      className="flex items-start gap-[9px] flex-1 min-w-0 py-1.5 px-1 bg-transparent hover:bg-transparent"
                      onClick={() =>
                        p.onOpen(item, localTime(item.remind).slice(0, 10))
                      }
                    >
                      <span className="w-4 h-[18px] mt-px inline-flex items-center justify-center text-muted flex-none [&_svg]:w-3.5 [&_svg]:h-3.5">
                        {item.done ? (
                          <CheckCircle2 className="text-[#34d399]" />
                        ) : (
                          React.createElement(resolveListIcon(et?.icon), {
                            style: et?.color ? { color: et.color } : undefined,
                          })
                        )}
                      </span>
                      <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
                        <strong className="flex items-center text-[13.5px] font-medium text-fg min-w-0 [&>span]:truncate">
                          <ColorDot color={item.color} ru={ru} />
                          <span>{item.name}</span>
                        </strong>
                        <small className="flex items-center flex-wrap gap-2 text-[11.5px] text-muted">
                          <span className={metaChipCls + (overdue ? " text-[#d9822b] font-medium" : "")}>
                            {overdue ? <BellRing /> : <Clock3 />}
                            {p.reminderTime(item.remind)}
                          </span>
                          <span className={metaChipCls}>
                            <Folder />
                            {p.folderName(item.folder)}
                          </span>
                          {stepsTotal > 0 && (
                            <span className={metaChipCls}>
                              <SquareCheckBig />
                              {stepsDone}/{stepsTotal}
                            </span>
                          )}
                          {item.files.length > 0 && (
                            <span className={metaChipCls}>
                              <Paperclip />
                              {item.files.length}
                            </span>
                          )}
                          {item.tags && item.tags.length > 0 && (
                            <span className="px-[5px] rounded bg-surface-2 text-fg-soft text-[11px]">#{item.tags[0]}</span>
                          )}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="w-6 h-6 min-w-6 min-h-6 p-0 justify-center rounded-md text-muted flex-none opacity-45 transition-[opacity,background,color] duration-120 group-hover/alarm:opacity-100 focus-visible:opacity-100 hover:bg-active hover:text-fg"
                      title={msg(ru).cardsClearReminder}
                      onClick={() => p.onClear(item)}
                    >
                      <X />
                    </button>
                  </div>
                );
              })}
            </section>
          ),
      )}
    </div>
  );
}
