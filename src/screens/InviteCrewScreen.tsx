import Ionicons from "@expo/vector-icons/Ionicons";
import { useNavigation } from "@react-navigation/native";
import { useEffect, useMemo, useState } from "react";
import { Linking, Pressable, ScrollView, Share, StyleSheet, View } from "react-native";

import { MultiRoleSelector, PermissionEditor } from "../components/CrewComponents";
import { PageHeader, PrimaryButton, SecondaryButton, SoftCard, CategoryChip } from "../components/NudgeComponents";
import { Screen } from "../components/Screen";
import { AppText } from "../components/Text";
import { useCrew } from "../hooks/useCrew";
import { useProfile } from "../hooks/useProfile";
import {
  buildCrewRecommendations,
  explainChosenRoles,
  prefillCrewRecommendation,
  reviewCrewInvite,
  type AppFavoriteContact,
  type CrewRecommendation
} from "../services/crewRecommendations";
import {
  getEmailInviteCopy,
  getSmsInviteCopy,
  getWhatsAppInviteCopy,
  getInviteMethodLabel
} from "../services/crewInvites";
import { loadDeviceContacts } from "../services/deviceContacts";
import { loadFavoriteContactKeys } from "../services/favoriteContactsStorage";
import {
  CONSENT_LABELS,
  SAFEGUARDING_MESSAGE,
  type ConsentType,
  type CrewPermissionKey,
  type CrewPermissionSet,
  crewRoleCopy,
  type CrewRole,
  type InviteMethod
} from "../types/crew";
import { mergeRolePermissions, SENSITIVE_PERMISSIONS } from "../types/crew";
import { colors, radii, spacing } from "../theme/theme";
import { Field } from "../components/FormControls";

type Step = "method" | "contact" | "profile" | "roles" | "permissions" | "confirm" | "sent";

const inviteMethods: InviteMethod[] = ["email", "sms", "whatsapp", "link"];

