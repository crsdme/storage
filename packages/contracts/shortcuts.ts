export const defaults = {
  commands: "KeyK",
  search: "KeyF",
  newCard: "KeyN",
  sidebar: "KeyB",
  settings: "Comma",
  expandQuick: "Enter",
  saveEditor: "Enter",
} as const;
export type Command = keyof typeof defaults;
export type Shortcuts = Record<Command, string>;
export const commands = Object.keys(defaults) as Command[];
const bindingPattern = /^(Shift\+)?(Key[A-Z]|Comma|Enter)$/;

export function allowed(binding: string) {
  return bindingPattern.test(binding) && !/Key[ACVXYZ]$/.test(binding);
}

export function conflicts(
  shortcuts: Shortcuts,
  command: Command,
  binding: string,
) {
  return commands.some((other) => {
    if (other === command || shortcuts[other] !== binding) return false;
    return !(
      (command === "expandQuick" && other === "saveEditor") ||
      (command === "saveEditor" && other === "expandQuick")
    );
  });
}

export function parseShortcuts(input: unknown): Shortcuts | undefined {
  if (!input || typeof input !== "object" || Array.isArray(input))
    return undefined;
  const data = input as Record<string, unknown>;
  const shortcuts: Shortcuts = { ...defaults };
  for (const command of commands) {
    const binding = data[command];
    if (typeof binding !== "string" || !allowed(binding)) return undefined;
    shortcuts[command] = binding;
  }
  if (
    commands.some((command) =>
      conflicts(shortcuts, command, shortcuts[command]),
    )
  )
    return undefined;
  return shortcuts;
}
