import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

export function useReduceMotion() {
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    if (!AccessibilityInfo?.isReduceMotionEnabled) {
      return undefined;
    }
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) {
          setReduceMotion(Boolean(enabled));
        }
      })
      .catch(() => undefined);

    const subscription = AccessibilityInfo.addEventListener?.("reduceMotionChanged", (enabled: boolean) => {
      setReduceMotion(Boolean(enabled));
    });

    return () => {
      active = false;
      subscription?.remove?.();
    };
  }, []);

  return reduceMotion;
}
