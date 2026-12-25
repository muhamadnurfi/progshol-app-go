import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import {
  Activity,
  Banknote,
  CheckCircle2,
  ClipboardList,
  FileDiff,
  FileSearch,
  FileSpreadsheet,
  History,
  KeyRound,
  LayoutDashboard,
  LogOut,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";
import {
  type AuthUser,
  authApi,
  clearStoredAuthTokens,
  type Role,
} from "../lib/api";
import { ChangePasswordModal } from "./auth/ChangePasswordModal";
import {
  Sidebar,
  SidebarBody,
  SidebarLink,
  type SidebarNavItem,
} from "./ui/sidebar";

interface AppShellProps {
  title: string;
  subtitle?: string;
  allowedRoles?: Role["code"][];
  children: (user: AuthUser) => ReactNode;
}

export function AppShell({
  title,
  subtitle,
  allowedRoles,
  children,
}: AppShellProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [changePasswordOpen, setChangePasswordOpen] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["auth", "me"],
    queryFn: authApi.me,
    retry: false,
  });

  useEffect(() => {
    if (isError) {
      navigate({ to: "/login" });
    }
  }, [isError, navigate]);

  const logoutMutation = useMutation({
    mutationFn: authApi.logout,
    onSettled: () => {
      clearStoredAuthTokens();
      queryClient.clear();
      navigate({ to: "/login" });
    },
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Memuat sesi Progshol...
      </div>
    );
  }

  const user = data?.user;
  if (!user) return null;

  const isAuthorized = !allowedRoles || allowedRoles.includes(user.role.code);

  const navItems: SidebarNavItem[] = [
    {
      label: "Dashboard",
      to: "/",
      icon: <LayoutDashboard className="h-5 w-5" />,
    },
    {
      label: "Program Amal Solih",
      to: "/programs",
      icon: <ClipboardList className="h-5 w-5" />,
    },
    {
      label: "Revisi Anggaran",
      to: "/budget-revisions",
      icon: <FileDiff className="h-5 w-5" />,
    },
    {
      label: "Monitoring & Evaluasi",
      to: "/monitoring",
      icon: <Activity className="h-5 w-5" />,
    },
    ...(user.role.code === "admin" ||
    user.role.code === "keimaman" ||
    user.role.code === "keuangan" ||
    user.role.code === "divisi"
      ? [
          {
            label: "Laporan",
            to: "/reports" as const,
            icon: <FileSpreadsheet className="size-5" />,
          },
        ]
      : []),
    ...(user.role.code === "keimaman" || user.role.code === "admin"
      ? [
          {
            label: "Persetujuan Keimaman",
            to: "/approvals" as const,
            icon: <CheckCircle2 className="h-5 w-5" />,
          },
        ]
      : []),
    ...(user.role.code === "keuangan" || user.role.code === "admin"
      ? [
          {
            label: "Review Keuangan",
            to: "/finance/reviews" as const,
            icon: <FileSearch className="h-5 w-5" />,
          },
          {
            label: "Realisasi Keuangan",
            to: "/finance/transactions" as const,
            icon: <Banknote className="h-5 w-5" />,
          },
        ]
      : []),
    ...(user.role.code === "admin"
      ? [
          {
            label: "Master Data Admin",
            to: "/admin" as const,
            icon: <ShieldCheck className="h-5 w-5" />,
          },
          {
            label: "Audit Trail",
            to: "/audit-logs" as const,
            icon: <History className="h-5 w-5" />,
          },
        ]
      : []),
  ];

  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900 md:flex-row">
      <Sidebar open={sidebarOpen} setOpen={setSidebarOpen}>
        <SidebarBody className="justify-between gap-6">
          <div className="flex flex-1 flex-col overflow-x-hidden overflow-y-auto">
            <div className="mb-6 flex items-center gap-3 px-2 py-1">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Sparkles className="h-4 w-4" />
              </div>
              <motion.div
                animate={{
                  display: sidebarOpen ? "block" : "none",
                  opacity: sidebarOpen ? 1 : 0,
                }}
                transition={{ duration: 0.15 }}
                className="overflow-hidden whitespace-nowrap"
              >
                <p className="text-sm font-bold leading-tight text-slate-900">
                  Progshol
                </p>
                <p className="text-[11px] text-slate-500">
                  Program Amal Solih Tahunan
                </p>
              </motion.div>
            </div>

            <nav className="flex flex-col gap-1">
              {navItems.map((item) => (
                <SidebarLink key={item.label} link={item} />
              ))}
            </nav>
          </div>

          <div className="border-t border-slate-200 pt-3">
            <div className="mb-2 flex items-center gap-3 px-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-xs font-bold text-slate-700">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
              <motion.div
                animate={{
                  display: sidebarOpen ? "block" : "none",
                  opacity: sidebarOpen ? 1 : 0,
                }}
                transition={{ duration: 0.15 }}
                className="min-w-0 overflow-hidden"
              >
                <p className="truncate text-xs font-semibold text-slate-900">
                  {user.name}
                </p>
                <p className="truncate text-[11px] text-slate-500">
                  {user.role.name}
                  {user.division ? ` • ${user.division.name}` : ""}
                </p>
              </motion.div>
            </div>

            <button
              type="button"
              onClick={() => setChangePasswordOpen(true)}
              className="mb-1 flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900"
            >
              <KeyRound className="size-4 shrink-0" />
              <motion.span
                animate={{
                  display: sidebarOpen ? "inline-block" : "none",
                  opacity: sidebarOpen ? 1 : 0,
                }}
                transition={{ duration: 0.15 }}
                className="whitespace-pre text-xs"
              >
                Ganti Password
              </motion.span>
            </button>

            <button
              type="button"
              onClick={() => logoutMutation.mutate()}
              disabled={logoutMutation.isPending}
              className="flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
            >
              <LogOut className="size-4 shrink-0" />
              <motion.span
                animate={{
                  display: sidebarOpen ? "inline-block" : "none",
                  opacity: sidebarOpen ? 1 : 0,
                }}
                transition={{ duration: 0.15 }}
                className="whitespace-pre text-xs"
              >
                {logoutMutation.isPending ? "Keluar..." : "Keluar"}
              </motion.span>
            </button>
          </div>
        </SidebarBody>
      </Sidebar>

      <ChangePasswordModal
        open={changePasswordOpen}
        userName={user.name}
        userEmail={user.email}
        onClose={() => setChangePasswordOpen(false)}
      />

      <main className="h-screen flex-1 overflow-y-auto p-6 lg:p-8">
        <header className="mb-6">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {title}
          </h1>
          {subtitle && (
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          )}
        </header>

        {isAuthorized ? (
          children(user)
        ) : (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
            Anda tidak memiliki hak akses untuk membuka halaman ini.
          </div>
        )}
      </main>
    </div>
  );
}
