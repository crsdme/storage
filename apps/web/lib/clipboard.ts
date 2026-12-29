import type { Card } from "../../../packages/contracts";
import { formatCardContextForAi } from "./ai-context";

export function copyTextWithFeedback(
  text: string,
  onSuccess: () => void,
  onError: () => void,
) {
  if (!text) return;
  if (window.storageDesktop?.copyText) {
    window.storageDesktop.copyText(text);
    onSuccess();
    return;
  }
  navigator.clipboard.writeText(text).then(onSuccess, onError);
}

export function createCopyActions(opts: {
  ru: boolean;
  pathLabel: (folder: string) => string;
  items: Card[];
  showToast: (title: string, body?: string) => void;
  setError: (msg: string) => void;
}) {
  return {
    copyIds(ids: Card["id"][]) {
      const text = ids.map(String).join(", ");
      const title = opts.ru
        ? ids.length > 1
          ? "ID скопированы"
          : "ID скопирован"
        : ids.length > 1
          ? "IDs copied"
          : "ID copied";
      copyTextWithFeedback(
        text,
        () => opts.showToast(title, text),
        () =>
          opts.setError(
            opts.ru ? "Не удалось скопировать ID." : "Could not copy ID.",
          ),
      );
    },
    copyAiContext(card: Card) {
      const text = formatCardContextForAi(
        card,
        opts.pathLabel(card.folder),
        opts.items,
      );
      const title = opts.ru
        ? "Контекст для AI скопирован"
        : "AI context copied";
      copyTextWithFeedback(
        text,
        () => opts.showToast(title, card.name),
        () =>
          opts.setError(
            opts.ru
              ? "Не удалось скопировать контекст."
              : "Could not copy context.",
          ),
      );
    },
  };
}
