import { msg, type MessageKey } from "../locales";
import type { Card, LabelColor } from "../../../packages/contracts";

export const colorPalette: Record<LabelColor, readonly [string, MessageKey]> = {
  red: ["#ff7979", "colorRed"],
  yellow: ["#f4c453", "colorYellow"],
  green: ["#53ce96", "colorGreen"],
  blue: ["#76a8ff", "colorBlue"],
  purple: ["#ba92ff", "colorPurple"],
};

export function colorName(color: LabelColor, ru: boolean) {
  return msg(ru)[colorPalette[color][1]];
}

export function repeatName(value: NonNullable<Card["repeat"]>, ru: boolean) {
  return {
    daily: msg(ru).daily,
    weekly: msg(ru).weekly,
    monthly: msg(ru).monthly,
  }[value];
}
