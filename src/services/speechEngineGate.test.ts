import { describe, expect, it } from "vitest";

import {
  armSpeechEngine,
  createSpeechEngineGate,
  noteSpeechEngineCancelled,
  reduceSpeechEngineEvent
} from "./speechEngineGate";

describe("speech engine gate", () => {
  it("drops a late result from a cancelled run after the next start, until that run's end", () => {
    let gate = armSpeechEngine(createSpeechEngineGate(), 1);
    gate = reduceSpeechEngineEvent(gate, "start").gate;
    gate = noteSpeechEngineCancelled(gate);
    gate = armSpeechEngine(gate, 2);

    const lateDuringStart = reduceSpeechEngineEvent(gate, "result");
    expect(lateDuringStart.deliver).toBe(false);

    const started = reduceSpeechEngineEvent(lateDuringStart.gate, "start");
    expect(started.deliver).toBe(false);

    const oldResult = reduceSpeechEngineEvent(started.gate, "result");
    expect(oldResult.deliver).toBe(false);

    const oldEnd = reduceSpeechEngineEvent(oldResult.gate, "end");
    expect(oldEnd.deliver).toBe(false);
    expect(oldEnd.gate.accepting).toBe(true);

    const fresh = reduceSpeechEngineEvent(oldEnd.gate, "result");
    expect(fresh.deliver).toBe(true);
    expect(fresh.gate.armedGeneration).toBe(2);
  });

  it("accepts results for a first start that had no previous recognizer", () => {
    let gate = armSpeechEngine(createSpeechEngineGate(), 1);
    gate = reduceSpeechEngineEvent(gate, "start").gate;
    expect(reduceSpeechEngineEvent(gate, "result").deliver).toBe(true);
  });

  it("ignores results after cancellation and before another start", () => {
    let gate = armSpeechEngine(createSpeechEngineGate(), 1);
    gate = reduceSpeechEngineEvent(gate, "start").gate;
    gate = noteSpeechEngineCancelled(gate);
    expect(reduceSpeechEngineEvent(gate, "result").deliver).toBe(false);
    const end = reduceSpeechEngineEvent(gate, "end");
    expect(end.deliver).toBe(false);
    expect(end.gate.expectPreviousEnd).toBe(false);
  });
});
