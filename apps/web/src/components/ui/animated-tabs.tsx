import { motion } from "motion/react";
import { cn } from "../../lib/utils";

export interface TabOption<T extends string> {
  key: T;
  label: string;
}

export function AnimatedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  layoutId = "active-pill-tab",
  className,
}: {
  tabs: TabOption<T>[];
  activeTab: T;
  onChange: (key: T) => void;
  layoutId?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-xs",
        className,
      )}
    >
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        return (
          <button
            key={tab.key}
            type="button"
            onClick={() => onChange(tab.key)}
            className={cn(
              "relative rounded-lg px-4 py-2 text-sm font-medium transition-colors",
              isActive ? "text-white" : "text-slate-600 hover:text-slate-900",
            )}
          >
            {isActive && (
              <motion.span
                layoutId={layoutId}
                transition={{ type: "spring", bounce: 0.25, duration: 0.45 }}
                className="absolute inset-0 rounded-lg bg-slate-900"
              />
            )}
            <span className="relative z-10">{tab.label}</span>
          </button>
        );
      })}
    </div>
  );
}
