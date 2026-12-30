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
    <div className="form agenda">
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
            <section key={label}>
              <h4 className={overdue ? "alarmSectionHead overdue" : "alarmSectionHead"}>
                <span className="alarmSectionDot" aria-hidden="true" />
                <span>{label}</span>
                <small>{items.length}</small>
              </h4>
              {items.map((item) => {
                const et = findEntityType(db.schema, item, lang);
                const stepsDone = item.steps?.filter((s) => s.done).length ?? 0;
                const stepsTotal = item.steps?.length ?? 0;
                return (
                  <div
                    key={item.id}
                    className={"alarmRow" + (overdue ? " is-overdue" : "")}
                  >
                    <button
                      type="button"
                      className="alarmCardBtn"
                      onClick={() =>
                        p.onOpen(item, localTime(item.remind).slice(0, 10))
                      }
                    >
                      <span className="alarmGlyph">
                        {item.done ? (
                          <CheckCircle2 className="relItemDoneIcon" />
                        ) : (
                          React.createElement(resolveListIcon(et?.icon), {
                            style: et?.color ? { color: et.color } : undefined,
                          })
                        )}
                      </span>
                      <span className="alarmBody">
                        <strong className="alarmTitle">
                          <ColorDot color={item.color} ru={ru} />
                          <span>{item.name}</span>
                        </strong>
                        <small className="alarmMeta">
                          <span className={"alarmTime" + (overdue ? " overdue" : "")}>
                            {overdue ? <BellRing /> : <Clock3 />}
                            {p.reminderTime(item.remind)}
                          </span>
                          <span className="alarmMetaChip">
                            <Folder />
                            {p.folderName(item.folder)}
                          </span>
                          {stepsTotal > 0 && (
                            <span className="alarmMetaChip">
                              <SquareCheckBig />
                              {stepsDone}/{stepsTotal}
                            </span>
                          )}
                          {item.files.length > 0 && (
                            <span className="alarmMetaChip">
                              <Paperclip />
                              {item.files.length}
                            </span>
                          )}
                          {item.tags && item.tags.length > 0 && (
                            <span className="relPickerTag">#{item.tags[0]}</span>
                          )}
                        </small>
                      </span>
                    </button>
                    <button
                      type="button"
                      className="alarmDismissBtn"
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
