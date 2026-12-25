import { TanStackDevtools } from "@tanstack/react-devtools";
import type { QueryClient } from "@tanstack/react-query";
import {
	createRootRouteWithContext,
	type ErrorComponentProps,
	HeadContent,
	Link,
	Scripts,
	useRouter,
} from "@tanstack/react-router";
import { TanStackRouterDevtoolsPanel } from "@tanstack/react-router-devtools";
import {
	AlertTriangle,
	ArrowLeft,
	Compass,
	Home,
	RefreshCw,
	Sparkles,
} from "lucide-react";

import TanStackQueryDevtools from "../integrations/tanstack-query/devtools";

import appCss from "../styles.css?url";

interface MyRouterContext {
	queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<MyRouterContext>()({
	head: () => ({
		meta: [
			{
				charSet: "utf-8",
			},
			{
				name: "viewport",
				content: "width=device-width, initial-scale=1",
			},
			{
				title: "Progshol — Sistem Manajemen Program Amal Solih Tahunan",
			},
		],
		links: [
			{
				rel: "icon",
				href: "data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22/%3E",
			},
			{
				rel: "preconnect",
				href: "https://fonts.googleapis.com",
			},
			{
				rel: "preconnect",
				href: "https://fonts.gstatic.com",
				crossOrigin: "anonymous",
			},
			{
				rel: "stylesheet",
				href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600;700&family=Lexend+Deca:wght@300;400;500;600;700;800&display=swap",
			},
			{
				rel: "stylesheet",
				href: appCss,
			},
		],
	}),
	errorComponent: RootErrorComponent,
	notFoundComponent: RootNotFoundComponent,
	shellComponent: RootDocument,
});

function RootErrorComponent({ error, reset }: ErrorComponentProps) {
	const router = useRouter();
	const errorMessage =
		error instanceof Error && error.message
			? error.message
			: "Terjadi kesalahan yang tidak terduga saat memuat halaman.";

	const handleRetry = () => {
		reset();
		router.invalidate();
	};

	return (
		<main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-12 text-slate-900">
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[20px_20px] opacity-60" />
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_25%,#f8fafc_80%)]" />

			<section className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200/90 bg-white/95 p-8 shadow-xl shadow-slate-200/60 backdrop-blur-sm">
				<div className="flex items-start gap-4">
					<div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
						<AlertTriangle className="size-6" />
					</div>
					<div className="min-w-0 flex-1">
						<span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-medium text-slate-600">
							GALAT APLIKASI
						</span>
						<h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
							Terjadi Gangguan Saat Memuat Halaman
						</h1>
						<p className="mt-1.5 text-sm leading-relaxed text-slate-600">
							Maaf, aplikasi mengalami kendala teknis. Silakan coba muat ulang
							halaman ini atau kembali ke dashboard utama.
						</p>
					</div>
				</div>

				<div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
					<p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
						Detail Kesalahan
					</p>
					<p className="mt-1 font-mono text-xs wrap-break-word text-slate-700">
						{errorMessage}
					</p>
				</div>

				<div className="mt-6 flex flex-wrap items-center gap-3">
					<button
						type="button"
						onClick={handleRetry}
						className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
					>
						<RefreshCw className="size-4" />
						Coba Lagi
					</button>
					<Link
						to="/"
						className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
					>
						<Home className="size-4" />
						Kembali ke Dashboard
					</Link>
				</div>

				<div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
					<div className="flex size-6 items-center justify-center rounded-md bg-slate-900 text-white">
						<Sparkles className="size-3.5" />
					</div>
					<span>Progshol — Sistem Manajemen Program Amal Solih Tahunan</span>
				</div>
			</section>
		</main>
	);
}

function RootNotFoundComponent() {
	return (
		<main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-slate-50 px-4 py-12 text-slate-900">
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[20px_20px] opacity-60" />
			<div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_25%,#f8fafc_80%)]" />

			<section className="relative z-10 w-full max-w-lg rounded-2xl border border-slate-200/90 bg-white/95 p-8 shadow-xl shadow-slate-200/60 backdrop-blur-sm">
				<div className="flex items-start gap-4">
					<div className="flex size-12 shrink-0 items-center justify-center rounded-xl border border-emerald-200 bg-emerald-50 text-emerald-700">
						<Compass className="size-6" />
					</div>
					<div className="min-w-0 flex-1">
						<span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-emerald-700">
							404 • HALAMAN TIDAK DITEMUKAN
						</span>
						<h1 className="mt-2 text-xl font-bold tracking-tight text-slate-900">
							Halaman Tidak Tersedia
						</h1>
						<p className="mt-1.5 text-sm leading-relaxed text-slate-600">
							Alamat halaman yang Anda tuju tidak ditemukan, sudah dihapus, atau
							telah dipindahkan ke rute lain.
						</p>
					</div>
				</div>

				<div className="mt-6 flex flex-wrap items-center gap-3">
					<Link
						to="/"
						className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-emerald-700"
					>
						<Home className="size-4" />
						Kembali ke Dashboard
					</Link>
					<button
						type="button"
						onClick={() => window.history.back()}
						className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 hover:text-slate-900"
					>
						<ArrowLeft className="size-4" />
						Halaman Sebelumnya
					</button>
				</div>

				<div className="mt-6 flex items-center gap-2 border-t border-slate-100 pt-4 text-xs text-slate-500">
					<div className="flex size-6 items-center justify-center rounded-md bg-slate-900 text-white">
						<Sparkles className="size-3.5" />
					</div>
					<span>Progshol — Sistem Manajemen Program Amal Solih Tahunan</span>
				</div>
			</section>
		</main>
	);
}

function RootDocument({ children }: { children: React.ReactNode }) {
	return (
		<html lang="id">
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<TanStackDevtools
					config={{
						position: "bottom-right",
					}}
					plugins={[
						{
							name: "Tanstack Router",
							render: <TanStackRouterDevtoolsPanel />,
						},
						TanStackQueryDevtools,
					]}
				/>
				<Scripts />
			</body>
		</html>
	);
}
