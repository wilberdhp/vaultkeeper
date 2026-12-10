"use client";

// F2-01 — Sidebar colapsable con las 8 secciones + selector de idioma.
// El estado de colapso es preferencia de UI (localStorage permitido: no son
// secretos); los datos sensibles siguen prohibidos allí (SEC-08).
import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Vault,
  Wand2,
  ScanSearch,
  FolderKey,
  FolderGit2,
  ShieldCheck,
  ScrollText,
  Settings,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { LockButton } from "@/components/layout/vault-gate";
import { useI18n } from "@/i18n/provider";
import type { Locale } from "@/i18n/dictionaries";

const SECTIONS = [
  { href: "/dashboard", icon: LayoutDashboard, key: "nav.dashboard" },
  { href: "/vault", icon: Vault, key: "nav.vault" },
  { href: "/generator", icon: Wand2, key: "nav.generator" },
  { href: "/analyzer", icon: ScanSearch, key: "nav.analyzer" },
  { href: "/secrets-manager", icon: FolderKey, key: "nav.secretsManager" },
  { href: "/projects", icon: FolderGit2, key: "nav.projects" },
  { href: "/security-center", icon: ShieldCheck, key: "nav.securityCenter" },
  { href: "/activity", icon: ScrollText, key: "nav.activity" },
  { href: "/settings", icon: Settings, key: "nav.settings" },
] as const;

const COLLAPSE_KEY = "vk_sidebar_collapsed";

export function Sidebar() {
  const pathname = usePathname();
  const { t, locale, setLocale } = useI18n();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    setCollapsed(window.localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  function toggleCollapse(): void {
    setCollapsed((prev) => {
      window.localStorage.setItem(COLLAPSE_KEY, prev ? "0" : "1");
      return !prev;
    });
  }

  return (
    <aside
      className={`vk-panel sticky top-0 flex h-screen flex-col gap-1 p-3 transition-all ${
        collapsed ? "w-[68px]" : "w-60"
      } hidden md:flex`}
    >
      <div className="mb-4 flex items-center justify-between px-1">
        {!collapsed && <p className="text-lg font-semibold">VaultKeeper</p>}
        <button
          type="button"
          aria-label={collapsed ? "expandir" : "colapsar"}
          className="vk-muted rounded-md p-1 hover:bg-[var(--vk-surface)]"
          onClick={toggleCollapse}
        >
          {collapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
        </button>
      </div>
      <nav className="flex flex-col gap-1 text-sm">
        {SECTIONS.map(({ href, icon: Icon, key }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-md px-3 py-2 ${
                active ? "bg-[var(--vk-surface)] font-medium" : "vk-muted hover:bg-[var(--vk-surface)]"
              } ${collapsed ? "justify-center px-2" : ""}`}
              title={collapsed ? t(key) : undefined}
            >
              <Icon size={18} />
              {!collapsed && <span>{t(key)}</span>}
            </Link>
          );
        })}
      </nav>
      <div className="mt-auto flex flex-col gap-2">
        <div className={`flex gap-1 text-xs ${collapsed ? "flex-col items-center" : ""}`}>
          {(["es", "en"] as Locale[]).map((lang) => (
            <button
              key={lang}
              type="button"
              onClick={() => setLocale(lang)}
              className={`rounded px-2 py-1 ${
                locale === lang ? "bg-[var(--vk-primary)] text-white" : "vk-muted bg-[var(--vk-surface)]"
              }`}
            >
              {lang.toUpperCase()}
            </button>
          ))}
        </div>
        <LockButton className="text-sm" />
      </div>
    </aside>
  );
}

/** Barra móvil: colapsa el sidebar a un select simple en pantallas estrechas. */
export function MobileNav() {
  const { t } = useI18n();
  return (
    <div className="md:hidden">
      <select
        aria-label={t("nav.dashboard")}
        className="vk-input mb-4"
        onChange={(event) => {
          window.location.href = event.target.value;
        }}
        defaultValue=""
      >
        <option value="" disabled>
          {t("nav.dashboard")}
        </option>
        {SECTIONS.map(({ href, key }) => (
          <option key={href} value={href}>
            {t(key)}
          </option>
        ))}
      </select>
    </div>
  );
}
