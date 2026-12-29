import { DateField } from "./date-field";
import { localTime } from "../features/calendar/calendar";

export function DateTimeField({
  label,
  value,
  russian,
  change,
}: {
  label: string;
  value: string;
  russian: boolean;
  change: (next: string) => void;
}) {
  const localVal = value ? localTime(value) : "";
  return (
    <DateField
      alarm
      bare
      label={label}
      value={localVal}
      russian={russian}
      change={(v) => change(v ? new Date(v).toISOString() : "")}
    />
  );
}
