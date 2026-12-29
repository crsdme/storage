import type React from "react";
import { createRoot } from "react-dom/client";
import {
  CalendarDays,
  Columns3,
  Copy,
  History,
  Images,
  Inbox,
  SquareCheckBig,
  Star,
  Sun,
  Timer,
} from "lucide-react";
import { sidebarViews } from "../../packages/contracts";
import "./style.css";
import "./workspace.css";
import { api, live, openDemoDb, previewToken, token, uid } from "./lib/api";
import { seed } from "./lib/data";
import { LibraryProvider, useLibrary } from "./contexts/library-context";
import { SidebarNav } from "./components/sidebar-nav";
import { WorkspaceHeader } from "./components/workspace-header";
import { AppPopup } from "./components/app-popup";
import { WorkspaceBody } from "./features/workspace-body";
import { TrashView } from "./features/trash/trash-view";
import { FocusView } from "./features/focus/focus-view";
import { AppToast } from "./components/toast";
import { AppModals } from "./features/app-modals";
import { CardDetailsSlot } from "./features/cards/card-details-slot";
import { ErrorBoundary } from "./components/error-boundary";

const icons = [
  Inbox,
  Sun,
  Star,
  SquareCheckBig,
  Columns3,
  CalendarDays,
  Timer,
  Images,
  Copy,
  History,
];

if (window.storageDesktop) document.documentElement.classList.add("desktop");
const root = createRoot(document.getElementById("root")!);
if (live) {
  sessionStorage.token = token;
  history.replaceState(null, "", "/");
  api("sync", {})
    .then((data) =>
      root.render(
        <ErrorBoundary>
          <LibraryProvider initial={data}>
            <AppShell />
          </LibraryProvider>
        </ErrorBoundary>,
      ),
    )
    .catch(() => root.render("Open Storage again from the Windows shortcut."));
} else {
  openDemoDb(
    (saved) =>
      root.render(
        <ErrorBoundary>
          <LibraryProvider initial={saved || seed()}>
            <AppShell />
          </LibraryProvider>
        </ErrorBoundary>,
      ),
    () => root.render("Please allow local browser storage."),
  );
}

