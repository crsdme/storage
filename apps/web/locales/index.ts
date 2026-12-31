import type { Language } from "../../../packages/contracts";
import { en, type MessageKey, type Messages } from "./en";
import { ru } from "./ru";

export type { MessageKey, Messages };
export const locales: Record<Language, Messages> = { en, ru };
export const toLang = (lang: Language | boolean): Language =>
  lang === true || lang === "ru" ? "ru" : "en";
export const getMessages = (lang: Language | boolean): Messages =>
  locales[toLang(lang)];
export const msg = getMessages;
export const getIntlLocale = (lang: Language | boolean): string =>
  toLang(lang) === "ru" ? "ru-RU" : "en-US";

export function formatMessage(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, k: string) =>
    params[k] !== undefined ? String(params[k]) : `{${k}}`,
  );
}

export function t(
  lang: Language | boolean,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  return formatMessage(getMessages(lang)[key], params);
}

export function cardTypeLabel(lang: Language, type: number): string {
  const m = locales[lang];
  if (type === 31) return m.task;
  if (type === 32) return m.note;
  if (type === 33) return m.file;
  return m.items;
}

export function eventActionLabel(lang: Language, action: number): string {
  const m = locales[lang];
  if (action === 49) return m.edited;
  if (action === 50) return m.added;
  if (action === 51) return m.deleted;
  return m.edited;
}

export function groupLabel(lang: Language, id: number): string {
  const m = locales[lang];
  switch (id) {
    case 1: return m.today;
    case 11: return m.pinned;
    case 12: return m.otherItems;
    case 56: return m.done;
    case 57: return m.overdue;
    case 70: return m.earlier;
    case 71: return m.noDueDate;
    default: return m.items;
  }
}
