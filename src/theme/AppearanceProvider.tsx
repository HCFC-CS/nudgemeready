import { createContext, useContext, useEffect, useState, type PropsWithChildren } from "react";

import { defaultAppPreferences, loadAppPreferences, subscribeAppPreferences, type AppPreferences } from "../services/appPreferencesStorage";
import { setSpeechVoice } from "../services/textToSpeech";
import { paletteForAppearance, type AppearancePalette } from "./appearances";

const AppearanceContext = createContext<AppearancePalette | null>(null);

export function useAppearancePalette() {
  return useContext(AppearanceContext);
}

export function useAppearancePreferences() {
  return useContext(PreferencesContext);
}

const PreferencesContext = createContext<AppPreferences>(defaultAppPreferences);

function applySpeech(preferences: AppPreferences) {
  setSpeechVoice({
    language: preferences.voiceLanguage || "en-GB",
    pitch: preferences.voicePitch || 1,
    rate: preferences.voiceRate || 1
  });
}

export function AppearanceProvider({ children }: PropsWithChildren) {
  const [preferences, setPreferences] = useState(defaultAppPreferences);

  useEffect(() => {
    let active = true;
    void loadAppPreferences().then((loaded) => {
      if (active) {
        setPreferences(loaded);
        applySpeech(loaded);
      }
    });
    const unsubscribe = subscribeAppPreferences((next) => {
      setPreferences(next);
      applySpeech(next);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return (
    <PreferencesContext.Provider value={preferences}>
      <AppearanceContext.Provider value={paletteForAppearance(preferences.appearance)}>
        {children}
      </AppearanceContext.Provider>
    </PreferencesContext.Provider>
  );
}
