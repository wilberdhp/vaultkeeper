"use client";

// Autolock por inactividad — SEC-10 (defecto 5 min, reinicio por actividad).
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useVaultStore } from "@/stores/vault-store";

const ACTIVITY_EVENTS: (keyof WindowEventMap)[] = ["mousemove", "keydown", "click", "scroll", "touchstart"];

export function useAutoLock(minutes: number | null): void {
  const router = useRouter();
  const lockVault = useVaultStore((s) => s.lock);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const minutesRef = useRef(minutes);
  minutesRef.current = minutes;

  useEffect(() => {
    const minutes = minutesRef.current;
    if (minutes === null || minutes <= 0) return;

    const clear = () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };

    const arm = () => {
      clear();
      timerRef.current = setTimeout(() => {
        lockVault();
        router.replace("/unlock");
      }, minutes * 60 * 1000);
    };

    const onActivity = () => arm();
    arm();
    for (const evt of ACTIVITY_EVENTS) window.addEventListener(evt, onActivity, { passive: true });
    return () => {
      clear();
      for (const evt of ACTIVITY_EVENTS) window.removeEventListener(evt, onActivity);
    };
  }, [lockVault, router]);
}
