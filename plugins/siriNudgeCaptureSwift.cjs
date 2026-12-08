/**
 * App Intent source compiled into the iOS app target at prebuild.
 * Expo SDK 54 has no App Intents package. Phrases are static and need a new binary.
 * Apple only allows a fixed phrase here. The title and time are spoken in the follow-up.
 *
 * The intent does not read the encryption key. The key stays WHEN_UNLOCKED.
 * requiresLocalDeviceAuthentication makes iOS unlock the phone before this runs.
 * Success is not spoken here. JavaScript confirms only after the nudge is saved.
 */

function renderAddNudgeIntentSwift(scheme) {
  if (typeof scheme !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(scheme)) {
    throw new Error("Siri capture needs a plain app URL scheme.");
  }

  return `import AppIntents
import UIKit

@available(iOS 16.0, *)
struct AddNudgeIntent: AppIntent {
  static var title: LocalizedStringResource = "Add a nudge"
  static var description = IntentDescription("Saves one nudge in Nudge me Ready. A pack is not required.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresLocalDeviceAuthentication

  @Parameter(title: "What to remember", requestValueDialog: IntentDialog("What should I remember?"))
  var reminder: String

  @Parameter(title: "When")
  var whenText: String?

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let spoken = reminder.trimmingCharacters(in: .whitespacesAndNewlines)
    if spoken.isEmpty || isBareRemindMe(spoken) {
      throw $reminder.needsValueError(IntentDialog("What should I remember?"))
    }
    let extra = whenText?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
    let utterance = extra.isEmpty ? spoken : spoken + " " + extra
    if isAmbiguousClock(utterance) && extra.isEmpty {
      throw $whenText.needsValueError(IntentDialog("Morning or evening?"))
    }

    var components = URLComponents()
    components.scheme = "${scheme}"
    components.host = "siri-nudge"
    components.queryItems = [
      URLQueryItem(name: "id", value: UUID().uuidString),
      URLQueryItem(name: "text", value: utterance)
    ]
    guard let url = components.url else {
      return .result(dialog: "I couldn't open Nudge me Ready.")
    }
    await MainActor.run {
      UIApplication.shared.open(url)
    }
    return .result(dialog: "Opening Nudge me Ready. I'll confirm once it's saved.")
  }
}

@available(iOS 16.0, *)
struct NudgeShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddNudgeIntent(),
      phrases: [
        "Add a nudge in \\(.applicationName)",
        "Remind me in \\(.applicationName)"
      ],
      shortTitle: "Add a nudge",
      systemImageName: "bell"
    )
  }
}

private func isBareRemindMe(_ text: String) -> Bool {
  let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    .trimmingCharacters(in: CharacterSet(charactersIn: ".!?…,"))
    .trimmingCharacters(in: .whitespacesAndNewlines)
    .lowercased()
  return trimmed == "remind me" || trimmed == "remind me to"
}

private func isAmbiguousClock(_ text: String) -> Bool {
  guard let match = text.range(of: #"(?i)\\bat\\s+(\\d{1,2})(?::(\\d{2}))?\\b"#, options: .regularExpression) else {
    return false
  }
  let tail = text[match.upperBound...]
  if tail.range(of: #"^(?i)\\s*(am|pm)\\b"#, options: .regularExpression) != nil {
    return false
  }
  if text.range(of: #"(?i)\\b(morning|evening|afternoon|tonight)\\b"#, options: .regularExpression) != nil {
    return false
  }
  let phrase = String(text[match])
  let hourText = phrase.replacingOccurrences(of: "(?i)at\\\\s+", with: "", options: .regularExpression)
    .split(separator: ":")
    .first
    .map(String.init) ?? ""
  let hour = Int(hourText) ?? 0
  return hour <= 12
}
`;
}

module.exports = { renderAddNudgeIntentSwift };