export function InviteCrewScreen() {
  const navigation = useNavigation();
  const { profile } = useProfile();
  const { activeProfile, sendInvitation, inviteableProfiles, canInviteToProfile, getCrewForProfile } = useCrew();
  const [step, setStep] = useState<Step>("method");
  const [method, setMethod] = useState<InviteMethod>("email");
  const [contact, setContact] = useState("");
  const [memberName, setMemberName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [targetProfileId, setTargetProfileId] = useState(
    canInviteToProfile(activeProfile.id) ? activeProfile.id : inviteableProfiles[0]?.id ?? activeProfile.id
  );
  const [roles, setRoles] = useState<CrewRole[]>(["anchor"]);
  const [permissions, setPermissions] = useState<CrewPermissionSet>(mergeRolePermissions(["anchor"]));
  const [consents, setConsents] = useState<ConsentType[]>([]);
  const [notice, setNotice] = useState("");
  const [sentInviteLink, setSentInviteLink] = useState("");
  const [favoriteKeys, setFavoriteKeys] = useState<string[]>([]);
  const [phoneContacts, setPhoneContacts] = useState<AppFavoriteContact[]>([]);
  const [contactsNote, setContactsNote] = useState("");
  const [contactsReady, setContactsReady] = useState(false);

  const supportableProfiles = inviteableProfiles;
  const crewPeople = getCrewForProfile(targetProfileId);
  const recommendations = useMemo(
    () =>
      buildCrewRecommendations(
        phoneContacts,
        favoriteKeys,
        crewPeople.map((member) => ({
          name: member.name,
          email: member.email,
          phone: member.phone,
          status: member.status
        }))
      ),
    [crewPeople, favoriteKeys, phoneContacts]
  );
  const roleExplanation = explainChosenRoles(roles, permissions);
  const trimmedContact = contact.trim();
  const sendMethod: InviteMethod =
    method === "link" && trimmedContact.includes("@")
      ? "email"
      : method === "link" && trimmedContact
        ? "sms"
        : method;
  const inviteReview = reviewCrewInvite({
    memberName,
    contact,
    method: sendMethod,
    roles,
    permissions,
    members: crewPeople.map((member) => ({
      name: member.name,
      email: member.email,
      phone: member.phone,
      status: member.status
    }))
  });

  useEffect(() => {
    let active = true;
    void (async () => {
      const [keys, loaded] = await Promise.all([loadFavoriteContactKeys(), loadDeviceContacts()]);
      if (!active) {
        return;
      }
      setFavoriteKeys(keys);
      setPhoneContacts(
        loaded.contacts.map((contact) => ({
          id: contact.id,
          name: contact.name,
          email: contact.email,
          phone: contact.phone,
          appFavorite: contact.appFavorite,
          deviceFavorite: contact.deviceFavorite
        }))
      );
      setContactsNote(loaded.granted ? "" : loaded.message ?? "");
      setContactsReady(true);
    })();
    return () => {
      active = false;
    };
  }, []);

  function chooseRecommendation(person: CrewRecommendation) {
    const prefill = prefillCrewRecommendation(person);
    setMemberName(prefill.memberName);
    setContact(prefill.contact);
    setMethod(prefill.method);
    if (prefill.pending) {
      setNotice("An invite is already waiting. Nothing new is sent until you review it.");
    } else if (prefill.missingDetail) {
      setNotice("Their name is filled in. Add an email or mobile number, or use a shareable link.");
    } else {
      setNotice("Details filled in. Nothing is sent until you review and send.");
    }
    setStep("contact");
  }

  function toggleRole(role: CrewRole) {
    setRoles((current) => {
      const next = current.includes(role) ? current.filter((entry) => entry !== role) : [...current, role];
      const safeRoles: CrewRole[] = next.length ? next : ["observer"];
      setPermissions(mergeRolePermissions(safeRoles));
      return safeRoles;
    });
  }

  function togglePermission(key: CrewPermissionKey) {
    setPermissions((current) => ({ ...current, [key]: !current[key] }));
  }

  function toggleConsent(type: ConsentType) {
    setConsents((current) => (current.includes(type) ? current.filter((entry) => entry !== type) : [...current, type]));
  }

  async function sendInvite() {
    const invitation = sendInvitation(
      {
        method: sendMethod,
        contact: sendMethod === "link" ? "manual-link" : contact.trim(),
        targetProfileId,
        roles,
        permissions,
        consents,
        relationship: relationship.trim() || "Crew member",
        memberName: memberName.trim() || contact.trim(),
        personalMessage: undefined
      },
      profile.name.trim() || "You"
    );

    setSentInviteLink(invitation.inviteLink);
    setNotice(
      `Invite waiting for ${memberName || contact || "them"}. Share the link when you’re ready. Opening email or messages does not mean it was delivered.`
    );
    setStep("sent");
  }

  async function shareInvite(channel: "email" | "sms" | "whatsapp" | "copy") {
    if (!sentInviteLink) {
      return;
    }
    const fakeInvite = {
      inviteLink: sentInviteLink,
      inviteMethod: sendMethod,
      id: "preview",
      invitedByUserId: "",
      invitedByName: profile.name,
      targetCrewId: "",
      targetProfileId: "",
      targetProfileName: "",
      membershipId: "preview-membership",
      proposedRoles: roles,
      proposedPermissions: permissions,
      proposedConsents: consents,
      status: "sent" as const,
      expiresAt: "",
      createdAt: "",
      updatedAt: ""
    };

    if (channel === "copy") {
      await Share.share({ message: getSmsInviteCopy(fakeInvite) });
      setNotice("Invite link ready to share.");
      return;
    }
    if (channel === "email") {
      const copy = getEmailInviteCopy(fakeInvite);
      await Linking.openURL(`mailto:${contact}?subject=${encodeURIComponent(copy.subject)}&body=${encodeURIComponent(copy.body)}`);
      return;
    }
    if (channel === "sms") {
      await Linking.openURL(`sms:${contact}?body=${encodeURIComponent(getSmsInviteCopy(fakeInvite))}`);
      return;
    }
    await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(getWhatsAppInviteCopy(fakeInvite))}`);
  }

  return (
    <Screen showTabMenu={false}>
      <PageHeader title="Invite someone to your Crew" subtitle="Your Crew are the people you trust to help you stay on track, feel supported and worry less." />
      <SoftCard>
        <AppText variant="muted">{SAFEGUARDING_MESSAGE}</AppText>
      </SoftCard>

      {step === "method" || step === "contact" ? (
        <RecommendedCrew
          ready={contactsReady}
          contactsNote={contactsNote}
          starredCount={favoriteKeys.length}
          recommendations={recommendations}
          onChoose={chooseRecommendation}
        />
      ) : null}
      {notice && step !== "sent" ? <AppText>{notice}</AppText> : null}

      {step === "method" ? (
        <View style={styles.section}>
          <AppText variant="heading">How should we send the invite?</AppText>
          <View style={styles.methodGrid}>
            {inviteMethods.map((entry) => (
              <Pressable
                key={entry}
                accessibilityRole="button"
                accessibilityLabel={getInviteMethodLabel(entry)}
                accessibilityState={{ selected: method === entry }}
                onPress={() => setMethod(entry)}
                style={[styles.methodCard, method === entry && styles.methodCardActive]}
              >
                <Ionicons
                  name={entry === "email" ? "mail-outline" : entry === "sms" ? "chatbox-outline" : entry === "whatsapp" ? "logo-whatsapp" : "link-outline"}
                  size={24}
                  color={method === entry ? colors.primaryDark : colors.mutedText}
                />
                <AppText variant="body" style={styles.methodLabel}>
                  {getInviteMethodLabel(entry)}
                </AppText>
              </Pressable>
            ))}
          </View>
          <PrimaryButton onPress={() => setStep(method === "link" ? "profile" : "contact")}>Continue</PrimaryButton>
        </View>
      ) : null}

      {step === "contact" ? (
        <View style={styles.section}>
          <Field label="Their name" value={memberName} onChangeText={setMemberName} placeholder="Name" />
          <Field
            label={
              method === "email" ? "Email address" : method === "link" ? "Email or mobile, if you have one" : "Mobile number"
            }
            value={contact}
            onChangeText={setContact}
            placeholder={method === "email" ? "name@example.com" : method === "link" ? "Optional" : "07..."}
          />
          <Field label="Relationship" value={relationship} onChangeText={setRelationship} placeholder="Parent, friend, therapist..." />
          {method !== "link" && !contact.trim() ? (
            <SecondaryButton onPress={() => setMethod("link")}>Use a shareable link instead</SecondaryButton>
          ) : null}
          <PrimaryButton onPress={() => setStep("profile")} disabled={method !== "link" && !contact.trim()}>
            Continue
          </PrimaryButton>
        </View>
      ) : null}

      {step === "profile" ? (
        <View style={styles.section}>
          <AppText variant="heading">Whose Crew is this for?</AppText>
          <AppText variant="muted">Only the main user or a Crew Captain can invite people into a crew.</AppText>
          <View style={styles.chips}>
            {supportableProfiles.map((entry) => (
              <CategoryChip
                key={entry.id}
                label={entry.isSelf ? "Me" : entry.name}
                selected={targetProfileId === entry.id}
                onPress={() => setTargetProfileId(entry.id)}
              />
            ))}
          </View>
          {!supportableProfiles.length ? (
            <AppText variant="muted">You can only invite for yourself, or a crew where you are Captain.</AppText>
          ) : null}
          <PrimaryButton onPress={() => setStep("roles")} disabled={!supportableProfiles.length}>
            Continue
          </PrimaryButton>
        </View>
      ) : null}

      {step === "roles" ? (
        <View style={styles.section}>
          <AppText variant="heading">What kind of support can they give?</AppText>
          <AppText variant="muted">
            You can choose more than one role and change this later. When they accept, they agree to the Crew
            Supporter Terms and get access to this person’s nudges only — not their own world unless they set up
            the app for themselves.
          </AppText>
          <MultiRoleSelector selectedRoles={roles} onToggle={toggleRole} />
          <AppText>{roleExplanation}</AppText>
          <PrimaryButton onPress={() => setStep("permissions")} disabled={!roles.length}>
            Continue
          </PrimaryButton>
        </View>
      ) : null}

      {step === "permissions" ? (
        <ScrollView contentContainerStyle={styles.section}>
          <AppText variant="heading">What can they see or help with?</AppText>
          <AppText variant="muted">You stay in control of what each Crew member can access.</AppText>
          <PermissionEditor permissions={permissions} onToggle={togglePermission} />
          {SENSITIVE_PERMISSIONS.some((key) => permissions[key]) ? (
            <View style={styles.section}>
              <AppText variant="heading">Sensitive access needs consent</AppText>
              <AppText variant="muted">Choose what they may see once consent is approved.</AppText>
              <View style={styles.chips}>
                {(Object.keys(CONSENT_LABELS) as ConsentType[]).map((type) => (
                  <CategoryChip
                    key={type}
                    label={CONSENT_LABELS[type]}
                    selected={consents.includes(type)}
                    onPress={() => toggleConsent(type)}
                  />
                ))}
              </View>
            </View>
          ) : null}
          <PrimaryButton onPress={() => setStep("confirm")}>Review invite</PrimaryButton>
        </ScrollView>
      ) : null}

      {step === "confirm" ? (
        <View style={styles.section}>
          <AppText variant="heading">Review this invite</AppText>
          <AppText>{memberName.trim() || "This person"}</AppText>
          <AppText variant="muted">
            {getInviteMethodLabel(sendMethod)}
            {sendMethod === "link" ? "" : trimmedContact ? ` · ${trimmedContact}` : ""}
          </AppText>
          <AppText>{roles.map((role) => crewRoleCopy[role].title).join(", ")}</AppText>
          <AppText>{inviteReview.explanation}</AppText>
          <AppText variant="muted">Nothing is shared until you send. They can accept or decline.</AppText>
          {inviteReview.reason ? <AppText>{inviteReview.reason}</AppText> : null}
          <PrimaryButton onPress={sendInvite} disabled={!inviteReview.canSend}>
            Send invite
          </PrimaryButton>
          <SecondaryButton onPress={() => setStep("permissions")}>Back</SecondaryButton>
        </View>
      ) : null}

      {step === "sent" ? (
        <View style={styles.section}>
          <SoftCard>
            <AppText variant="heading">Invite ready</AppText>
            {notice ? <AppText>{notice}</AppText> : null}
            <AppText variant="muted">
              This phone is holding the invite. Share the link yourself. They are not in the Crew until they accept,
              and this app does not keep a live shared list.
            </AppText>
          </SoftCard>
          <View style={styles.shareRow}>
            <SecondaryButton onPress={() => shareInvite("copy")}>Copy link</SecondaryButton>
            {sendMethod === "email" ? <SecondaryButton onPress={() => shareInvite("email")}>Open email</SecondaryButton> : null}
            {sendMethod === "sms" ? <SecondaryButton onPress={() => shareInvite("sms")}>Open SMS</SecondaryButton> : null}
            {sendMethod === "whatsapp" ? <SecondaryButton onPress={() => shareInvite("whatsapp")}>Open WhatsApp</SecondaryButton> : null}
          </View>
          <PrimaryButton onPress={() => navigation.goBack()}>Save</PrimaryButton>
        </View>
      ) : null}

      {step !== "method" && step !== "sent" ? (
        <SecondaryButton onPress={() => navigation.goBack()}>Cancel</SecondaryButton>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: spacing.md
  },
  methodGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  methodCard: {
    flexGrow: 1,
    flexBasis: "45%",
    minHeight: 48,
    alignItems: "center",
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    backgroundColor: colors.card
  },
  methodCardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primarySoft
  },
  methodLabel: {
    textAlign: "center"
  },
  chips: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  shareRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm
  },
  recommendation: {
    minHeight: 48,
    padding: spacing.md,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.borderLight,
    borderRadius: radii.lg,
    backgroundColor: colors.card
  }
});

function RecommendedCrew({
  ready,
  contactsNote,
  starredCount,
  recommendations,
  onChoose
}: {
  ready: boolean;
  contactsNote: string;
  starredCount: number;
  recommendations: CrewRecommendation[];
  onChoose: (person: CrewRecommendation) => void;
}) {
  return (
    <View style={styles.section} accessibilityRole="summary">
      <AppText variant="heading">Recommended Crew</AppText>
      <AppText variant="muted">
        People you have starred in Nudge me Ready. Choosing someone fills in the invite. Nothing is sent until you
        review it.
      </AppText>
      {!ready ? <AppText variant="muted">Looking for people you have starred…</AppText> : null}
      {ready && contactsNote ? <AppText variant="muted">{contactsNote}</AppText> : null}
      {ready && !contactsNote && !recommendations.length ? (
        <AppText variant="muted">
          {starredCount
            ? "Starred people could not be matched to a name on this phone. You can still type an invite."
            : "Star someone from a contact search to see them here. You can still type an invite."}
        </AppText>
      ) : null}
      {recommendations.map((person) => {
        const detail = person.email || person.phone || "No email or number yet";
        const label = person.pendingLabel
          ? `${person.name}, ${detail}. ${person.pendingLabel}`
          : `Choose ${person.name}, ${detail}`;
        return (
          <Pressable
            key={person.key}
            accessibilityRole="button"
            accessibilityLabel={label}
            accessibilityHint="Fills in their details. Does not send an invite or give access."
            onPress={() => onChoose(person)}
            style={styles.recommendation}
          >
            <AppText variant="heading">{person.name}</AppText>
            <AppText variant="muted">{detail}</AppText>
            {person.pendingLabel ? <AppText variant="caption">{person.pendingLabel}</AppText> : null}
          </Pressable>
        );
      })}
    </View>
  );
}
