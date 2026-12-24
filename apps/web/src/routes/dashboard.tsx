import { createFileRoute } from "@tanstack/react-router";
import { Building2, Mail, Shield } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { AppShell } from "../components/AppShell";

export const Route = createFileRoute("/dashboard")({
  component: DashboardPage,
});

function DashboardPage() {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  return (
    <AppShell
      title="Dashboard Progshol"
      subtitle="Ringkasan akun dan akses modul program amal solih tahunan"
    >
      {(user) => {
        const cards = [
          {
            title: "Email Aktif",
            value: user.email,
            desc: "Identitas login terdaftar di sistem",
            icon: <Mail className="h-4 w-4 text-sky-600" />,
          },
          {
            title: "Role Akses",
            value: `${user.role.name} (${user.role.code})`,
            desc: user.role.description || "Hak akses berbasis peran",
            icon: <Shield className="h-4 w-4 text-emerald-600" />,
          },
          {
            title: "Divisi",
            value: user.division?.name ?? "Lintas Divisi (Admin)",
            desc: "Unit amal solih penanggung jawab program",
            icon: <Building2 className="h-4 w-4 text-indigo-600" />,
          },
        ];

        return (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {cards.map((card, idx) => (
              <div
                key={card.title}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                className="relative block h-full w-full p-2"
              >
                <AnimatePresence>
                  {hoveredIdx === idx && (
                    <motion.span
                      className="absolute inset-0 block h-full w-full rounded-2xl bg-slate-200/70"
                      layoutId="dashboardHoverCard"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1, transition: { duration: 0.15 } }}
                      exit={{
                        opacity: 0,
                        transition: { duration: 0.15, delay: 0.1 },
                      }}
                    />
                  )}
                </AnimatePresence>

                <div className="relative z-10 h-full rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-500">
                      {card.title}
                    </span>
                    {card.icon}
                  </div>
                  <p className="mt-2 text-base font-semibold text-slate-900">
                    {card.value}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">{card.desc}</p>
                </div>
              </div>
            ))}
          </div>
        );
      }}
    </AppShell>
  );
}
