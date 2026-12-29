import type { Messages } from "./en";
import { commonRu } from "./ru/common";
import { sidebarRu } from "./ru/sidebar";
import { cardsRu } from "./ru/cards";
import { viewsRu } from "./ru/views";
import { filesRu } from "./ru/files";
import { focusRu } from "./ru/focus";
import { settingsRu } from "./ru/settings";

export const ru = {
  ...commonRu,
  ...sidebarRu,
  ...cardsRu,
  ...viewsRu,
  ...filesRu,
  ...focusRu,
  ...settingsRu,
} as const satisfies Messages;
