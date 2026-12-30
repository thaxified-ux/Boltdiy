import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AUTO_SELL_STORAGE_KEY,
  loadAutoSellPreference,
  saveAutoSellPreference,
} from "./autoSellPreference";

function memoryStorage(): Storage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    get length() { return values.size; },
  };
}

test("auto-sell is enabled by default and its preference persists independently", () => {
  const storage = memoryStorage();
  assert.equal(loadAutoSellPreference(storage), true);

  saveAutoSellPreference(false, storage);
  assert.equal(storage.getItem(AUTO_SELL_STORAGE_KEY), "false");
  assert.equal(loadAutoSellPreference(storage), false);

  saveAutoSellPreference(true, storage);
  assert.equal(loadAutoSellPreference(storage), true);
});
