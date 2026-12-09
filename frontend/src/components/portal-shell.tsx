"use client";
import { createContext, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import Link from "next/link";
import {
  LayoutDashboard,
  Compass,
  Sparkles,
  Bookmark,
  ClipboardList,
  CalendarDays,
  BookOpen,
  Wallet,
  Bell,
  UserRound,
  Settings,
  LifeBuoy,
  LogOut,
  Menu,
  X,
  ShieldCheck,
  Users,
  FileInput,
  BarChart3,
  ScrollText,
  CheckCircle2,
  Building2,
} from "lucide-react";
import { api, post, User, staffRoles } from "@/lib/api";
import { Logo, Avatar, Loading, ErrorBox } from "./shared";
type PortalContextType = {
  user: User;
  refreshUser: () => Promise<void>;
  toast: (text: string) => void;
};
const PortalContext = createContext<PortalContextType | null>(null);
export const usePortal = () => useContext(PortalContext)!;
const tutorNav = [
  ["", "Overview", LayoutDashboard],
  ["explore", "Explore tuitions", Compass],
  ["recommended", "Recommended for you", Sparkles],
  ["saved", "Saved tuitions", Bookmark],
  ["applications", "My applications", ClipboardList],
  ["demos", "Demo sessions", CalendarDays],
  ["assignments", "Active tuitions", BookOpen],
  ["schedule", "Weekly schedule", CalendarDays],
  ["commissions", "Commissions & payments", Wallet],
];
const parentNav = [
  ["", "Overview", LayoutDashboard],
  ["students", "Student profiles", Users],
  ["requests", "My requests", ClipboardList],
  ["shortlist", "Tutor shortlist", Sparkles],
  ["demos", "Demo sessions", CalendarDays],
  ["assignments", "My tuitions", BookOpen],
];
const operationsNav = [
  ["", "Overview", LayoutDashboard],
  ["requests", "Tuitions", ClipboardList],
  ["intake", "AI tuition extraction", FileInput],
  ["matching", "AI matching", Sparkles],
  ["applications", "Applications", Users],
  ["demos", "Demo schedule", CalendarDays],
  ["assignments", "Placements", BookOpen],
  ["directory", "Tutor directory", UserRound],
  ["parents", "Parent CRM", Users],
  ["followups", "Follow-up tasks", CalendarDays],
];
export function PortalShell({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const path = usePathname();
  const router = useRouter();
  const refreshUser = async () => {
    const u = await api<User>("/me");
    setUser(u);
  };
  useEffect(() => {
    refreshUser().catch(() => router.replace("/auth/sign-in"));
  }, [router]);
  useEffect(() => {
    setOpen(false);
  }, [path]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(t);
  }, [message]);
  if (!user)
    return (
      <>
        <Loading />
        <ErrorBox message={error} />
      </>
    );
  const staff = staffRoles.includes(user.role);
  let nav: any[] =
    user.role === "tutor"
      ? [...tutorNav]
      : user.role === "parent"
        ? [...parentNav]
        : ["admin", "manager", "coordinator"].includes(user.role)
          ? [...operationsNav]
          : [["", "Overview", LayoutDashboard]];
  if (["admin", "manager", "verification"].includes(user.role))
    nav.push(["verification", "Tutor verification", ShieldCheck]);
  if (["admin", "manager", "finance"].includes(user.role))
    nav.push(
      ["commissions", "Commissions", Wallet],
      ["reconciliation", "Reconciliation", ClipboardList],
    );
  if (["admin", "manager", "coordinator", "finance"].includes(user.role))
    nav.push(["reports", "Reports & insights", BarChart3]);
  if (["admin", "manager"].includes(user.role))
    nav.push(["audit", "Audit history", ScrollText]);
  if (user.role === "admin") nav.push(["staff", "Staff & regions", Building2]);
  if (!["finance", "verification"].includes(user.role))
    nav.push(["feedback", "Placement feedback", ShieldCheck]);
  nav.push(["notifications", "Notifications", Bell]);
  if (!staff) nav.push(["profile", "My profile", UserRound]);
  nav.push(["settings", "Settings", Settings]);
  if (!["finance", "verification"].includes(user.role))
    nav.push(["support", "Help & support", LifeBuoy]);
  const active = path.split("/")[2] || "";
  return (
    <PortalContext.Provider value={{ user, refreshUser, toast: setMessage }}>
      <div className="portal-shell">
        {open && (
          <button
            className="mobile-overlay"
            aria-label="Close navigation"
            onClick={() => setOpen(false)}
          />
        )}
        <aside className={`sidebar ${open ? "sidebar-open" : ""}`}>
          <Logo
            subtitle={
              staff
                ? "Agency Console"
                : user.role === "parent"
                  ? "Parent Portal"
                  : "Tutor Portal"
            }
          />
          <nav aria-label="Portal navigation">
            {nav.map(([slug, title, Icon]) => (
              <Link
                href={`/portal${slug ? "/" + slug : ""}`}
                key={slug}
                className={`nav-item ${active === slug ? "active" : ""}`}
                aria-current={active === slug ? "page" : undefined}
              >
                <Icon />
                <span>{title}</span>
              </Link>
            ))}
          </nav>
          <div className="sidebar-bottom">
            <div className="sidebar-help">
              <strong>A person, whenever you need one.</strong>
              <span>Your agency team is here to help.</span>
            </div>
            <div className="sidebar-user">
              <Avatar name={user.name} />
              <div>
                <strong>{user.name.split(" ").slice(0, 2).join(" ")}</strong>
                <small>{staff ? "Agency team" : user.city}</small>
              </div>
              <button
                className="icon-button"
                aria-label="Sign out"
                onClick={async () => {
                  try {
                    await post("/auth/logout");
                    router.push("/auth/sign-in");
                  } catch (e) {
                    setError((e as Error).message);
                  }
                }}
              >
                <LogOut size={18} />
              </button>
            </div>
          </div>
        </aside>
        <div className="portal-right">
          <header className="portal-top">
            <div className="row">
              <button
                className="icon-button mobile-menu"
                aria-label="Open navigation"
                aria-expanded={open}
                onClick={() => setOpen(true)}
              >
                <Menu />
              </button>
              <span className="top-tagline">
                Connecting talent with opportunity
              </span>
            </div>
            <div className="top-controls">
              <span className="tiny">{user.city}</span>
              <Link
                className="icon-button"
                href="/portal/notifications"
                aria-label="Notifications"
              >
                <Bell />
                <span className="notification-dot" />
              </Link>
              <Link href="/portal/settings" aria-label="Account settings">
                <Avatar name={user.name} />
              </Link>
            </div>
          </header>
          <main id="main" className="portal-main">
            <ErrorBox message={error} />
            {children}
          </main>
        </div>
        {message && (
          <div className="toast" role="status">
            <CheckCircle2 size={19} />
            {message}
            <button
              aria-label="Dismiss notification"
              className="icon-button"
              style={{ color: "white" }}
              onClick={() => setMessage("")}
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>
    </PortalContext.Provider>
  );
}
