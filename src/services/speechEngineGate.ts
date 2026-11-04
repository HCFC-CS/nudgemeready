/**
 * expo-speech-recognition (iOS) has one recognizer and does not tag events
 * with a session id.
 *
 * start() resets the previous task. That reset emits `end` asynchronously,
 * then the new run emits `start`. A result already queued can still be
 * delivered once the new task exists, because the native check is only
 * "a task is non-nil", not "this is the same task".
 *
 * abort() cancels immediately and emits `end`. It does not mean to emit a
 * final transcript, but a result queued before cancel can still arrive.
 *
 * So a result is for the current field only after that field's `start`,
 * and only after any previous run's trailing `end` has been seen.
 */

export type SpeechEngineEventName = "start" | "end" | "result" | "error" | "audioend";

export type SpeechEngineGate = {
  armedGeneration: number | null;
  awaitingStart: boolean;
  expectPreviousEnd: boolean;
  accepting: boolean;
};

export function createSpeechEngineGate(): SpeechEngineGate {
  return {
    armedGeneration: null,
    awaitingStart: false,
    expectPreviousEnd: false,
    accepting: false
  };
}

export function armSpeechEngine(gate: SpeechEngineGate, generation: number): SpeechEngineGate {
  const previousStillOpen = gate.accepting || gate.awaitingStart || gate.expectPreviousEnd;
  return {
    armedGeneration: generation,
    awaitingStart: true,
    expectPreviousEnd: previousStillOpen,
    accepting: false
  };
}

/** abort/stop asked the native module to cancel. Later events are not this field's words. */
export function noteSpeechEngineCancelled(gate: SpeechEngineGate): SpeechEngineGate {
  return {
    armedGeneration: null,
    awaitingStart: false,
    expectPreviousEnd: gate.accepting || gate.awaitingStart || gate.expectPreviousEnd,
    accepting: false
  };
}

export function reduceSpeechEngineEvent(
  gate: SpeechEngineGate,
  event: SpeechEngineEventName
): { gate: SpeechEngineGate; deliver: boolean } {
  if (event === "end" && gate.expectPreviousEnd && !gate.accepting) {
    return {
      deliver: false,
      gate: { ...gate, expectPreviousEnd: false }
    };
  }

  if (event === "start") {
    if (gate.armedGeneration === null) {
      return { deliver: false, gate };
    }
    return {
      deliver: false,
      gate: { ...gate, awaitingStart: false, accepting: true }
    };
  }

  if (!gate.accepting || gate.armedGeneration === null) {
    return { deliver: false, gate };
  }

  if (event === "end" && gate.expectPreviousEnd) {
    return {
      deliver: false,
      gate: { ...gate, expectPreviousEnd: false, accepting: true }
    };
  }

  if (event === "result" || event === "error" || event === "audioend") {
    if (gate.expectPreviousEnd) {
      return { deliver: false, gate };
    }
    return { deliver: true, gate };
  }

  if (event === "end") {
    return {
      deliver: true,
      gate: { ...gate, accepting: false, awaitingStart: false }
    };
  }

  return { deliver: false, gate };
}
