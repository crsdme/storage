import { useEffect, useState } from "react";
import type { Card } from "../../../../packages/contracts";
import { useLibrary } from "../../contexts/library-context";
import { previewToken } from "../../lib/api";
import { findEntityType } from "../../lib/entity-types";
import { CardSteps } from "../../components/card-steps";
import { CardMark, CardStar } from "./card-list";
import { CardDetails } from "./card-details";
import { CardLinks } from "./card-links";
import { CardHistory } from "./card-history";
import { SimilarCards } from "./similar-cards";
import { CardAttachments } from "./card-attachments";
import { resolveFolderGallery } from "../files/file-folder-model";

export function CardDetailsSlot() {
  const c = useLibrary();
  const { selected, derived, mutations, m } = c;
  const active =
    selected && !derived.activity && !derived.trash && !c.modal
      ? selected
      : null;
  const [shown, setShown] = useState<Card | null>(active);
  const [closing, setClosing] = useState(false);

  useEffect(() => {
    if (active) {
      setShown(active);
      setClosing(false);
      return;
    }
    if (!shown) return;
    if (c.modal || derived.activity || derived.trash) {
      setShown(null);
      setClosing(false);
      return;
    }
    setClosing(true);
    const id = setTimeout(() => {
      setShown(null);
      setClosing(false);
    }, 135);
    return () => clearTimeout(id);
  }, [active, shown, c.modal, derived.activity, derived.trash]);

  const card = active ?? shown;
  if (!card) return null;
  const selectedEt = findEntityType(c.db.schema, card, c.lang);
  return (
    <CardDetails
      closing={closing && !active}
      onTag={(tag) =>
        c.openSavedSearch({
          query: "",
          filter: 9,
          grid: false,
          filters: { tag },
        })
      }
      card={card}
      cards={c.db.items}
      desktop={c.desktop}
      lang={c.lang}
      folder={derived.name(card.folder)}
      modified={derived.when(card.time)}
      reminderTime={derived.reminderTime}
      mark={
        <CardMark
          card={card}
          doneTitle={m.done}
          onToggleDone={() =>
            void mutations.commit({ ...card, done: !card.done })
          }
        />
      }
      star={
        <CardStar
          card={card}
          starTitle={m.important}
          onToggleStar={() =>
            void mutations.commit({ ...card, star: !card.star })
          }
        />
      }
      steps={
        <CardSteps
          item={card}
          editing={false}
          inline
          showSteps={selectedEt?.showSteps}
          ru={derived.ru}
          removeLabel={m.remove}
          onUpdate={(steps) => void mutations.commit({ ...card, steps })}
        />
      }
      links={
        <CardLinks
          card={card}
          cards={c.db.items}
          ru={derived.ru}
          pathLabel={derived.pathLabel}
          open={c.openRelated}
        />
      }
      similar={
        <SimilarCards
          card={card}
          cards={c.db.items}
          lang={c.lang}
          pathLabel={derived.pathLabel}
          open={c.openRelated}
        />
      }
      history={
        <CardHistory
          key={card.id}
          card={card}
          events={c.db.events}
          ru={derived.ru}
          when={derived.when}
          onRestore={(restored) => void mutations.commit(restored)}
          onError={c.setError}
        />
      }
      attachments={
        <CardAttachments
          files={card.files}
          lang={c.lang}
          token={previewToken}
          download={mutations.downloadAttachment}
          resolveGallery={
            c.organizing
              ? (_file, index) =>
                  resolveFolderGallery(
                    c.derived.rows,
                    c.fileLayout,
                    c.container ?? "",
                    card.id,
                    index,
                    derived.ru,
                    previewToken,
                  )
              : undefined
          }
        />
      }
      onPin={() => void mutations.commit({ ...card, pin: !card.pin })}
      onCommit={(next) => void mutations.commit(next)}
      onOpenCard={c.openRelated}
      onClose={() => c.setSelectedId(null)}
      onEdit={() => c.edit(card)}
      moreLabel={m.moreActions}
      onMore={(e) => c.pop({ kind: "card", key: card.id, point: c.at(e) })}
    />
  );
}
