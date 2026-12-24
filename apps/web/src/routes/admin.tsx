import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { AppShell } from "../components/AppShell";
import { DivisionsTab } from "../components/admin/DivisionsTab";
import { UsersTab } from "../components/admin/UsersTab";
import { WorkYearsTab } from "../components/admin/WorkYearsTab";
import { AnimatedTabs } from "../components/ui/animated-tabs";

export const Route = createFileRoute("/admin")({
  component: AdminPage,
});

type TabKey = "users" | "divisions" | "work_years";

function AdminPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("users");

  return (
    <AppShell
      title="Master Data Admin"
      subtitle="Kelola pengguna, divisi organisasi, dan periode tahun amal solih aktif Progshol"
      allowedRoles={["admin"]}
    >
      {(user) => (
        <div className="space-y-6">
          <AnimatedTabs
            layoutId="admin-master-tabs"
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { key: "users", label: "Pengguna" },
              { key: "divisions", label: "Divisi" },
              { key: "work_years", label: "Tahun Amal Solih" },
            ]}
          />

          {activeTab === "users" && <UsersTab currentUserId={user.id} />}
          {activeTab === "divisions" && <DivisionsTab />}
          {activeTab === "work_years" && <WorkYearsTab />}
        </div>
      )}
    </AppShell>
  );
}
