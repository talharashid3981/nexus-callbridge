"use client";

import { useCallback, useState } from "react";
import { toast, type ToastKind } from "@/lib/toast";

export function useToastState(kind: ToastKind) {
  const [message, setMessage] = useState("");
  const updateMessage = useCallback(
    (nextMessage: string) => {
      setMessage(nextMessage);
      if (nextMessage) toast[kind](nextMessage);
    },
    [kind],
  );

  return [message, updateMessage] as const;
}
