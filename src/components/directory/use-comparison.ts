"use client";

import { type RefObject, useRef, useState } from "react";
import { type Competition } from "@/lib/model";
import { comparisonLimit } from "../comparison";

export function useComparison(
  library: Competition[],
  fallbackFocusRef: RefObject<HTMLElement | null>,
) {
  const [ids, setIds] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const items = ids.flatMap((id) => {
    const item = library.find((item) => item.id === id);
    return item ? [item] : [];
  });
  return {
    ids,
    items,
    open,
    triggerRef,
    returnFocus: () => returnFocusRef.current,
    includes: (id: string) => ids.includes(id),
    disabled: (id: string) => !ids.includes(id) && ids.length >= comparisonLimit,
    close: () => setOpen(false),
    toggle(id: string) {
      const next = ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id];
      if (next.length > comparisonLimit) return;
      // Choose the fallback before React disables the comparison trigger during unmount.
      if (next.length < 2) returnFocusRef.current = fallbackFocusRef.current;
      setIds(next);
      if (next.length < 2) setOpen(false);
    },
    clear() {
      setIds([]);
      setOpen(false);
    },
    openComparison() {
      returnFocusRef.current = triggerRef.current;
      setOpen(true);
    },
  };
}
