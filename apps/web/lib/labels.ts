import type { Card, LabelColor } from "../../../packages/contracts";

export const colorPalette = {
  red: ["#ff7979", "Red", "Красный"],
  yellow: ["#f4c453", "Yellow", "Жёлтый"],
  green: ["#53ce96", "Green", "Зелёный"],
  blue: ["#76a8ff", "Blue", "Синий"],
  purple: ["#ba92ff", "Purple", "Фиолетовый"],
} as const;

export function colorName(color: LabelColor, ru: boolean) {
  return colorPalette[color][ru ? 2 : 1];
}

export function repeatName(value: NonNullable<Card["repeat"]>, ru: boolean) {
  return {
    daily: ru ? "Ежедневно" : "Daily",
    weekly: ru ? "Еженедельно" : "Weekly",
    monthly: ru ? "Ежемесячно" : "Monthly",
  }[value];
}