function AppShell() {
  const c = useLibrary();
  const { derived, m, t, db, mutations, folderActions, bulk } = c;

  return (
    <main
      style={
        {
          "--menu-width": c.desktop.widths.left
            ? c.desktop.widths.left + "px"
            : undefined,
          "--details-width": c.desktop.widths.right
            ? c.desktop.widths.right + "px"
            : undefined,
        } as React.CSSProperties
      }
      className={[
        c.prefs.compact ? "compact" : "",
        c.prefs.wide ? "wide" : "",
        c.prefs.graphite ? "graphite" : "",
        c.prefs.motionless ? "motionless" : "",
      ].join(" ")}
    >
      <SidebarNav
        hidden={!c.side || c.modal === "settings"}
        desktop={c.desktop}
        ru={derived.ru}
        lang={c.lang}
        t={t}
        q={c.q}
        inputRef={c.input}
        shortcuts={c.shortcuts}
        writing={c.writing}
        busy={c.busy}
        views={sidebarViews}
        viewOrder={c.viewOrder}
        onReorderViews={c.setViewOrder}
        icons={icons}
        labels={derived.labels}
        prefs={c.prefs}
        view={c.view}
        searching={derived.searching}
        items={db.items}
        pendingProposals={db.pendingProposals}
        focusBadge={c.focusTimer.badgeText}
        matches={derived.matches}
        searches={c.searches}
        savedLabel={m.savedSearches}
        savedIndex={c.savedIndex}
        unpinLabel={m.removeSavedSearch}
        favorites={c.favorites}
        folders={db.folders}
        collapsed={c.collapsed}
        drag={c.drag}
        searchLabel={derived.searchLabel}
        pathLabel={derived.pathLabel}
        onCloseSidebar={() => c.setSide(false)}
        onSearchChange={(value) => {
          c.setQ(value);
          c.setSelectedId(null);
          c.setFilter(9);
        }}
        onClearSearch={() => c.setQ("")}
        onNewCard={() => c.edit()}
        onGo={c.go}
        onOpenSavedSearch={c.openSavedSearch}
        onRemoveSavedSearch={c.saveQuery}
        onAddSavedSearch={(preset) => void c.saveQuery(-1, preset)}
        onOpenFavorite={(key) => {
          c.reveal(key);
          c.go(key);
        }}
        onOpenFolderMenu={(key, e) =>
          c.pop({
            kind: "folder",
            row: derived.folderIndex.get(key)!,
            path: derived.pathLabel(key),
            point: c.at(e),
          })
        }
        onCreateFolder={() => c.folderEditor()}
        onToggleFolder={(key) =>
          c.setCollapsed((old) =>
            old.includes(key)
              ? old.filter((item) => item !== key)
              : [...old, key],
          )
        }
        onOpenSettings={() => {
          c.choosePage("general");
          c.setModal("settings");
        }}
        reminderLabel={m.reminders}
        pastCount={derived.past.length}
        onOpenAlarms={() => {
          c.updateNow(Date.now());
          c.setModal("alarms");
        }}
      />
      <div className="workspace" hidden={c.modal === "settings"}>
        <WorkspaceHeader
          side={c.side}
          t={t}
          crumb={derived.name(derived.current?.[2]) || "Storage"}
          title={derived.title}
          activity={derived.activity || derived.trash}
          modal={c.modal}
          hasSelected={!!c.selected}
          hasRows={!!derived.rows.length}
          nav={c.nav}
          view={c.view}
          validView={derived.validView}
          onShowSidebar={() => c.setSide(true)}
          onGo={c.go}
          onToggleDetails={() =>
            c.setSelectedId(c.selected ? null : derived.rows[0]?.id)
          }
        />
        <div className="body">
          <WorkspaceBody
            db={db}
            lang={c.lang}
            ru={derived.ru}
            t={t}
            live={live}
            title={derived.title}
            view={c.view}
            folder={derived.folder}
            current={derived.current}
            selectedId={c.selectedId}
            filter={c.filter}
            grid={c.grid}
            showGrid={c.grid && !derived.activity && !derived.trash}
            prefs={c.prefs}
            searching={derived.searching}
            filtersOpen={c.filtersOpen}
            filtersActive={derived.filtersActive}
            onToggleFilters={c.setFiltersOpen}
            searchFilters={c.searchFilters}
            invalidRange={derived.invalidRange}
            savedIndex={c.savedIndex}
            unpinLabel={m.removeSavedSearch}
            folderLabel={m.editFolder}
            filesPage={derived.filesPage}
            organizing={c.organizing}
            container={c.container}
            fileLayout={c.fileLayout}
            board={derived.board}
            calendar={derived.calendar}
            selectedDay={c.selectedDay}
            activity={derived.activity}
            trash={derived.trash}
            focusPage={derived.focusPage}
            focusView={<FocusView focus={c.focusTimer} cards={db.items} onOpenCard={c.openRelated} lang={c.lang} ru={derived.ru} />}
            tasksModeBar={c.view === "tasks" && !derived.searching ? (
              <div className="fileModes">
                <button type="button" aria-pressed={c.tasksMode === "all"} onClick={() => c.setTasksMode("all")}>{derived.ru ? "Все задачи" : "All tasks"}</button>
                <button type="button" aria-pressed={c.tasksMode === "unsorted"} onClick={() => c.setTasksMode("unsorted")}>{derived.ru ? "Нерассортированные" : "Unsorted"}{derived.unsortedTasksCount > 0 ? ` (${derived.unsortedTasksCount})` : ""}</button>
              </div>
            ) : null}
            trashView={<TrashView />}
            showingDuplicates={derived.showingDuplicates}
            duplicates={derived.duplicates}
            rows={derived.rows}
            groups={derived.groups}
            folderIndex={derived.folderIndex}
            inboxInfo={c.inboxInfo}
            dragging={c.dragging}
            writing={c.writing}
            busy={c.busy}
            quick={c.quick}
            quickKind={c.quickKind}
            shortcuts={c.shortcuts}
            previewToken={previewToken}
            selection={c.selection}
            drag={c.drag}
            author={derived.author}
            folderName={derived.name}
            pathLabel={derived.pathLabel}
            date={derived.date}
            when={derived.when}
            reminderTime={derived.reminderTime}
            validView={derived.validView}
            at={c.at}
            setDragging={c.setDragging}
            onImportFiles={(list) => c.importFiles(list)}
            onNewCard={() => c.edit()}
            onSwitchFiles={(key) => {
              c.selection.clear();
              c.setSelectedId(null);
              c.setFilter(9);
              c.chooseFileFolder(key);
            }}
            onSearchFiltersChange={c.setSearchFilters}
            onSelect={c.setSelectedId}
            onAsk={c.ask}
            onCommit={mutations.commit}
            onMoveFiles={bulk.moveFiles}
            onTrashFiles={bulk.trashFiles}
            onConfigureFileLayout={async (layout) => {
              if (live) c.applyRemote(await api("fileLayout", layout));
              else if (
                !(await c.save(
                  {
                    ...db,
                    fileLayout: { ...layout, version: layout.version + 1 },
                  },
                  true,
                ))
              )
                throw Error(m.saveFailed);
            }}
            onConfigureBoardLayout={async (layout) => {
              if (live) c.applyRemote(await api("boardLayout", layout));
              else if (
                !(await c.save(
                  {
                    ...db,
                    boardLayout: { ...layout, version: layout.version + 1 },
                  },
                  true,
                ))
              )
                throw Error(m.saveFailed);
            }}
            onSelectDay={c.selectDay}
            onFilterChange={c.setFilter}
            onSaveQuery={c.saveQuery}
            onGridChange={c.setGrid}
            onPop={c.pop}
            onAskRemove={() => bulk.askRemove()}
            onEditFolder={(key) => c.folderEditor(key)}
            onOpenActivityDest={(dest, cardId) => {
              c.reveal(dest);
              c.go(dest);
              if (cardId) c.setSelectedId(cardId);
            }}
            onReviewEvent={c.reviewEvent}
            onRecoverCopy={async (seq) => {
              try {
                const old = await api("previous", { seq });
                c.edit({ ...old, id: uid(), time: undefined, author: "You" });
              } catch (e) {
                c.setError(e.message);
              }
            }}
            onUndo={mutations.undo}
            onCopyIds={c.copyIds}
            onQuickChange={c.setQuick}
            onExpandQuick={c.expandQuick}
            onQuickAttachClick={() => {
              c.expandQuick();
              setTimeout(() => c.chooser.current?.click(), 30);
            }}
            onAddQuick={() => void c.addQuick()}
            onToggleQuickKind={() =>
              c.setOverrideKind(c.quickKind === 31 ? 32 : 31)
            }
          />
          <CardDetailsSlot />
        </div>
      </div>
      {c.popup && !c.writing && (
        <AppPopup
          popup={c.popup}
          ru={derived.ru}
          t={t}
          moreLabel={m.moreActions}
          paletteLabel={m.commandsPalette}
          filterLabel={m.searchFilters}
          savedLabel={m.savedSearches}
          moveLabel={m.moveToFolder}
          folderLabel={m.editFolder}
          removeFavorite={m.removeFavorite}
          shortcuts={c.shortcuts}
          searches={c.searches}
          views={sidebarViews}
          icons={icons}
          labels={derived.labels}
          folders={db.folders}
          folderIndex={derived.folderIndex}
          favorites={c.favorites}
          items={db.items}
          pickedCards={[...c.selection.picked.values()]}
          side={c.side}
          searchLabel={derived.searchLabel}
          pathLabel={derived.pathLabel}
          reveal={c.reveal}
          go={c.go}
          edit={c.edit}
          folderEditor={c.folderEditor}
          focusSearch={() => {
            c.setSide(true);
            setTimeout(() => c.input.current?.focus(), 30);
          }}
          openFilters={() => c.setFiltersOpen(true)}
          toggleSidebar={() => c.setSide(!c.side)}
          openSettings={(page) => {
            c.choosePage(page);
            c.setModal("settings");
          }}
          openSavedSearch={c.openSavedSearch}
          openTrash={() => c.go("trash")}
          selectCard={c.setSelectedId}
          moveSelected={bulk.moveSelected}
          askRemove={bulk.askRemove}
          toggleFavorite={folderActions.toggleFavorite}
          setFolderDeletion={c.setFolderDeletion}
          moveCard={mutations.moveCard}
          commit={mutations.commit}
          pop={c.pop}
          selectedCard={c.selected}
          onCopyId={(id) => c.copyIds([id])}
          onCopyAiContext={c.copyAiContext}
          onStartFocus={(mins) => { c.focusTimer.start(mins, false); c.go("focus"); }}
          onError={c.setError}
          onQuickSearch={(term) => {
            c.setQ(term);
            c.setFilter(9);
            c.setSelectedId(null);
          }}
        />
      )}
      <AppModals
        db={db}
        lang={c.lang}
        ru={derived.ru}
        t={t}
        modal={c.modal}
        busy={c.busy}
        confirmation={c.confirmation}
        reviewSeq={c.reviewSeq}
        folderDeletion={c.folderDeletion}
        folderDeletionIssue={folderActions.folderDeletionIssue}
        settingsPage={c.settingsPage}
        prefs={c.prefs}
        desktop={c.desktop}
        inboxInfo={c.inboxInfo}
        deliveryError={c.deliveryError ?? undefined}
        shortcuts={c.shortcuts}
        labels={derived.labels}
        folderLabel={m.editFolder}
        reminderLabel={m.reminders}
        paletteLabel={m.commandsPalette}
        alarms={derived.alarms}
        past={derived.past}
        upcoming={derived.upcoming}
        draft={c.draft}
        missingDestination={c.missingDestination}
        original={c.original}
        chooser={c.chooser}
        validDestination={derived.validDestination}
        pathTo={derived.pathTo}
        pathLabel={derived.pathLabel}
        folderName={derived.name}
        reminderTime={derived.reminderTime}
        ask={c.ask}
        reviewEvent={c.reviewEvent}
        setFolderDeletion={c.setFolderDeletion}
        setModal={c.setModal} setSelectedId={c.setSelectedId}
        setShortcuts={c.setShortcuts} setLanguage={c.setLang}
        setError={c.setError} setDraft={c.setDraft}
        setMissingDestination={c.setMissingDestination}
        choosePage={c.choosePage} togglePref={c.togglePref}
        selectDay={c.selectDay} go={c.go} resetNav={c.resetNav} edit={c.edit}
        applyRemote={c.applyRemote} change={c.change} save={c.save}
        deleteFolder={folderActions.deleteFolder} commit={mutations.commit}
        attach={mutations.attach} submit={mutations.submit}
        downloadAttachment={mutations.downloadAttachment}
      />
      <AppToast toast={c.toast} onDismiss={c.dismissToast} />
    </main>
  );
}
