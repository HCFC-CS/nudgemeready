import { StyleSheet, View } from "react-native";

import {
  APPOINTMENT_REMINDER_OPTIONS,
  type AppointmentReminderOption
} from "../services/appointmentReminders";
import { spacing } from "../theme/theme";
import { DateTimeFields } from "./DateTimeFields";
import { CategoryChip } from "./NudgeComponents";
import { AppText } from "./Text";

type Props = {
  kind: "appointment" | "event";
  selected: AppointmentReminderOption[];
  onChange: (next: AppointmentReminderOption[]) => void;
  customDate: string;
  customTime: string;
  onCustomDateChange: (value: string) => void;
  onCustomTimeChange: (value: string) => void;
};

export function PreReminderChips({
  kind,
  selected,
  onChange,
  customDate,
  customTime,
  onCustomDateChange,
  onCustomTimeChange
}: Props) {
  const cue =
    kind === "event"
      ? "Gentle cues before the event. Snooze or skip anytime."
      : "Gentle cues before the appointment. Snooze or skip anytime.";

  return (
    <View style={styles.section}>
      <AppText variant="small">Reminder</AppText>
      <AppText variant="muted">{cue}</AppText>
      <View style={styles.chips}>
        {APPOINTMENT_REMINDER_OPTIONS.map((option) => (
          <CategoryChip
            key={option}
            label={option}
            selected={selected.includes(option)}
            onPress={() =>
              onChange(selected.includes(option) ? selected.filter((item) => item !== option) : [...selected, option])
            }
          />
        ))}
      </View>
      {selected.includes("Custom") ? (
        <DateTimeFields
          dateLabel="Custom reminder date"
          timeLabel="Custom reminder time"
          date={customDate}
          onDateChange={onCustomDateChange}
          time={customTime}
          onTimeChange={onCustomTimeChange}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.sm
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  }
});
