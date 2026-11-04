import { requireOptionalNativeModule } from "expo";

export {
  buildSpeechStartOptions,
  resultTranscript,
  speechErrorCopy
} from "./speechCapture";

type SpeechRecognitionLib = typeof import("expo-speech-recognition");
type SpeechRecognitionModule = SpeechRecognitionLib["ExpoSpeechRecognitionModule"];

let cachedModule: SpeechRecognitionModule | null | undefined;

/**
 * Safe for Expo Go: never loads expo-speech-recognition unless the native
 * module is already present in the binary.
 */
export function getSpeechRecognitionModule(): SpeechRecognitionModule | null {
  if (cachedModule !== undefined) {
    return cachedModule;
  }

  try {
    const native = requireOptionalNativeModule("ExpoSpeechRecognition");
    if (!native) {
      cachedModule = null;
      return null;
    }

    const lib = require("expo-speech-recognition") as SpeechRecognitionLib;
    cachedModule = lib.ExpoSpeechRecognitionModule;
    return cachedModule;
  } catch {
    cachedModule = null;
    return null;
  }
}

export type SpeechAvailability = "ready" | "disabled" | "unsupported" | "missing";

export function speechAvailability(voiceEnabled: boolean): SpeechAvailability {
  if (!voiceEnabled) {
    return "disabled";
  }
  try {
    if (!requireOptionalNativeModule("ExpoSpeechRecognition")) {
      return "missing";
    }
  } catch {
    return "missing";
  }
  const module = getSpeechRecognitionModule();
  if (!module) {
    return "missing";
  }
  try {
    return module.isRecognitionAvailable() ? "ready" : "unsupported";
  } catch {
    return "unsupported";
  }
}

export function speechUnavailableCopy(reason: SpeechAvailability) {
  switch (reason) {
    case "disabled":
      return "Voice is turned off in Settings. You can type it instead.";
    case "missing":
      return "Voice input isn't in this copy of the app yet. You can type it instead.";
    case "unsupported":
      return "This phone can't use voice input right now. You can type it instead.";
    default:
      return "";
  }
}

export function isSpeechRecognitionSupported() {
  try {
    if (!requireOptionalNativeModule("ExpoSpeechRecognition")) {
      return false;
    }
  } catch {
    return false;
  }

  const module = getSpeechRecognitionModule();
  if (!module) {
    return false;
  }

  try {
    return module.isRecognitionAvailable();
  } catch {
    return false;
  }
}
