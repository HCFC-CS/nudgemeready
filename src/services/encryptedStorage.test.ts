import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SecureStore from "expo-secure-store";
import { beforeEach, describe, expect, it } from "vitest";

import { encryptBytes, getEncryptedItem, setEncryptedItem, StorageDecryptError } from "./encryptedStorage";

const DATA_KEY = "nudge.security.dataKey.v1";

describe("encrypted storage key", () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
    await SecureStore.deleteItemAsync(DATA_KEY);
  });

  it("does not create a new key or overwrite ciphertext when the key is missing", async () => {
    await AsyncStorage.setItem("nudge-me:secret", "nmr1:00112233445566778899aabb:ccdd");
    expect(await getEncryptedItem("nudge-me:secret")).toBeNull();
    expect(await SecureStore.getItemAsync(DATA_KEY)).toBeNull();
    await expect(setEncryptedItem("nudge-me:secret", "replacement")).rejects.toBeInstanceOf(StorageDecryptError);
    await expect(encryptBytes(new Uint8Array([1, 2, 3]))).rejects.toBeInstanceOf(StorageDecryptError);
    expect(await AsyncStorage.getItem("nudge-me:secret")).toBe("nmr1:00112233445566778899aabb:ccdd");
    expect(await SecureStore.getItemAsync(DATA_KEY)).toBeNull();
  });

  it("still creates a key for a first save when nothing encrypted is stored", async () => {
    await setEncryptedItem("nudge-me:fresh", "hello");
    expect(await SecureStore.getItemAsync(DATA_KEY)).toBeTruthy();
    expect(await getEncryptedItem("nudge-me:fresh")).toBe("hello");
  });
});
