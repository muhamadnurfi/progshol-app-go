import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	ArrowRight,
	Check,
	Clock,
	Eye,
	EyeOff,
	Loader2,
	Lock,
	Mail,
} from "lucide-react";
import { motion } from "motion/react";
import { type FormEvent, useEffect, useState } from "react";
import { LoginEditorialPanel } from "../components/auth/LoginEditorialPanel";
import { LoginFieldWrapper } from "../components/auth/LoginFieldWrapper";
import { ApiError, authApi } from "../lib/api";
import { cn } from "../lib/utils";

export const Route = createFileRoute("/login")({
	component: LoginPage,
});

const INTERNAL_ROLES = ["Divisi", "Keuangan", "Keimaman", "Admin"] as const;
type InternalRoleLabel = (typeof INTERNAL_ROLES)[number];

export const REMEMBERED_IDENTIFIER_STORAGE_KEY =
	"progshol_remembered_identifier";

function getRememberedIdentifier(): string {
	if (typeof window === "undefined") return "";
	try {
		return (
			window.localStorage.getItem(REMEMBERED_IDENTIFIER_STORAGE_KEY)?.trim() ??
			""
		);
	} catch {
		return "";
	}
}

function saveRememberedIdentifier(identifier: string): void {
	if (typeof window === "undefined") return;
	const trimmed = identifier.trim();
	if (!trimmed) return;
	try {
		window.localStorage.setItem(REMEMBERED_IDENTIFIER_STORAGE_KEY, trimmed);
	} catch {
		// Abaikan jika localStorage tidak tersedia
	}
}

function clearRememberedIdentifier(): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.removeItem(REMEMBERED_IDENTIFIER_STORAGE_KEY);
	} catch {
		// Abaikan jika localStorage tidak tersedia
	}
}

