/** Typed relationship. Dates and amounts stay on the records this points at. */
export type CommitmentLink = {
  id: string;
  nudgeItemId: string | null;
  plannerItemId: string | null;
  budgetItemId: string | null;
  eventDateField: "eventDate" | "dueDate" | "startDate" | null;
  createdAt: string;
  updatedAt: string;
  cancelledAt: string | null;
};
