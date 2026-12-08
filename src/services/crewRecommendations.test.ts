import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { mergeRolePermissions, PERMISSION_LABELS, type CrewPermissionKey } from "../types/crew";
import {
  buildCrewRecommendations,
  explainChosenRoles,
  prefillCrewRecommendation,
  reviewCrewInvite,
  roleHasPermission,
  type AppFavoriteContact,
  type CrewRosterPerson
} from "./crewRecommendations";

const here = dirname(fileURLToPath(import.meta.url));

const contacts: AppFavoriteContact[] = [
  { id: "mum", name: "Mum", email: "mum@example.com", phone: "07700900111", appFavorite: true },
  { id: "sam", name: "Sam", phone: "07700900222", appFavorite: true },
  { id: "jo", name: "Jo", appFavorite: true },
  { id: "phone-star", name: "Phone Star", phone: "07700900333", deviceFavorite: true },
  { id: "alex", name: "Alex", email: "alex@example.com" }
];

describe("buildCrewRecommendations", () => {
  it("uses in-app stars and leaves phone favourites out", () => {
    const recommended = buildCrewRecommendations(contacts, ["mum", "sam", "jo"], []);
    expect(recommended.map((person) => person.name)).toEqual(["Jo", "Mum", "Sam"]);
    expect(recommended.find((person) => person.name === "Mum")?.detail).toBe("email");
    expect(recommended.find((person) => person.name === "Sam")?.detail).toBe("phone");
    expect(recommended.find((person) => person.name === "Jo")?.detail).toBe("missing");
  });

  it("does not invent people when there are no in-app stars", () => {
    const plain = contacts.map(({ appFavorite: _star, ...contact }) => contact);
    expect(buildCrewRecommendations(plain, [], [])).toEqual([]);
    expect(buildCrewRecommendations([{ id: "missing", name: "Nobody" }], ["not-on-this-phone"], [])).toEqual([]);
  });

  it("leaves out accepted members and labels pending invites", () => {
    const members: CrewRosterPerson[] = [
      { name: "Mum", email: "mum@example.com", status: "accepted" },
      { name: "Sam", phone: "07700900222", status: "sent" },
      { name: "Jo", status: "expired" }
    ];
    const recommended = buildCrewRecommendations(contacts, ["mum", "sam", "jo"], members);
    expect(recommended.map((person) => person.name)).toEqual(["Jo", "Sam"]);
    expect(recommended.find((person) => person.name === "Sam")).toMatchObject({
      pending: true,
      pendingLabel: "Invite already sent"
    });
    expect(recommended.find((person) => person.name === "Jo")?.pendingLabel).toBe("Earlier invite expired");
  });
});

describe("prefillCrewRecommendation", () => {
  it("fills available details and does not grant access", () => {
    const mum = buildCrewRecommendations(contacts, ["mum"], []).find((person) => person.name === "Mum");
    expect(mum).toBeDefined();
    const prefill = prefillCrewRecommendation(mum!);
    expect(prefill).toEqual({
      memberName: "Mum",
      contact: "mum@example.com",
      method: "email",
      missingDetail: false,
      pending: false,
      createsMembership: false,
      grantsAccess: false
    });
    expect(prefill).not.toHaveProperty("permissions");
    expect(prefill).not.toHaveProperty("inviteStatus");
  });

  it("keeps a name when email and phone are missing", () => {
    const jo = buildCrewRecommendations(contacts, ["jo"], []).find((person) => person.name === "Jo");
    expect(jo).toBeDefined();
    const prefill = prefillCrewRecommendation(jo!);
    expect(prefill.memberName).toBe("Jo");
    expect(prefill.contact).toBe("");
    expect(prefill.method).toBe("link");
    expect(prefill.missingDetail).toBe(true);
    expect(prefill.grantsAccess).toBe(false);
    expect(prefill.createsMembership).toBe(false);
  });
});

describe("explainChosenRoles", () => {
  it("describes Anchor from the real permission map", () => {
    const text = explainChosenRoles(["anchor"]).toLowerCase();
    expect(text).toContain("anchor");
    for (const key of Object.keys(PERMISSION_LABELS) as CrewPermissionKey[]) {
      const label = PERMISSION_LABELS[key].toLowerCase();
      if (roleHasPermission("anchor", key)) {
        expect(text).toContain(label);
      }
    }
    expect(text).not.toContain("invite crew members");
    expect(text).not.toContain("view medication nudges");
    expect(text).toContain("after they accept");
  });

  it("describes a single chosen role and mentions consent for sensitive access", () => {
    const cheer = explainChosenRoles(["cheerleader"]).toLowerCase();
    expect(cheer).toContain("send encouragement");
    expect(cheer).toContain("view progress");
    expect(cheer).not.toContain("view nudges");
    const captain = explainChosenRoles(["captain"]);
    expect(captain).toContain("Sensitive access stays off until you give consent and they accept.");
    expect(roleHasPermission("captain", "inviteCrewMembers")).toBe(true);
  });
});

describe("reviewCrewInvite", () => {
  const members: CrewRosterPerson[] = [
    { name: "Mum", email: "mum@example.com", status: "accepted" },
    { name: "Sam", phone: "07700900222", status: "sent" }
  ];

  it("blocks a duplicate of an accepted member or a pending invite", () => {
    expect(
      reviewCrewInvite({
        memberName: "Mum",
        contact: "mum@example.com",
        method: "email",
        roles: ["anchor"],
        members
      }).canSend
    ).toBe(false);
    const pending = reviewCrewInvite({
      memberName: "Sam",
      contact: "07700900222",
      method: "sms",
      roles: ["cheerleader"],
      members
    });
    expect(pending.canSend).toBe(false);
    expect(pending.reason).toMatch(/already waiting/i);
  });

  it("allows a reviewed manual invite for someone new", () => {
    const review = reviewCrewInvite({
      memberName: "Riley",
      contact: "riley@example.com",
      method: "email",
      roles: ["observer"],
      members
    });
    expect(review.canSend).toBe(true);
    expect(review.explanation.toLowerCase()).toContain("view nudges");
    expect(review.explanation.toLowerCase()).not.toContain("edit nudges");
  });

  it("explains the permissions that will be sent, including a change from the role default", () => {
    const permissions = { ...mergeRolePermissions(["anchor"]), viewNudges: false, sendEncouragement: true };
    const review = reviewCrewInvite({
      memberName: "Riley",
      contact: "riley@example.com",
      method: "email",
      roles: ["anchor"],
      members: [],
      permissions
    });
    expect(review.explanation.toLowerCase()).toContain("send encouragement");
    expect(review.explanation.toLowerCase()).not.toContain("view nudges");
  });

  it("asks for a contact detail instead of inventing one", () => {
    const review = reviewCrewInvite({
      memberName: "Jo",
      contact: "",
      method: "email",
      roles: ["anchor"],
      members: []
    });
    expect(review.canSend).toBe(false);
    expect(review.reason).toMatch(/email or mobile/i);
  });
});

describe("Crew hub", () => {
  it("keeps Invite as the Crew action and does not add Ask for help", () => {
    const source = readFileSync(join(here, "../screens/CrewHubScreen.tsx"), "utf8");
    expect(source).toContain("Invite");
    expect(source).not.toMatch(/Ask for help/);
  });
});
