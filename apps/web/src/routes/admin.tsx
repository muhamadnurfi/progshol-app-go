import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import { DivisionsTab } from "../components/admin/DivisionsTab";
import { UsersTab } from "../components/admin/UsersTab";
import { WorkYearsTab } from "../components/admin/WorkYearsTab";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

type TabKey = "users" | "divisions" | "work_years";

function AdminPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("users");

  const tabs: { key: TabKey; label: string }[] = [
    { key: "users", label: "Pengguna" },
    { key: "divisions", label: "Divisi" },
    { key: "work_years", label: "Tahun Kerja" },
  ];

  return (
    <AppShell
      title="Master Data Admin"
      subtitle="Kelola pengguna, divisi organisasi, dan periode tahun kerja aktif Progshol"
      allowedRoles={["admin"]}
    >
      {(user) => (
        <div className="space-y-6">
          <div className="flex gap-2 border-b border-slate-200">
            {tabs.map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setActiveTab(t.key)}
                className={`border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
                  activeTab === t.key
                    ? "border-slate-900 text-slate-900"
                    : "border-transparent text-slate-500 hover:text-slate-700"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {activeTab === "users" && <UsersTab currentUserId={user.id} />}
          {activeTab === "divisions" && <DivisionsTab />}
          {activeTab === "work_years" && <WorkYearsTab />}
        </div>
      )}
    </AppShell>
  );
}
