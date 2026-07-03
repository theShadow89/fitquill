import {
  ChevronLeft,
  ChevronRight,
  GitMerge,
  LayoutGrid,
  Settings,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, NavLink, Outlet, useLocation } from "react-router-dom";
import { apiConfig, apiHealth } from "../api/client";
import { useT } from "../lib/i18n";
import { ErrorBoundary } from "./error-boundary";
import { QuillIcon } from "./icons/QuillIcon";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { Separator } from "./ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";
import { ThemeToggle } from "./theme-toggle";
import { cn } from "../lib/utils";

type NavItem = { to: string; labelKey: string; icon: typeof LayoutGrid; end?: boolean };

const NAV: NavItem[] = [
  { to: "/", labelKey: "nav.library", icon: LayoutGrid, end: true },
  { to: "/merge", labelKey: "nav.merge", icon: GitMerge },
  { to: "/settings", labelKey: "nav.settings", icon: Settings },
];

export function AppShell() {
  const t = useT();
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    return localStorage.getItem("fit-quill-sidebar-collapsed") === "1";
  });

  useEffect(() => {
    localStorage.setItem("fit-quill-sidebar-collapsed", collapsed ? "1" : "0");
  }, [collapsed]);

  return (
    <TooltipProvider delayDuration={100}>
      <div className="flex h-full bg-background text-foreground">
        <aside
          className={cn(
            "relative hidden md:flex shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
            collapsed ? "w-14" : "w-56",
          )}
        >
          <div className="flex h-14 items-center gap-2 px-3">
            <Link to="/" className="flex items-center gap-2 font-semibold">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <QuillIcon className="h-4 w-4 -rotate-12" strokeWidth={2} />
              </span>
              {!collapsed && <span className="truncate text-[15px]">FitQuill</span>}
            </Link>
          </div>
          <Separator />
          <ScrollArea className="flex-1">
            <nav className="flex flex-col gap-0.5 p-2">
              {NAV.map((item) => (
                <NavItemLink key={item.to} item={item} collapsed={collapsed} />
              ))}
            </nav>
          </ScrollArea>
          <div className="p-2">
            <Button
              variant="ghost"
              size="icon"
              className="w-full"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? t("nav.expand") : t("nav.collapse")}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </Button>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-3 border-b bg-background px-4">
            <div className="md:hidden flex items-center gap-2 font-semibold">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
                <QuillIcon className="h-3.5 w-3.5 -rotate-12" strokeWidth={2} />
              </span>
              FitQuill
            </div>
            <div className="flex-1" />
            <StatusChips />
            <ThemeToggle />
          </header>

          <main className="flex-1 overflow-auto">
            <div className="container max-w-6xl py-6">
              <RouteBoundary>
                <Outlet />
              </RouteBoundary>
            </div>
          </main>
        </div>
      </div>
    </TooltipProvider>
  );
}

function RouteBoundary({ children }: { children: React.ReactNode }) {
  const loc = useLocation();
  return <ErrorBoundary key={loc.pathname}>{children}</ErrorBoundary>;
}

function NavItemLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const t = useT();
  const Icon = item.icon;
  const label = t(item.labelKey);
  const link = (
    <NavLink
      to={item.to}
      end={item.end}
      className={({ isActive }) =>
        cn(
          "flex items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors",
          "hover:bg-accent hover:text-accent-foreground",
          isActive && "bg-accent text-accent-foreground font-medium",
        )
      }
    >
      <Icon className="h-4 w-4 shrink-0" />
      {!collapsed && <span className="truncate">{label}</span>}
    </NavLink>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  );
}

function StatusChips() {
  const t = useT();
  const [health, setHealth] = useState<"ok" | "down" | "…">("…");
  const [provider, setProvider] = useState<string>("—");

  useEffect(() => {
    let active = true;
    async function check() {
      try {
        const h = await apiHealth();
        if (!active) return;
        setHealth(h.status === "ok" ? "ok" : "down");
      } catch {
        if (active) setHealth("down");
      }
      try {
        const c = await apiConfig();
        if (active) setProvider(c.ai_provider);
      } catch {
        if (active) setProvider("—");
      }
    }
    check();
    const id = setInterval(check, 30_000);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);

  return (
    <div className="flex items-center gap-2 text-xs">
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex items-center gap-1.5 rounded-md border px-2 py-1">
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                health === "ok" && "bg-emerald-500",
                health === "down" && "bg-rose-500",
                health === "…" && "bg-muted-foreground",
              )}
            />
            <span className="text-muted-foreground">{t("status.api")}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{t("status.backend", { value: health })}</TooltipContent>
      </Tooltip>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="flex items-center gap-1.5 rounded-md border px-2 py-1">
            <span className="text-muted-foreground">{t("status.ai")}</span>
            <span className="font-medium">{provider}</span>
          </span>
        </TooltipTrigger>
        <TooltipContent>{t("status.aiProvider")}</TooltipContent>
      </Tooltip>
    </div>
  );
}
