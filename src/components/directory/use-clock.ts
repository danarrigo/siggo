"use client";

import { useEffect, useState } from "react";

export function useClock(serverNow: number) {
  const [clientNow, setClientNow] = useState(serverNow);
  useEffect(() => {
    const tick = () => setClientNow(Date.now());
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return Math.max(serverNow, clientNow);
}
