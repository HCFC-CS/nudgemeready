import { describe, expect, it } from "vitest";

import { isFieldEditable, isMutationDisabled } from "./itemPermissions";

describe("edit restrictions", () => {
  it("does not let disabled={false} bypass a lock on a mutation control", () => {
    expect(isMutationDisabled(false, false)).toBe(true);
    expect(isMutationDisabled(undefined, false)).toBe(true);
    expect(isMutationDisabled(false, true)).toBe(false);
    expect(isMutationDisabled(true, true)).toBe(true);
    expect(isMutationDisabled(false, undefined)).toBe(false);
  });

  it("does not let editable={true} reopen a locked field", () => {
    expect(isFieldEditable(true, false)).toBe(false);
    expect(isFieldEditable(undefined, false)).toBe(false);
    expect(isFieldEditable(true, true)).toBe(true);
    expect(isFieldEditable(false, undefined)).toBe(false);
  });
});
