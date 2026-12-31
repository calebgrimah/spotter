import { createAuthStore } from "@repo/shared";
import type { StateStorage } from "zustand/middleware";

const browserStorage: StateStorage = {
  getItem: (name) => (typeof window !== "undefined" ? window.localStorage.getItem(name) : null),
  setItem: (name, value) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(name, value);
    }
  },
  removeItem: (name) => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(name);
    }
  },
};

export const useAuthStore = createAuthStore(browserStorage, "spotter-web-auth");
