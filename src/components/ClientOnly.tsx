"use client";

import { type ReactNode, useSyncExternalStore } from "react";

const subscribe = () => () => {};

/** Renders children only in the browser. The log lives on the device or behind sign-in, and "today" is the phone's date, so nothing here is worth server-rendering. */
export default function ClientOnly({ children }: { children: ReactNode }) {
  const isClient = useSyncExternalStore(subscribe, () => true, () => false);
  return isClient ? <>{children}</> : null;
}
