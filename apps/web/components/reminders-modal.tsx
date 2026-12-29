import { msg } from "../locales";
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
      {(
        [
          [msg(ru).cardsEarlier, p.past.slice().reverse()],
          [msg(ru).cardsUpcoming, p.upcoming],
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
                    title={msg(ru).cardsClearReminder}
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
