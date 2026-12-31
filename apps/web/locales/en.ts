import { commonEn } from "./en/common";
import { sidebarEn } from "./en/sidebar";
import { cardsEn } from "./en/cards";
import { viewsEn } from "./en/views";
import { filesEn } from "./en/files";
import { focusEn } from "./en/focus";
import { settingsEn } from "./en/settings";

export const en = {
  ...commonEn,
  ...sidebarEn,
  ...cardsEn,
  ...viewsEn,
  ...filesEn,
  ...focusEn,
  ...settingsEn,
} as const;

export type Messages = { [K in keyof typeof en]: string };
export type MessageKey = keyof Messages;
