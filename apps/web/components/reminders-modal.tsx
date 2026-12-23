import React from "react";
import { X } from "lucide-react";
import type { Card } from "../../../packages/contracts";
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
  return (
    <div className="form agenda">
      {p.deliveryError && (
        <p role="alert">
          {ru
            ? "Windows не приняла уведомление. Попробуем снова."
            : "Windows notification failed. Storage will retry."}
        </p>
      )}
      {!p.notificationsEnabled && (
        <small>
          {ru
            ? "Уведомления Windows выключены"
            : "Windows notifications are off"}
        </small>
      )}
      {p.alarms.length === 0 && (
        <p>
          {ru
            ? "Напоминаний пока нет. Укажите дату и время в карточке."
            : "No reminders yet. Set a date and time when editing a card."}
        </p>
      )}
      {(
        [
          [ru ? "Прошедшие" : "Earlier", p.past.slice().reverse()],
          [ru ? "Предстоящие" : "Upcoming", p.upcoming],
        ] as [string, AlarmCard[]][]
      ).map(
        ([label, group]) =>
          group.length > 0 && (
            <section key={label}>
              <h4>{label}</h4>
              {group.map((item) => (
                <div key={item.id} className="alarmRow">
                  <button
                    onClick={() =>
                      p.onOpen(item, localTime(item.remind).slice(0, 10))
                    }
                  >
                    <strong>{item.name}</strong>
                    <small>
                      {p.reminderTime(item.remind)} ·{" "}
                      {p.folderName(item.folder)}
                    </small>
                  </button>
                  <button
                    title={ru ? "Снять напоминание" : "Clear reminder"}
                    onClick={() => p.onClear(item)}
                  >
                    <X />
                  </button>
                </div>
              ))}
            </section>
          ),
      )}
    </div>
  );
}
