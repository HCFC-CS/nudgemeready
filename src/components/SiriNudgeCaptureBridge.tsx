import * as ExpoLinking from "expo-linking";
import { useEffect, useRef } from "react";

import { useAppSecurity } from "../hooks/useAppSecurity";
import { useNudgeActor } from "../hooks/useNudgeActor";
import { useNudgeItems } from "../hooks/useNudgeItems";
import { navigationRef } from "../navigation/navigationRef";
import {
  parseSiriNudgeUrl,
  planSiriNudgeCapture,
  SIRI_SAVE_FAILED_CONFIRMATION,
  siriItemFromPlan,
  takeHeldSiriNudge,
  type SiriNudgeRequest
} from "../services/siriNudgeCapture";
import { speakText } from "../services/textToSpeech";

const started = new Set<string>();

/**
 * Saves a Siri capture only after the phone and the in-app lock are both open,
 * and only after encrypted persistence succeeds.
 */
export function SiriNudgeCaptureBridge() {
  const { isReady: securityReady, isLocked, settings } = useAppSecurity();
  const { isReady: itemsReady, items, saveItemAndWait } = useNudgeItems();
  const actor = useNudgeActor();
  const appLocked = securityReady && isLocked && settings.lockEnabled && settings.hasCredential;
  const gate = useRef({ securityReady: false, appLocked: true, itemsReady: false });
  const pending = useRef<SiriNudgeRequest | null>(null);
  const live = useRef({ items, actor, saveItemAndWait });
  gate.current = { securityReady, appLocked: !securityReady || appLocked, itemsReady };
  live.current = { items, actor, saveItemAndWait };

  async function handle(request: SiriNudgeRequest) {
    if (started.has(request.invocationId)) {
      return;
    }
    started.add(request.invocationId);
    const plan = planSiriNudgeCapture(request, live.current.items, live.current.actor);
    if (plan.action === "ask") {
      started.delete(request.invocationId);
      const open = () => {
        if (!navigationRef.isReady()) {
          return false;
        }
        navigationRef.navigate("Tabs", {
          screen: "Capture",
          params: { draft: plan.draft, ask: plan.question }
        });
        return true;
      };
      if (!open()) {
        setTimeout(open, 300);
      }
      await speakText(plan.question);
      return;
    }
    if (plan.action === "duplicate") {
      await speakText(plan.confirmation);
      return;
    }
    const saved = await live.current.saveItemAndWait(siriItemFromPlan(plan.item));
    if (!saved) {
      started.delete(request.invocationId);
      await speakText(SIRI_SAVE_FAILED_CONFIRMATION);
      return;
    }
    await speakText(plan.confirmation);
  }

  function accept(request: SiriNudgeRequest) {
    if (!gate.current.securityReady || gate.current.appLocked || !gate.current.itemsReady) {
      pending.current = request;
      return;
    }
    void handle(request);
  }

  function acceptUrl(url: string | null) {
    if (!url) {
      return;
    }
    const request = parseSiriNudgeUrl(url);
    if (request) {
      accept(request);
    }
  }

  useEffect(() => {
    const subscription = ExpoLinking.addEventListener("url", ({ url }) => acceptUrl(url));
    void ExpoLinking.getInitialURL().then((url) => acceptUrl(url));
    return () => subscription.remove();
    // The listener reads the latest gate through a ref.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!securityReady || appLocked || !itemsReady) {
      return;
    }
    const request = pending.current ?? takeHeldSiriNudge();
    pending.current = null;
    if (request) {
      void handle(request);
    }
    // items and actor are read when the lock opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [securityReady, appLocked, itemsReady]);

  return null;
}
