export function normalizeTags(values: string[]) {
  const tags = values.map((value) =>
    value.trim().replace(/^#+/, "").trim().normalize("NFC").toLowerCase(),
  );
  return [...new Set(tags.filter(Boolean))];
}

export function validTags(tags: string[]) {
  return (
    tags.length <= 32 &&
    tags.every((tag) => tag.length <= 64 && !/[,\r\n]/.test(tag))
  );
}

export const tagError = {
  en: "Use up to 32 tags, each up to 64 characters, separated by commas.",
  ru: "Укажите до 32 тегов через запятую, не более 64 символов в каждом.",
};
