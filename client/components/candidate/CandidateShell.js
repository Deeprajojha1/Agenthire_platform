"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Bell, BriefcaseBusiness, CalendarClock, LayoutDashboard, LogOut, Menu, UserRound, X } from "lucide-react";
import { toast } from "sonner";
import { api, clearToken, getToken } from "../../lib/api.js";
import { rememberAuthRole } from "../../lib/authRole.js";
import { logout as logoutAction, selectAuthUser } from "../../store/auth/authSlice.js";
import { useAppDispatch, useAppSelector } from "../../store/hooks.js";
import { Button } from "../ui/Button.js";
import { PageLoader } from "../ui/PageLoader.js";

let candidateSessionVerified = false;
let candidateSessionUser = null;

const items = [
  ["/candidate/dashboard", "Applications", LayoutDashboard],
  ["/candidate/jobs", "Jobs", BriefcaseBusiness],
  ["/candidate/interviews", "Interviews", CalendarClock],
  ["/candidate/notifications", "Notifications", Bell]
];

function NavLinks({ pathname, navigate }) {
  return (
    <nav className="space-y-1.5">
      {items.map(([href, label, Icon]) => {
        const active = href === "/candidate/dashboard" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={href}
            href={href}
            onClick={() => navigate()}
            className={`flex h-9 w-full cursor-pointer items-center gap-3 rounded-md px-3 text-left text-sm font-medium transition ${active ? "bg-gradient-to-r from-teal-500 to-teal-600 text-white shadow-lg" : "text-slate-300 hover:bg-slate-700/50 hover:text-white"}`}
          >
            <Icon size={15} /> {label}
          </Link>
        );
      })}
    </nav>
  );
}

const candidateLoginPath = "/login";

function goToCandidateLogin(router) {
  rememberAuthRole("candidate");
  router.replace(candidateLoginPath);
}

