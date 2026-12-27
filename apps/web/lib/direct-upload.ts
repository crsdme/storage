import type { Attachment, Card } from "../../../packages/contracts";
import { live, token, uid } from "./api";

const MAX_DEMO_BYTES = 5 * 1024 * 1024;

function fallbackFileName(file: File): string {
  const name = file.name?.trim();
  if (name) return name;
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const ext = file.type?.startsWith("image/")
    ? "." + (file.type.split("/")[1]?.replace("jpeg", "jpg") || "png")
    : "";
  return `file-${stamp}${ext}`;
}

async function toAttachment(
  file: File,
  container?: string,
): Promise<Attachment> {
  const name = fallbackFileName(file);
  if (live) {
    const res = await fetch("/objects", {
      method: "PUT",
      headers: { Authorization: "Bearer " + token },
      body: file,
    });
    if (!res.ok) throw Error(await res.text());
    const meta = await res.json();
    return {
      name,
      ...meta,
      ...(container ? { container } : {}),
    };
  }
  if ((file.size ?? 0) > MAX_DEMO_BYTES) {
    throw Error("File is too large for demo mode (max 5 MB).");
  }
  const url = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(Error("Could not read file."));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(file);
  });
  return {
    name,
    url,
    ...(container ? { container } : {}),
  };
}

export async function uploadDirectToFolder(
  list: FileList,
  folder: string,
  container: string | undefined,
  commit: (card: Card) => Promise<boolean>,
): Promise<number> {
  const files = Array.from(list);
  let created = 0;
  for (const file of files) {
    const attachment = await toAttachment(file, container);
    const card: Card = {
      id: uid(),
      name: attachment.name,
      body: "",
      author: "You",
      folder,
      type: 33,
      due: "",
      files: [attachment],
    };
    if (await commit(card)) created++;
  }
  return created;
}
