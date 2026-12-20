import type { PGlite, Transaction } from "@electric-sql/pglite";
import { Worker } from "node:worker_threads";

export async function setupAttachmentIndex(tx: Transaction) {
  const {
    rows: [schema],
  } = await tx.query<{ present: boolean }>(
    "select to_regclass('card_attachment_refs') is not null as present",
  );
  if (schema.present) return;
  await tx.exec(`
    create table attachment_text(hash text not null, format text not null, txt text,
      primary key(hash,format));
    create table card_attachment_refs(card_id uuid references cards(id) on delete cascade,
      hash text not null, format text not null, primary key(card_id,hash,format));
    create index attachment_ref_object on card_attachment_refs(hash,format);
    create index attachment_pending on attachment_text(hash,format) where txt is null;
    create index attachment_russian on attachment_text using gin(to_tsvector('russian',txt));
    create index attachment_english on attachment_text using gin(to_tsvector('english',txt));
    create index attachment_grams on attachment_text using gin(txt gin_trgm_ops);
    create index card_english on cards using gin(to_tsvector('english',txt));

    create function indexable_attachments(data jsonb) returns table(hash text,format text)
    language sql immutable as $$
      select distinct file->>'hash',
        case when ext in ('txt','md','markdown') then 'text' else ext end
      from jsonb_array_elements(case when jsonb_typeof(data->'files')='array' then data->'files' else '[]'::jsonb end) as files(file)
      cross join lateral (select lower(substring(file->>'name' from '[.]([^.]+)$')) as ext) kind
      where ext in ('txt','md','markdown','pdf','docx') and file->>'hash' ~ '^[a-f0-9]{64}$'
    $$;
    create function update_attachment_refs() returns trigger language plpgsql as $$
    begin
      if tg_op = 'UPDATE' and old.data->'files' is not distinct from new.data->'files' then
        return new;
      end if;
      delete from card_attachment_refs where card_id=new.id;
      insert into card_attachment_refs select new.id, f.* from indexable_attachments(new.data) f;
      insert into attachment_text(hash,format)
        select hash,format from card_attachment_refs where card_id=new.id
        on conflict do nothing;
      return new;
    end;
    $$;
    create trigger card_attachment_refs_change after insert or update of data on cards
      for each row execute function update_attachment_refs();

    insert into card_attachment_refs
      select c.id, f.* from cards c cross join lateral indexable_attachments(c.data) f;
    insert into attachment_text(hash,format)
      select distinct hash,format from card_attachment_refs;
  `);
}

export function attachmentIndex(
  db: PGlite,
  objectPath: (hash: string) => string,
) {
  let version = 0;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running: Promise<void> | undefined;
  let worker: Worker | undefined;
  let requested = false;

  async function extract(hash: string, format: string) {
    const active = new Worker(
      new URL("./attachment-text.mjs", import.meta.url),
      {
        workerData: { path: objectPath(hash), format },
        resourceLimits: { maxOldGenerationSizeMb: 128 },
      },
    );
    worker = active;
    const timeout = setTimeout(() => void active.terminate(), 20_000);
    try {
      return await new Promise<string>((resolve) => {
        active.once("message", resolve);
        active.once("error", () => resolve(""));
        active.once("exit", () => resolve(""));
      });
    } finally {
      clearTimeout(timeout);
      await active.terminate();
      worker = undefined;
    }
  }

  async function drain() {
    while (!stopped) {
      const {
        rows: [item],
      } = await db.query<{ hash: string; format: string }>(
        `select hash,format from attachment_text t where txt is null and exists (
           select 1 from card_attachment_refs r where r.hash=t.hash and r.format=t.format
         ) limit 1`,
      );
      if (!item || stopped) return;
      const text = await extract(item.hash, item.format);
      if (stopped) return;
      await db.query(
        "update attachment_text set txt=$3 where hash=$1 and format=$2",
        [item.hash, item.format, text],
      );
      if (text) version++;
    }
  }

  function wake() {
    if (stopped) return;
    requested = true;
    if (timer || running) return;
    timer = setTimeout(() => {
      timer = undefined;
      requested = false;
      running = drain()
        .catch(() => {
          // Database failures leave pending entries available for a later retry.
        })
        .finally(() => {
          running = undefined;
          if (requested) wake();
        });
    }, 100);
    timer.unref();
  }

  return {
    wake,
    revision: () => version,
    busy: () => !!running || !!timer,
    async close() {
      stopped = true;
      clearTimeout(timer);
      await worker?.terminate();
      await running;
    },
  };
}
