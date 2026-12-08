import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { useBudget } from "../hooks/useBudget";
import { useReadyPacks } from "../hooks/useReadyPacks";
import { addNudgeToMyMoney } from "../services/commitmentLinks";
import { civilToDisplay, displayToCivil } from "../services/civilDate";
import { commitmentTemplatesForPacks, packHonesty } from "../services/ready4PackExperience";
import { parseMoneyToMinor } from "../services/budgetMoney";
import type { CostDraft, NudgeItem } from "../types/nudge";
import { colors, spacing } from "../theme/theme";
import { DatePickerField } from "./DatePickerField";
import { Field } from "./FormControls";
import { FrequencyDropdown } from "./FrequencyDropdown";
import { SecondaryButton, SoftCard } from "./NudgeComponents";
import { AppText } from "./Text";

const FREQUENCIES = [
  { value: "one_off", label: "One-off" },
  { value: "weekly", label: "Every week" },
  { value: "fortnightly", label: "Every fortnight" },
  { value: "monthly", label: "Every month" },
  { value: "annually", label: "Every year" }
];

type Props = {
  nudge: NudgeItem;
  onChange: (patch: Partial<NudgeItem>) => void;
};

export function CommitmentDetailsCard({ nudge, onChange }: Props) {
  const { state, replaceBudgetState } = useBudget();
  const { packs, isInstalled } = useReadyPacks();
  const [open, setOpen] = useState(Boolean(nudge.eventDate || nudge.costDraft));
  const [notice, setNotice] = useState("");
  const installed = packs.filter((pack) => pack.kind === "content" && isInstalled(pack.id)).map((pack) => pack.id);
  const templates = commitmentTemplatesForPacks(installed);
  const draft: CostDraft = nudge.costDraft ?? { status: "unknown", amountMinor: null, frequency: "one_off" };
  const honesty = packHonesty(nudge.sourcePackId ?? "");

  function patch(next: Partial<NudgeItem>) {
    onChange(next);
  }

  function applyTemplate(id: string) {
    const template = templates.find((entry) => entry.id === id);
    if (!template) {
      return;
    }
    patch({
      subjectLabel: template.subjectPrompt ? nudge.subjectLabel : nudge.subjectLabel,
      costDraft: {
        ...draft,
        frequency: template.frequency,
        itemType: template.itemType,
        status: draft.amountMinor == null ? "unknown" : draft.status
      }
    });
    setNotice(template.subjectPrompt ? `Add the ${template.subjectPrompt.toLowerCase()} if it helps.` : "");
  }

  function addToMoney() {
    const result = addNudgeToMyMoney({
      state,
      nudge: { ...nudge, costDraft: draft },
      categoryKind: templates.find((entry) => entry.itemType === draft.itemType)?.categoryKind,
      itemType: draft.itemType
    });
    replaceBudgetState(result.state);
    patch({
      costDraft: {
        ...draft,
        status: draft.amountMinor == null ? "unknown" : draft.status === "unknown" ? "estimated" : draft.status
      }
    });
    setNotice(result.created ? "Added to My money. The same amount is not entered twice." : "Updated the same My money item.");
  }

  return (
    <SoftCard>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel="Optional date or cost"
        onPress={() => setOpen((value) => !value)}
        style={styles.summary}
      >
        <AppText variant="heading">Date or cost</AppText>
        <AppText variant="muted">{open ? "Hide" : "Optional"}</AppText>
      </Pressable>
      {honesty ? <AppText variant="muted">{honesty}</AppText> : null}
      {open ? (
        <View style={styles.body}>
          <AppText variant="muted">A reminder can stay as it is. Add a date or cost only if you want to.</AppText>
          <View style={styles.templates}>
            {templates.slice(0, 8).map((template) => (
              <Pressable
                key={template.id}
                accessibilityRole="button"
                accessibilityLabel={`Use ${template.label}`}
                onPress={() => applyTemplate(template.id)}
                style={styles.template}
              >
                <AppText>{template.label}</AppText>
              </Pressable>
            ))}
          </View>
          <DatePickerField
            label="Event or renewal date"
            value={nudge.eventDate ? civilToDisplay(nudge.eventDate) : ""}
            onChangeText={(value) => patch({ eventDate: displayToCivil(value) ?? undefined })}
          />
          <DatePickerField
            label="Expected payment date"
            value={draft.paymentDate ? civilToDisplay(draft.paymentDate) : ""}
            onChangeText={(value) =>
              patch({
                costDraft: { ...draft, paymentDate: displayToCivil(value) ?? undefined }
              })
            }
          />
          <Field
            label="Expected cost"
            value={draft.amountMinor == null ? "" : (draft.amountMinor / 100).toFixed(2)}
            onChangeText={(value) => {
              const amount = parseMoneyToMinor(value);
              patch({
                costDraft: {
                  ...draft,
                  amountMinor: amount,
                  status: amount == null ? "unknown" : "estimated"
                }
              });
            }}
            placeholder="Leave blank if unknown"
            keyboardType="decimal-pad"
          />
          <FrequencyDropdown
            value={draft.frequency ?? "one_off"}
            options={FREQUENCIES}
            onSelect={(value) => patch({ costDraft: { ...draft, frequency: value as CostDraft["frequency"] } })}
          />
          {templates.some((template) => template.subjectPrompt) ? (
            <Field
              label="Vehicle or subject"
              value={nudge.subjectLabel ?? ""}
              onChangeText={(value) => patch({ subjectLabel: value })}
              placeholder="Optional"
            />
          ) : null}
          <Field
            label="Provider or contact"
            value={nudge.providerName ?? ""}
            onChangeText={(value) => patch({ providerName: value })}
            placeholder="Optional"
          />
          <SecondaryButton onPress={addToMoney} accessibilityLabel="Add to My money">
            Add to My money
          </SecondaryButton>
          {notice ? (
            <AppText accessibilityLiveRegion="polite" variant="muted">
              {notice}
            </AppText>
          ) : null}
        </View>
      ) : null}
    </SoftCard>
  );
}

const styles = StyleSheet.create({
  summary: {
    minHeight: 44,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  body: { gap: spacing.sm, marginTop: spacing.sm },
  templates: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  template: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border
  }
});