function CtaBottomHairlineGlow() {
	return (
		<>
			<span
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-[12%] bottom-0 block h-[2px] bg-[linear-gradient(90deg,transparent_0%,#10B981_35%,#06B6D4_65%,transparent_100%)] opacity-80 transition-opacity duration-200 group-hover/btn:opacity-100"
			/>
			<span
				aria-hidden="true"
				className="pointer-events-none absolute inset-x-[22%] bottom-0 block h-[3px] bg-[linear-gradient(90deg,transparent_0%,#10B981_35%,#06B6D4_65%,transparent_100%)] opacity-0 blur-[3px] transition-opacity duration-200 group-hover/btn:opacity-90"
			/>
		</>
	);
}

export function LoginPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const [identifier, setIdentifier] = useState("");
	const [password, setPassword] = useState("");
	const [showPassword, setShowPassword] = useState(false);
	const [rememberSession, setRememberSession] = useState(true);
	const [showHelpNotice, setShowHelpNotice] = useState(false);
	const [activeRoleChip, setActiveRoleChip] =
		useState<InternalRoleLabel>("Keimaman");
	const [retryCountdown, setRetryCountdown] = useState(0);

	useEffect(() => {
		const savedIdentifier = getRememberedIdentifier();
		if (savedIdentifier) {
			setIdentifier((prev) => (prev === "" ? savedIdentifier : prev));
			setRememberSession(true);
		}
	}, []);

	const loginMutation = useMutation({
		mutationFn: authApi.login,
		onSuccess: (data, variables) => {
			setRetryCountdown(0);
			if (variables.remember_me) {
				saveRememberedIdentifier(variables.identifier);
			} else {
				clearRememberedIdentifier();
			}
			queryClient.setQueryData(["auth", "me"], { user: data.user });
			navigate({ to: "/" });
		},
		onError: (err) => {
			if (err instanceof ApiError && err.status === 429) {
				setRetryCountdown(err.retryAfterSeconds ?? 60);
			}
		},
	});

	useEffect(() => {
		if (retryCountdown <= 0) return;
		const timer = window.setInterval(() => {
			setRetryCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
		}, 1000);
		return () => window.clearInterval(timer);
	}, [retryCountdown]);

	const isRateLimited =
		loginMutation.isError &&
		loginMutation.error instanceof ApiError &&
		loginMutation.error.status === 429;

	const handleSubmit = (e: FormEvent) => {
		e.preventDefault();
		if (retryCountdown > 0) return;
		loginMutation.mutate({
			identifier: identifier.trim(),
			password,
			remember_me: rememberSession,
		});
	};

	return (
		<main className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden bg-slate-100 px-4 py-4 font-sans text-slate-900 antialiased sm:px-6 sm:py-6 lg:px-10 lg:py-6 xl:px-16 xl:py-8">
			{/* Outer page Aceternity radial-faded dot-grid texture on #F1F5F9 */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 bg-[radial-gradient(rgba(15,23,42,0.14)_1px,transparent_1px)] bg-size-[20px_20px] mask-[radial-gradient(ellipse_84%_80%_at_50%_50%,#000_35%,transparent_92%)]"
			/>

			{/* Centered Floating Split-Card Container (fits desktop/laptop viewports without vertical scroll) */}
			<motion.section
				initial={{ opacity: 0, y: 14 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ duration: 0.28, ease: [0.2, 0, 0, 1] }}
				aria-label="Halaman Masuk Progshol"
				className="relative z-10 grid w-full max-w-[980px] grid-cols-1 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-[0_32px_64px_-16px_rgba(15,23,42,0.12),0_12px_28px_-8px_rgba(15,23,42,0.06)] lg:min-h-[540px] lg:grid-cols-[48%_52%] xl:max-w-[1040px] xl:min-h-[580px]"
			>
				{/* Left Panel (48% width on desktop): Creative Editorial Visual */}
				<LoginEditorialPanel />

				{/* Right Panel (52% width on desktop): Clean Aceternity UI Login Form */}
				<div className="flex flex-col justify-center bg-white px-5 py-6 sm:px-8 sm:py-7 lg:px-10 lg:py-8 xl:px-12 xl:py-10">
					<div className="mx-auto flex w-full max-w-sm flex-col gap-5">
						{/* Heading & Subtitle */}
						<header className="flex flex-col gap-1">
							<h1 className="font-sans text-[22px] leading-[28px] font-bold tracking-[-0.02em] text-slate-900">
								Selamat Datang Kembali
							</h1>
							<p className="font-sans text-sm leading-5 text-slate-500">
								Masuk ke akun resmi organisasi Anda
							</p>
						</header>

						{/* Form */}
						<form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
							{loginMutation.isError &&
								(isRateLimited ? (
									<div
										role="alert"
										className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-sm text-amber-900"
									>
										<Clock
											className="mt-0.5 size-4 shrink-0 text-amber-600"
											aria-hidden="true"
										/>
										<div className="min-w-0 space-y-1">
											<p className="font-medium">
												Terlalu banyak percobaan login.
											</p>
											<p className="text-xs text-amber-800 wrap-break-word">
												{retryCountdown > 0 ? (
													<>
														Silakan tunggu{" "}
														<span className="font-mono font-semibold tabular-nums">
															{retryCountdown} detik
														</span>{" "}
														sebelum mencoba masuk kembali.
													</>
												) : (
													"Anda dapat mencoba masuk kembali sekarang."
												)}
											</p>
										</div>
									</div>
								) : (
									<div
										role="alert"
										className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-sm text-rose-700 wrap-break-word"
									>
										{loginMutation.error.message}
									</div>
								))}

							{/* Email / Username Identifier Input */}
							<div className="flex flex-col gap-1.5">
								<label htmlFor="identifier" className="sr-only">
									Email atau Username
								</label>
								<LoginFieldWrapper>
									<Mail
										className="size-[18px] shrink-0 text-slate-500"
										aria-hidden="true"
									/>
									<input
										id="identifier"
										name="username"
										type="text"
										autoComplete="username"
										required
										value={identifier}
										onChange={(e) => setIdentifier(e.target.value)}
										placeholder="Email atau username"
										className="w-full min-w-0 border-0 bg-transparent p-0 font-sans text-base leading-5 text-slate-900 outline-none placeholder:text-slate-500 sm:text-sm"
									/>
								</LoginFieldWrapper>
							</div>

							{/* Password Input */}
							<div className="flex flex-col gap-1.5">
								<label htmlFor="password" className="sr-only">
									Password
								</label>
								<LoginFieldWrapper>
									<Lock
										className="size-[18px] shrink-0 text-slate-500"
										aria-hidden="true"
									/>
									<input
										id="password"
										name="password"
										type={showPassword ? "text" : "password"}
										autoComplete="current-password"
										required
										value={password}
										onChange={(e) => setPassword(e.target.value)}
										placeholder="Kata sandi"
										className="w-full min-w-0 border-0 bg-transparent p-0 font-sans text-base leading-5 text-slate-900 outline-none placeholder:text-slate-500 sm:text-sm"
									/>
									<button
										type="button"
										onClick={() => setShowPassword((prev) => !prev)}
										aria-label={
											showPassword
												? "Sembunyikan kata sandi"
												: "Tampilkan kata sandi"
										}
										className="flex shrink-0 items-center justify-center rounded-md p-0.5 text-slate-500 transition-colors duration-150 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#065F46] focus-visible:outline-none"
									>
										{showPassword ? (
											<EyeOff className="size-[18px]" aria-hidden="true" />
										) : (
											<Eye className="size-[18px]" aria-hidden="true" />
										)}
									</button>
								</LoginFieldWrapper>
							</div>

							{/* Compact Utility Row */}
							<div className="flex items-center justify-between gap-2 pt-0.5">
								<label
									htmlFor="remember-session"
									className="inline-flex cursor-pointer items-center gap-2 select-none"
								>
									<span className="relative inline-flex size-4 shrink-0 items-center justify-center">
										<input
											id="remember-session"
											type="checkbox"
											checked={rememberSession}
											onChange={(e) => {
												const nextChecked = e.target.checked;
												setRememberSession(nextChecked);
												if (!nextChecked) {
													clearRememberedIdentifier();
												}
											}}
											className="peer size-4 cursor-pointer appearance-none rounded-[5px] border border-slate-300 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors duration-150 checked:border-[#065F46] checked:bg-[#065F46] focus-visible:ring-2 focus-visible:ring-[#065F46]/40 focus-visible:outline-none"
										/>
										<Check
											aria-hidden="true"
											className="pointer-events-none absolute size-3 stroke-[3] text-white opacity-0 transition-opacity duration-150 peer-checked:opacity-100"
										/>
									</span>
									<span className="font-sans text-[13px] leading-[18px] text-slate-700">
										Ingat sesi saya
									</span>
								</label>

								<button
									type="button"
									onClick={() => setShowHelpNotice((prev) => !prev)}
									aria-expanded={showHelpNotice}
									className="cursor-pointer font-sans text-xs leading-4 font-medium tracking-[0.01em] text-[#065F46] underline-offset-4 transition-colors duration-150 hover:underline focus-visible:rounded focus-visible:ring-2 focus-visible:ring-[#065F46]/40 focus-visible:outline-none"
								>
									Bantuan akses?
								</button>
							</div>

							{/* Inline Access Help Notice */}
							{showHelpNotice && (
								<div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] px-3.5 py-2.5 font-sans text-[13px] leading-[18px] text-[#065F46]">
									Hubungi Sekretariat Admin Progshol untuk aktivasi akun atau
									pengaturan ulang kata sandi organisasi.
								</div>
							)}

							{/* Primary CTA Button: deep forest-emerald to slate-900 gradient with Aceternity cyan/emerald bottom hairline glow */}
							<button
								type="submit"
								disabled={loginMutation.isPending || retryCountdown > 0}
								aria-label={
									!loginMutation.isPending && retryCountdown <= 0
										? "Masuk ke Progshol"
										: undefined
								}
								className="group/btn relative mt-1 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl bg-[linear-gradient(135deg,#065F46_0%,#0F172A_100%)] px-4 py-3 font-sans text-[13px] leading-[18px] font-semibold text-white shadow-[0_8px_20px_-6px_rgba(6,95,70,0.42),0_4px_10px_-4px_rgba(15,23,42,0.25)] transition-[transform,box-shadow,opacity] duration-150 ease-out hover:-translate-y-px hover:shadow-[0_12px_24px_-6px_rgba(6,95,70,0.50),0_6px_16px_-2px_rgba(6,182,212,0.24)] focus-visible:ring-2 focus-visible:ring-[#065F46] focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-60"
							>
								{loginMutation.isPending ? (
									<>
										<Loader2
											className="size-4 animate-spin"
											aria-hidden="true"
										/>
										<span>Memproses...</span>
									</>
								) : retryCountdown > 0 ? (
									<span className="font-mono tabular-nums">
										Tunggu {retryCountdown} detik...
									</span>
								) : (
									<>
										<span>Masuk</span>
										<ArrowRight className="size-[18px]" aria-hidden="true" />
									</>
								)}
								<CtaBottomHairlineGlow />
							</button>
						</form>

						{/* Bottom Internal Governance Footer */}
						<footer className="flex flex-col items-center gap-3 pt-1">
							<div className="flex w-full items-center gap-3">
								<div className="h-px flex-1 bg-slate-200" />
								<span className="font-sans text-xs leading-4 font-medium tracking-[0.01em] whitespace-nowrap text-slate-500">
									Akses Internal Terpadu
								</span>
								<div className="h-px flex-1 bg-slate-200" />
							</div>

							<fieldset className="m-0 flex w-full flex-wrap items-center justify-center gap-2 border-0 p-0">
								<legend className="sr-only">Peran akses internal</legend>
								{INTERNAL_ROLES.map((role) => {
									const isPressed = activeRoleChip === role;
									return (
										<button
											key={role}
											type="button"
											aria-pressed={isPressed}
											onClick={() => setActiveRoleChip(role)}
											className={cn(
												"cursor-pointer rounded-full border px-3.5 py-1 font-sans text-xs leading-4 font-medium tracking-[0.01em] transition-colors duration-150 ease-out focus-visible:ring-2 focus-visible:ring-[#065F46]/40 focus-visible:outline-none",
												isPressed
													? "border-[#A7F3D0] bg-[#ECFDF5] text-[#065F46]"
													: "border-slate-200 bg-slate-100 text-slate-700 hover:border-slate-300",
											)}
										>
											{role}
										</button>
									);
								})}
							</fieldset>

							<p className="text-center font-sans text-xs leading-4 font-medium tracking-[0.01em] text-slate-500">
								Tahun Amal Solih 2026 • Dikelola oleh Admin
							</p>
						</footer>
					</div>
				</div>
			</motion.section>
		</main>
	);
}
