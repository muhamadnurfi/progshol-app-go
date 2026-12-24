import { Link, type LinkProps } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  createContext,
  useContext,
  useState,
} from "react";
import { cn } from "../../lib/utils";

interface SidebarContextProps {
  open: boolean;
  setOpen: Dispatch<SetStateAction<boolean>>;
  animate: boolean;
}

const SidebarContext = createContext<SidebarContextProps | undefined>(
  undefined,
);

export function useSidebar() {
  const ctx = useContext(SidebarContext);
  if (!ctx) {
    throw new Error("useSidebar harus digunakan di dalam SidebarProvider");
  }
  return ctx;
}

export function Sidebar({
  children,
  open: openProp,
  setOpen: setOpenProp,
  animate = true,
}: {
  children: ReactNode;
  open?: boolean;
  setOpen?: Dispatch<SetStateAction<boolean>>;
  animate?: boolean;
}) {
  const [openState, setOpenState] = useState(false);
  const open = openProp !== undefined ? openProp : openState;
  const setOpen = setOpenProp !== undefined ? setOpenProp : setOpenState;

  return (
    <SidebarContext.Provider value={{ open, setOpen, animate }}>
      {children}
    </SidebarContext.Provider>
  );
}

export function SidebarBody({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <>
      <DesktopSidebar className={className}>{children}</DesktopSidebar>
      <MobileSidebar className={className}>{children}</MobileSidebar>
    </>
  );
}

function DesktopSidebar({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { open, setOpen, animate } = useSidebar();
  return (
    <motion.aside
      className={cn(
        "hidden h-screen shrink-0 flex-col border-r border-slate-200 bg-white px-3 py-4 md:flex",
        className,
      )}
      animate={{
        width: animate ? (open ? 256 : 72) : 256,
      }}
      transition={{ duration: 0.2, ease: "easeInOut" }}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      {children}
    </motion.aside>
  );
}

function MobileSidebar({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const { open, setOpen } = useSidebar();
  return (
    <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 md:hidden">
      <span className="text-base font-bold tracking-tight text-slate-900">
        Progshol
      </span>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Buka menu"
        className="rounded-lg p-1.5 text-slate-700 hover:bg-slate-100"
      >
        <Menu className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ x: "-100%", opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: "-100%", opacity: 0 }}
            transition={{ duration: 0.25, ease: "easeInOut" }}
            className={cn(
              "fixed inset-0 z-50 flex flex-col justify-between bg-white p-6",
              className,
            )}
          >
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Tutup menu"
              className="absolute top-4 right-4 rounded-lg p-2 text-slate-700 hover:bg-slate-100"
            >
              <X className="h-5 w-5" />
            </button>
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export interface SidebarNavItem {
  label: string;
  to: LinkProps["to"];
  icon: ReactNode;
}

export function SidebarLink({
  link,
  className,
}: {
  link: SidebarNavItem;
  className?: string;
}) {
  const { open, setOpen, animate } = useSidebar();
  return (
    <Link
      to={link.to}
      onClick={() => setOpen(false)}
      className={cn(
        "group/sidebar flex items-center gap-3 rounded-lg px-2.5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 [&.active]:bg-slate-900 [&.active]:text-white",
        className,
      )}
    >
      <span className="shrink-0">{link.icon}</span>
      <motion.span
        animate={{
          display: animate ? (open ? "inline-block" : "none") : "inline-block",
          opacity: animate ? (open ? 1 : 0) : 1,
        }}
        transition={{ duration: 0.15 }}
        className="whitespace-pre text-sm transition duration-150 group-hover/sidebar:translate-x-0.5"
      >
        {link.label}
      </motion.span>
    </Link>
  );
}
