import type { Folder, Snapshot } from "../../../packages/contracts";
export {
  locales,
  getMessages,
  getIntlLocale,
  formatMessage,
  t,
  type Messages,
  type MessageKey,
} from "../locales";
export const day = (offset = 0) => {
  let d = new Date();
  d.setDate(d.getDate() + offset);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
};
export function seed(): Snapshot {
  const folders: Folder[] = [
    ["studio", "Design studio"],
    ["brand", "Brand assets", "studio"],
    ["web", "Website", "studio"],
    ["work", "Work"],
    ["ideas", "Ideas"],
    ["personal", "Personal"],
  ];
  const rows: [
    string,
    number,
    string,
    string,
    number,
    number?,
    number?,
    string?,
    number?,
  ][] = [
    [
      "Alpine — visual direction",
      32,
      "A quiet mountain landscape for the Alpine launch. Keep the warm light, layered silhouettes and a soft grain texture.",
      "studio",
      0,
      1,
      1,
      "Codex",
    ],
    [
      "Launch checklist",
      31,
      "Review the landing page, check mobile layouts and prepare the final assets.",
      "studio",
      0,
      1,
      0,
      "You",
      0,
    ],
    [
      "Review homepage layout",
      31,
      "Check navigation and spacing at tablet widths.",
      "studio",
      0,
      0,
      1,
      "You",
      0,
    ],
    [
      "Color explorations",
      32,
      "Explore shades of cobalt and violet against a neutral background.",
      "studio",
      0,
      0,
      0,
      "Codex",
    ],
    [
      "Dune landscape.svg",
      33,
      "Alternative cover for the campaign.",
      "studio",
      1,
    ],
    [
      "Typography guidelines",
      32,
      "Headings in semibold. Use regular weight and generous spacing for long passages.",
      "studio",
      1,
    ],
    [
      "Export social assets",
      31,
      "Prepare square and landscape versions.",
      "studio",
      2,
      0,
      0,
      "You",
      2,
    ],
    ["Ocean study.svg", 33, "Cool palette reference.", "studio", 3],
    ["Studio logotype", 32, "Primary wordmark.", "brand", 1],
    ["Navigation structure", 32, "Home, work, about, contact.", "web", 2],
    [
      "Plan next sprint",
      31,
      "Collect open questions.",
      "work",
      1,
      0,
      0,
      "You",
      1,
    ],
    ["Reading list", 32, "Designing with type.", "personal", 2],
    ["Photo journal", 32, "A daily photo project.", "ideas", 1],
    ["Meeting notes", 32, "Confirm the next review date.", "inbox", 0],
  ];
  const items = rows.map(
    ([name, type, body, folder, days, pin, star, author = "You", due], id) => ({
      id: id + 1,
      name,
      type,
      body,
      folder,
      pin: !!pin,
      star: !!star,
      author,
      due: due != null ? day(due) : "",
      time: Date.now() - days * 86400000 - (id + 1) * 1260000,
      files: [0, 4, 7].includes(id)
        ? [{ name: id ? name : "Alpine.svg", art: id }]
        : [],
    }),
  );
  return {
    items,
    folders,
    events: items.map((x) => ({ ...x, files: undefined, action: 50 })),
    undo: null,
  };
}
export function art(n: number) {
  const [a, b, c, d, e] =
    n === 4
      ? ["#a54743", "#ffca82", "#da6949", "#a73d35", "#572335"]
      : n === 7
        ? ["#155562", "#9be5dc", "#3a979d", "#1d616f", "#102e47"]
        : ["#6669aa", "#ffc58f", "#926897", "#544478", "#222346"];
  let paths = "";
  for (let j = 0; j < 4; j++) {
    let p = "M0 300";
    for (let i = 0; i <= 600; i += 2) {
      let x = i / 600,
        y =
          134 +
          j * 39 +
          Math.sin(x * 9 + j * 1.4) * 28 +
          Math.sin(x * 21 + j * 3) * 11 +
          Math.cos(x * 41 + j) * 4 +
          Math.sin(i * 9) * 2;
      p += " L" + i + " " + Math.round(y);
    }
    paths +=
      '<path d="' +
      p +
      ' L600 310 H0Z" fill="' +
      [c, d, e, "#101527"][j] +
      '"/>';
  }
  return (
    "data:image/svg+xml;charset=utf-8," +
    encodeURIComponent(
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${a}"/><stop offset=".54" stop-color="${b}"/></linearGradient><filter id="g"><feTurbulence baseFrequency=".52" numOctaves="3" stitchTiles="stitch"/></filter></defs><path fill="url(#s)" d="M0 0H600V300H0Z"/><circle cx="374" cy="101" r="49" fill="#fff0bd"/>${paths}<path filter="url(#g)" opacity=".17" d="M0 0H600V300H0Z"/></svg>`,
    )
  );
}
