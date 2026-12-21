"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CameraIcon, ChatIcon, DumbbellIcon, HomeIcon, UserIcon } from "./Icons";

const TABS = [
  { href: "/", label: "Today", icon: HomeIcon },
  { href: "/workouts", label: "Workouts", icon: DumbbellIcon },
  null, // camera button
  { href: "/coach", label: "Coach", icon: ChatIcon },
  { href: "/profile", label: "Me", icon: UserIcon },
] as const;

/** Bottom navigation, shown on every main screen. */
export default function TabBar() {
  const path = usePathname();
  if (path.startsWith("/add")) return null;

  return (
    <nav className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-xl px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div className="flex items-center rounded-[1.75rem] border border-line bg-surface/85 px-1.5 py-1.5 backdrop-blur-xl">
        {TABS.map((t) => {
          if (!t) {
            return (
              <Link
                key="scan"
                href="/add?mode=scan"
                aria-label="Scan food"
                className="btn-primary mx-1 h-12 w-14 shrink-0 rounded-2xl p-0"
              >
                <CameraIcon size={22} />
              </Link>
            );
          }
          const on = t.href === "/" ? path === "/" : path.startsWith(t.href);
          const Icon = t.icon;
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`flex flex-1 flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-medium transition ${
                on ? "text-pink" : "text-faint active:text-muted"
              }`}
            >
              <Icon size={21} strokeWidth={on ? 2.1 : 1.8} />
              {t.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