export default function CandidateShell({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const cachedUser = useAppSelector(selectAuthUser);
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState(candidateSessionUser || cachedUser);
  const [sessionError, setSessionError] = useState("");
  const [open, setOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const isAuthPage = pathname === "/candidate/login" || pathname === "/candidate/signup";

  useEffect(() => {
    if (isAuthPage) return undefined;
    router.prefetch(candidateLoginPath);

    function handleSessionExpired() {
      candidateSessionVerified = false;
      candidateSessionUser = null;
      dispatch(logoutAction());
      goToCandidateLogin(router);
    }

    window.addEventListener("agenthire:session-expired", handleSessionExpired);

    if (candidateSessionVerified && getToken()) {
      setUser(candidateSessionUser);
      setReady(true);
      return () => window.removeEventListener("agenthire:session-expired", handleSessionExpired);
    }

    if (cachedUser?.role === "candidate" && getToken()) {
      candidateSessionVerified = true;
      candidateSessionUser = cachedUser;
      setUser(cachedUser);
      setReady(true);
      return () => window.removeEventListener("agenthire:session-expired", handleSessionExpired);
    }

    let mounted = true;
    const timeout = window.setTimeout(() => {
      if (mounted) {
        setSessionError("Candidate session check is taking too long. Please refresh or log in again.");
      }
    }, 8000);

    async function verify() {
      if (!getToken()) {
        goToCandidateLogin(router);
        return;
      }
      try {
        const data = await api("/candidate/auth/me");
        if (mounted) {
          window.clearTimeout(timeout);
          candidateSessionVerified = true;
          candidateSessionUser = data.user;
          setUser(data.user);
          setReady(true);
        }
      } catch (error) {
        window.clearTimeout(timeout);
        candidateSessionUser = null;
        clearToken();
        if (mounted) setSessionError(error.message || "Candidate session expired.");
        goToCandidateLogin(router);
      }
    }
    verify();
    return () => {
      mounted = false;
      window.clearTimeout(timeout);
      window.removeEventListener("agenthire:session-expired", handleSessionExpired);
    };
  }, [cachedUser, dispatch, isAuthPage, router]);

  function navigate() {
    setOpen(false);
  }

  function logout() {
    setLoggingOut(true);
    candidateSessionVerified = false;
    candidateSessionUser = null;
    dispatch(logoutAction());
    toast.success("Logged out");
    goToCandidateLogin(router);
  }

  if (isAuthPage) return children;

  if (loggingOut) {
    return <PageLoader label="Opening login..." className="min-h-screen bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 text-slate-200" />;
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gradient-to-b from-slate-900 via-slate-800 to-slate-900 p-6">
        <div className="rounded-md border border-slate-700/50 bg-slate-800/70 p-6 text-center shadow-sm">
          <PageLoader label="Loading candidate portal..." className="min-h-0" />
          {sessionError && (
            <div className="mt-4">
              <p className="text-sm text-red-300">{sessionError}</p>
              <Button className="mt-3" onClick={() => goToCandidateLogin(router)}>Go to login</Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50 to-indigo-50">
      <header className="sticky top-0 z-40 border-b border-slate-700/50 bg-gradient-to-b from-slate-900 to-slate-800 backdrop-blur-sm">
        <div className="flex h-16 items-center justify-between px-3 sm:px-4 md:px-8">
          <Link href="/candidate/dashboard" className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-teal-500 to-teal-600 text-white shadow-lg"><BriefcaseBusiness size={18} /></span>
            <span>
              <span className="block text-base font-semibold leading-5 text-white">AgentHire</span>
              <span className="hidden text-xs text-slate-400 sm:block">Candidate Portal</span>
            </span>
          </Link>
          <div className="hidden items-center gap-3 md:flex">
            <span className="rounded-full border border-teal-500/30 bg-teal-500/10 px-3 py-1 text-xs font-medium text-teal-300">Tracking enabled</span>
            <div className="flex items-center gap-2 rounded-full border border-slate-700/70 bg-slate-800/70 py-1 pl-1 pr-3">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-indigo-500 text-xs font-bold text-white">
                {(user?.name || "C").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block max-w-36 truncate text-sm font-semibold leading-4 text-white">{user?.name || "Candidate"}</span>
                <span className="block text-xs capitalize leading-4 text-slate-400">{user?.role || "candidate"}</span>
              </span>
            </div>
            <Button variant="ghost" className="text-slate-200 hover:bg-slate-700/50 hover:text-white" onClick={logout}><LogOut size={16} />Logout</Button>
          </div>
          <Button variant="ghost" className="px-2 text-slate-200 hover:bg-slate-700/50 hover:text-white md:hidden" onClick={() => setOpen(true)} aria-label="Open menu"><Menu size={20} /></Button>
        </div>
      </header>

      <aside className="fixed bottom-0 left-0 top-16 z-40 hidden w-60 border-r border-slate-700/50 bg-slate-900/95 backdrop-blur md:block">
        <div className="flex h-full flex-col p-3">
          <div className="mb-4 rounded-md border border-teal-500/30 bg-teal-500/10 px-3 py-3">
            <p className="text-xs font-medium uppercase tracking-wide text-teal-300">Portal</p>
            <p className="mt-1 flex items-center gap-2 text-sm font-semibold text-white"><BriefcaseBusiness size={15} /> Applications</p>
          </div>
          <NavLinks pathname={pathname} navigate={navigate} />
          <div className="mt-auto rounded-md border border-slate-700/50 bg-slate-800/50 p-3">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-teal-400 to-indigo-500 text-xs font-bold text-white">
                {(user?.name || "C").slice(0, 1).toUpperCase()}
              </span>
              <span className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{user?.name || "Candidate"}</p>
                <p className="text-xs capitalize text-slate-400">{user?.role || "candidate"}</p>
              </span>
            </div>
            <Button variant="ghost" className="h-9 w-full justify-start px-2 text-slate-200 hover:bg-slate-700/50 hover:text-white" onClick={logout}><LogOut size={15} />Logout</Button>
          </div>
        </div>
      </aside>

      {open && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button className="absolute inset-0 bg-slate-950/30" onClick={() => setOpen(false)} aria-label="Close menu" />
          <div className="absolute inset-y-0 left-0 w-[min(18rem,85vw)] bg-slate-900 p-4 shadow-xl">
            <div className="mb-6 flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-2">
                <UserRound size={17} className="text-teal-300" />
                <span className="truncate font-semibold text-white">{user?.name || "Candidate"}</span>
              </div>
              <Button variant="ghost" className="px-2 text-slate-200 hover:bg-slate-700/50 hover:text-white" onClick={() => setOpen(false)} aria-label="Close menu"><X size={18} /></Button>
            </div>
            <NavLinks pathname={pathname} navigate={navigate} />
            <Button variant="outline" className="mt-6 w-full border-slate-600 text-slate-200 hover:bg-slate-700/50 hover:text-white" onClick={logout}><LogOut size={16} />Logout</Button>
          </div>
        </div>
      )}

      <main className="min-h-[calc(100vh-4rem)] md:pl-60">
        <div className="mx-auto max-w-7xl p-3 sm:p-4 md:p-8">{children}</div>
      </main>
    </div>
  );
}
