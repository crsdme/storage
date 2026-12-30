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
  if (!selected || derived.activity || derived.trash || c.modal) return null;
  const selectedEt = findEntityType(c.db.schema, selected, c.lang);
  return (
    <CardDetails
      onTag={(tag) =>
        c.openSavedSearch({
          query: "",
          filter: 9,
          grid: false,
          filters: { tag },
        })
      }
      card={selected}
      cards={c.db.items}
      desktop={c.desktop}
      lang={c.lang}
      folder={derived.name(selected.folder)}
      modified={derived.when(selected.time)}
      reminderTime={derived.reminderTime}
      mark={
        <CardMark
          card={selected}
          doneTitle={m.done}
          onToggleDone={() =>
            void mutations.commit({ ...selected, done: !selected.done })
          }
        />
      }
      star={
        <CardStar
          card={selected}
          starTitle={m.important}
          onToggleStar={() =>
            void mutations.commit({ ...selected, star: !selected.star })
          }
        />
      }
      steps={
        <CardSteps
          item={selected}
          editing={false}
          inline
          showSteps={selectedEt?.showSteps}
          ru={derived.ru}
          removeLabel={m.remove}
          onUpdate={(steps) => void mutations.commit({ ...selected, steps })}
        />
      }
      links={
        <CardLinks
          card={selected}
          cards={c.db.items}
          ru={derived.ru}
          pathLabel={derived.pathLabel}
          open={c.openRelated}
        />
      }
      similar={
        <SimilarCards
          card={selected}
          cards={c.db.items}
          lang={c.lang}
          pathLabel={derived.pathLabel}
          open={c.openRelated}
        />
      }
      history={
        <CardHistory
          key={selected.id}
          card={selected}
          events={c.db.events}
          ru={derived.ru}
          when={derived.when}
          onRestore={(restored) => void mutations.commit(restored)}
          onError={c.setError}
        />
      }
      attachments={
        <CardAttachments
          files={selected.files}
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
                    selected.id,
                    index,
                    derived.ru,
                    previewToken,
                  )
              : undefined
          }
        />
      }
      onPin={() => void mutations.commit({ ...selected, pin: !selected.pin })}
      onCommit={(next) => void mutations.commit(next)}
      onOpenCard={c.openRelated}
      onClose={() => c.setSelectedId(null)}
      onEdit={() => c.edit(selected)}
      moreLabel={m.moreActions}
      onMore={(e) => c.pop({ kind: "card", key: selected.id, point: c.at(e) })}
    />
  );
}
