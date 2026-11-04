import { useCallback, useEffect, useRef, useState } from "react";
import { Platform } from "react-native";

import {
  abortSpeechSession,
  applySpeechResult,
  buildSpeechStartOptions,
  completeSpeechFinish,
  confirmSpeechStart,
  createSpeechSession,
  failSpeechSession,
  noteSpeechEngineEnd,
  requestSpeechFinish,
  requestSpeechStart,
  resultTranscript,
  speechErrorCopy,
  type SpeechSession
} from "../services/speechCapture";
import {
  armSpeechEngine,
  createSpeechEngineGate,
  noteSpeechEngineCancelled,
  reduceSpeechEngineEvent,
  type SpeechEngineEventName
} from "../services/speechEngineGate";
import {
  getSpeechRecognitionModule,
  isSpeechRecognitionSupported
} from "../services/speechRecognition";

const FINISH_SETTLE_MS = 350;

export function useSpeechToText() {
  const [session, setSession] = useState<SpeechSession>(createSpeechSession);
  const [isAvailable, setIsAvailable] = useState(false);
  const sessionRef = useRef(session);
  const recordingUriRef = useRef("");
  const gateRef = useRef(createSpeechEngineGate());

  const commit = useCallback((next: SpeechSession) => {
    sessionRef.current = next;
    setSession(next);
    return next;
  }, []);

  const disarm = useCallback(() => {
    gateRef.current = noteSpeechEngineCancelled(gateRef.current);
  }, []);

  const takeEngineEvent = useCallback((event: SpeechEngineEventName) => {
    const reduced = reduceSpeechEngineEvent(gateRef.current, event);
    gateRef.current = reduced.gate;
    if (!reduced.deliver || reduced.gate.armedGeneration === null) {
      return null;
    }
    if (sessionRef.current.generation !== reduced.gate.armedGeneration) {
      return null;
    }
    return reduced.gate.armedGeneration;
  }, []);

  useEffect(() => {
    try {
      if (!isSpeechRecognitionSupported()) {
        setIsAvailable(false);
        return;
      }

      const module = getSpeechRecognitionModule();
      setIsAvailable(Boolean(module));

      if (!module) {
        return;
      }

      const listeners = [
        module.addListener("start", () => {
          const reduced = reduceSpeechEngineEvent(gateRef.current, "start");
          gateRef.current = reduced.gate;
          const generation = reduced.gate.armedGeneration;
          if (!reduced.gate.accepting || generation === null || sessionRef.current.generation !== generation) {
            return;
          }
          commit(confirmSpeechStart(sessionRef.current, generation));
        }),
        module.addListener("end", () => {
          const generation = takeEngineEvent("end");
          if (generation === null) {
            return;
          }
          const next = noteSpeechEngineEnd(sessionRef.current, generation);
          if (next.phase === "idle") {
            disarm();
          }
          commit(next);
        }),
        module.addListener("result", (event) => {
          const generation = takeEngineEvent("result");
          if (generation === null) {
            return;
          }
          const text = resultTranscript(event);
          commit(applySpeechResult(sessionRef.current, generation, text));
        }),
        module.addListener("audioend", (event) => {
          if (!event.uri || takeEngineEvent("audioend") === null) {
            return;
          }
          recordingUriRef.current = event.uri;
        }),
        module.addListener("nomatch", () => {
          const generation = takeEngineEvent("error");
          if (generation === null) {
            return;
          }
          const current = sessionRef.current;
          if (current.phase === "finishing" || current.phase === "heard") {
            return;
          }
          disarm();
          commit(failSpeechSession(current, generation, speechErrorCopy("nomatch")));
        }),
        module.addListener("error", (event) => {
          const generation = takeEngineEvent("error");
          if (generation === null) {
            return;
          }
          const current = sessionRef.current;
          if (current.phase === "finishing" || current.phase === "heard") {
            return;
          }
          disarm();
          commit(failSpeechSession(current, generation, speechErrorCopy(event.error)));
        })
      ];

      return () => {
        listeners.forEach((listener) => listener.remove());
      };
    } catch {
      setIsAvailable(false);
    }
  }, [commit, disarm, takeEngineEvent]);

  const stop = useCallback((mode: "finish" | "cancel" = "finish") => {
    const module = getSpeechRecognitionModule();
    if (!module) {
      return;
    }
    try {
      if (mode === "cancel" && typeof module.abort === "function") {
        module.abort();
        return;
      }
      module.stop();
    } catch {
      // The session state already says whether capture is still open.
    }
  }, []);

  const begin = useCallback(
    async (targetId: string) => {
      const requested = requestSpeechStart(sessionRef.current, targetId);
      if (!requested.accepted) {
        return false;
      }
      const generation = requested.session.generation;
      commit(requested.session);
      recordingUriRef.current = "";
      disarm();

      const module = getSpeechRecognitionModule();
      if (!module || !isSpeechRecognitionSupported()) {
        if (sessionRef.current.generation === generation) {
          commit(
            failSpeechSession(
              sessionRef.current,
              generation,
              "Voice input isn't in this copy of the app yet. You can type it instead."
            )
          );
        }
        return false;
      }

      let permission: { granted: boolean };
      try {
        permission = await module.requestPermissionsAsync();
      } catch {
        if (sessionRef.current.generation === generation) {
          commit(failSpeechSession(sessionRef.current, generation, speechErrorCopy("not-allowed")));
        }
        return false;
      }
      if (sessionRef.current.generation !== generation) {
        return false;
      }
      if (!permission.granted) {
        commit(failSpeechSession(sessionRef.current, generation, speechErrorCopy("not-allowed")));
        return false;
      }

      if (Platform.OS === "ios" && typeof module.requestSpeechRecognizerPermissionsAsync === "function") {
        try {
          const speechPermission = await module.requestSpeechRecognizerPermissionsAsync();
          if (sessionRef.current.generation !== generation) {
            return false;
          }
          if (speechPermission.restricted) {
            commit(
              failSpeechSession(
                sessionRef.current,
                generation,
                speechErrorCopy("service-not-allowed")
              )
            );
            return false;
          }
        } catch {
          // On-device capture can still work with microphone permission only.
        }
      }

      if (sessionRef.current.generation !== generation) {
        return false;
      }

      const persistRecording =
        typeof module.supportsRecording === "function" && module.supportsRecording();

      if (Platform.OS === "ios") {
        try {
          if (typeof module.setCategoryIOS === "function") {
            module.setCategoryIOS({
              category: "playAndRecord",
              categoryOptions: ["defaultToSpeaker", "allowBluetooth"],
              mode: "measurement"
            });
          }
          if (typeof module.setAudioSessionActiveIOS === "function") {
            module.setAudioSessionActiveIOS(true, { notifyOthersOnDeactivation: true });
          }
        } catch {
          // start() still sets playAndRecord via iosCategory.
        }
      }

      if (sessionRef.current.generation !== generation) {
        return false;
      }

      try {
        gateRef.current = armSpeechEngine(gateRef.current, generation);
        module.start(buildSpeechStartOptions({ persistRecording, onDevice: false }));
        if (sessionRef.current.generation !== generation) {
          if (gateRef.current.armedGeneration === generation) {
            disarm();
            stop("cancel");
          }
          return false;
        }
        if (sessionRef.current.phase === "heard") {
          return true;
        }
        if (sessionRef.current.phase !== "starting") {
          return sessionRef.current.phase === "listening";
        }
        commit(confirmSpeechStart(sessionRef.current, generation));
        return true;
      } catch {
        disarm();
        if (sessionRef.current.generation === generation) {
          commit(failSpeechSession(sessionRef.current, generation, speechErrorCopy("audio-capture")));
        }
        return false;
      }
    },
    [commit, disarm, stop]
  );

  const finish = useCallback(
    async (targetId: string) => {
      const requested = requestSpeechFinish(sessionRef.current, targetId);
      if (!requested.accepted) {
        return { capturedText: "", voiceNoteUrl: "" };
      }
      const generation = requested.generation;
      commit(requested.session);
      stop();
      await new Promise((resolve) => setTimeout(resolve, FINISH_SETTLE_MS));
      const completed = completeSpeechFinish(sessionRef.current, generation);
      if (!completed.applied) {
        return { capturedText: "", voiceNoteUrl: "" };
      }
      disarm();
      commit(completed.session);
      if (!completed.capturedText) {
        recordingUriRef.current = "";
        return { capturedText: "", voiceNoteUrl: "" };
      }
      const voiceNoteUrl = recordingUriRef.current;
      recordingUriRef.current = "";
      return { capturedText: completed.capturedText, voiceNoteUrl };
    },
    [commit, disarm, stop]
  );

  const abort = useCallback(
    (ownerTargetId?: string) => {
      const next = abortSpeechSession(sessionRef.current, ownerTargetId);
      if (next === sessionRef.current) {
        return;
      }
      disarm();
      commit(next);
      recordingUriRef.current = "";
      stop("cancel");
    },
    [commit, disarm, stop]
  );

  return {
    session,
    isAvailable,
    begin,
    finish,
    abort
  };
}
