"use client";

import { useEffect, useState } from "react";
import { decrementCooldownSeconds } from "@/features/auth/schemas/auth-validation";

export function useCooldown(initialSeconds = 0) {
  const [remainingSeconds, setRemainingSeconds] = useState(initialSeconds);
  const isActive = remainingSeconds > 0;

  useEffect(() => {
    if (!isActive) {
      return;
    }

    const timer = window.setInterval(() => {
      setRemainingSeconds((prev) => decrementCooldownSeconds(prev));
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isActive]);

  return {
    remainingSeconds,
    startCooldown: (seconds: number) => setRemainingSeconds(seconds),
  };
}
