/** Decide whether a user-asked calendar write updates, creates, or stops. */
export function calendarWritePlan(input: {
  permission: "granted" | "denied";
  hasEventId: boolean;
  eventStillExists: boolean;
}): "update" | "create" | "denied" {
  if (input.permission !== "granted") {
    return "denied";
  }
  if (input.hasEventId && input.eventStillExists) {
    return "update";
  }
  return "create";
}
