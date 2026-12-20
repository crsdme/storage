import { readFile, stat } from "node:fs/promises";
import { parentPort, workerData } from "node:worker_threads";

const maxFileSize = 32 * 1024 * 1024;
const maxXmlSize = 4 * 1024 * 1024;
const maxTextLength = 250_000;

function decode(bytes: Buffer) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe)
    return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff)
    return new TextDecoder("utf-16be").decode(bytes);
  if (bytes.includes(0)) return "";
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1251").decode(bytes);
  }
}

async function pdfText(bytes: Buffer) {
  const { getDocument } = await import("unpdf/pdfjs");
  const task = getDocument({
    data: new Uint8Array(bytes),
    useWorkerFetch: false,
    useSystemFonts: false,
    disableFontFace: true,
    useWasm: false,
    verbosity: 0,
  });
  try {
    const document = await task.promise;
    let text = "";
    for (let number = 1; number <= Math.min(document.numPages, 200); number++) {
      const page = await document.getPage(number);
      const { items } = await page.getTextContent();
      for (const item of items) {
        if ("str" in item) text += item.str + (item.hasEOL ? "\n" : " ");
        if (text.length >= maxTextLength) return text;
      }
      page.cleanup();
      text += "\n";
    }
    return text;
  } finally {
    await task.destroy();
  }
}

async function docxText(bytes: Buffer) {
  const [{ fromBufferPromise }, { SaxesParser }] = await Promise.all([
    import("yauzl"),
    import("saxes"),
  ]);
  const zip = await fromBufferPromise(bytes, {
    lazyEntries: true,
    autoClose: false,
  });
  try {
    for await (const entry of zip.eachEntry()) {
      if (entry.fileName !== "word/document.xml") continue;
      if (entry.uncompressedSize > maxXmlSize) return "";
      const stream = await zip.openReadStreamPromise(entry);
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of stream) {
        size += chunk.length;
        if (size > maxXmlSize) return "";
        chunks.push(chunk);
      }
      const parser = new SaxesParser({ xmlns: true });
      const word = (uri: string) =>
        uri ===
          "http://schemas.openxmlformats.org/wordprocessingml/2006/main" ||
        uri === "http://purl.oclc.org/ooxml/wordprocessingml/main";
      let text = "",
        inText = false;
      parser.on("doctype", () => {
        throw Error("Unexpected DOCX document type");
      });
      parser.on("opentag", (tag) => {
        if (!word(tag.uri)) return;
        if (tag.local === "t") inText = true;
        if (
          ["tab", "br", "cr"].includes(tag.local) &&
          text.length < maxTextLength
        )
          text += " ";
      });
      parser.on("text", (value) => {
        if (inText && text.length < maxTextLength) text += value;
      });
      parser.on("closetag", (tag) => {
        if (!word(tag.uri)) return;
        if (tag.local === "t") inText = false;
        if (tag.local === "p" && text.length < maxTextLength) text += "\n";
      });
      parser.write(decode(Buffer.concat(chunks))).close();
      return text;
    }
    return "";
  } finally {
    zip.close();
  }
}

async function extract() {
  const { path, format } = workerData as { path: string; format: string };
  if ((await stat(path)).size > maxFileSize) return "";
  const bytes = await readFile(path);
  const text =
    format === "pdf"
      ? await pdfText(bytes)
      : format === "docx"
        ? await docxText(bytes)
        : decode(bytes);
  return text
    .replace(/\0/g, "")
    .normalize("NFC")
    .toLowerCase()
    .slice(0, maxTextLength);
}

parentPort?.postMessage(await extract().catch(() => ""));
