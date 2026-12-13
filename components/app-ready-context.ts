"use client";

import { createContext, useContext } from "react";

export const AppReadyContext = createContext<() => void>(() => {});

export function useAppReady() {
  return useContext(AppReadyContext);
}
