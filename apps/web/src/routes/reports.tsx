import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import {
	AlertCircle,
	BarChart3,
	CheckCircle2,
	ClipboardCheck,
	ClipboardList,
	FileDown,
	FileSpreadsheet,
	Loader2,
	ReceiptText,
	RefreshCw,
	Wallet,
	X,
} from "lucide-react";
import { type ComponentType, useMemo, useState } from "react";
import { AppShell } from "../components/AppShell";
import { ReportFilterPanel } from "../components/reports/ReportFilterPanel";
import {
	ReportKpiCards,
	type ReportKpiPayload,
} from "../components/reports/ReportKpiCards";
import {
	type ReportPreviewPayload,
	ReportPreviewTables,
} from "../components/reports/ReportPreviewTables";
import {
	getReportDefinition,
	getVisibleReportDefinitions,
	INITIAL_REPORT_FILTERS,
	KEUANGAN_ALLOWED_STATUSES,
	type ReportFilterState,
	sanitizeReportFilters,
} from "../components/reports/reportConfig";
import {
	type AppliedReportFilters,
	type AuthUser,
	programsApi,
	type ReportExportFormat,
	type ReportQueryFilters,
	type ReportType,
	reportsApi,
} from "../lib/api";
import { cn, formatDateTimeID } from "../lib/utils";

export const Route = createFileRoute("/reports")({
	component: ReportsPage,
});

const REPORT_ICONS: Record<
	ReportType,
	ComponentType<{ className?: string }>
> = {
	programs: ClipboardList,
	budgets: Wallet,
	realizations: ReceiptText,
	evaluations: ClipboardCheck,
	annual_summary: BarChart3,
};

interface ResolvedReportPreview {
	title: string;
	generatedAt: string;
	generatedBy: string;
	appliedFilters: AppliedReportFilters;
	kpi: ReportKpiPayload;
	preview: ReportPreviewPayload;
}

async function fetchReportPreview(
	reportType: ReportType,
	filters: ReportQueryFilters,
): Promise<ResolvedReportPreview> {
	switch (reportType) {
		case "programs": {
			const res = await reportsApi.getPrograms(filters);
			const env = res.data;
			return {
				title: env.title,
				generatedAt: env.generated_at,
				generatedBy: env.generated_by,
				appliedFilters: env.filters,
				kpi: { type: "programs", summary: env.summary },
				preview: {
					type: "programs",
					summary: env.summary,
					items: env.items,
				},
			};
		}

		case "budgets": {
			const res = await reportsApi.getBudgets(filters);
			const env = res.data;
			return {
				title: env.title,
				generatedAt: env.generated_at,
				generatedBy: env.generated_by,
				appliedFilters: env.filters,
				kpi: { type: "budgets", summary: env.summary },
				preview: {
					type: "budgets",
					summary: env.summary,
					items: env.items,
				},
			};
		}

		case "realizations": {
			const res = await reportsApi.getRealizations(filters);
			const env = res.data;
			return {
				title: env.title,
				generatedAt: env.generated_at,
				generatedBy: env.generated_by,
				appliedFilters: env.filters,
				kpi: { type: "realizations", summary: env.summary },
				preview: {
					type: "realizations",
					summary: env.summary,
					items: env.items,
				},
			};
		}

		case "evaluations": {
			const res = await reportsApi.getEvaluations(filters);
			const env = res.data;
			return {
				title: env.title,
				generatedAt: env.generated_at,
				generatedBy: env.generated_by,
				appliedFilters: env.filters,
				kpi: { type: "evaluations", summary: env.summary },
				preview: {
					type: "evaluations",
					summary: env.summary,
					items: env.items,
				},
			};
		}

		case "annual_summary": {
			const res = await reportsApi.getAnnualSummary(filters);
			const env = res.data;
			return {
				title: env.title,
				generatedAt: env.generated_at,
				generatedBy: env.generated_by,
				appliedFilters: env.filters,
				kpi: { type: "annual_summary", summary: env.summary },
				preview: {
					type: "annual_summary",
					summary: env.summary,
					items: env.items,
				},
			};
		}
	}
}

function ReportsPage() {
	return (
		<AppShell
			title="Laporan & Analitik"
			subtitle="Pratinjau KPI, tabel rincian, serta ekspor laporan Program Amal Solih ke format Excel (.xlsx) dan PDF (.pdf)"
			allowedRoles={["admin", "keimaman", "keuangan", "divisi"]}
		>
			{(user) => <ReportsContent user={user} />}
		</AppShell>
	);
}

function ReportsContent({ user }: { user: AuthUser }) {
	const visibleReports = useMemo(
		() => getVisibleReportDefinitions(user.role.code),
		[user.role.code],
	);

	const [selectedType, setSelectedType] = useState<ReportType>("programs");
	const [filters, setFilters] = useState<ReportFilterState>(
		INITIAL_REPORT_FILTERS,
	);
	const [exportingFormat, setExportingFormat] =
		useState<ReportExportFormat | null>(null);
	const [exportBanner, setExportBanner] = useState<{
		type: "success" | "error";
		message: string;
	} | null>(null);

	const activeReportType: ReportType = visibleReports.some(
		(r) => r.key === selectedType,
	)
		? selectedType
		: (visibleReports[0]?.key ?? "programs");

	const activeDef = getReportDefinition(activeReportType);

	const dateRangeInvalid = Boolean(
		activeDef.filters.dateRange &&
			filters.start_date &&
			filters.end_date &&
			filters.start_date > filters.end_date,
	);

	const queryFilters = useMemo(
		() => sanitizeReportFilters(activeReportType, filters, user.role.code),
		[activeReportType, filters, user.role.code],
	);

	const { data: refsRes } = useQuery({
		queryKey: ["programs", "references"],
		queryFn: programsApi.getReferences,
	});

	const programDropdownWorkYear =
		filters.work_year_id && filters.work_year_id !== "all"
			? filters.work_year_id
			: undefined;

	const { data: programsListRes, isLoading: loadingPrograms } = useQuery({
		queryKey: [
			"reports",
			"program-options",
			{
				work_year_id: programDropdownWorkYear,
				division_id:
					user.role.code === "divisi"
						? undefined
						: filters.division_id || undefined,
				include_archived: filters.include_archived,
			},
		],
		queryFn: () =>
			programsApi.list({
				work_year_id: programDropdownWorkYear,
				division_id:
					user.role.code === "divisi"
						? undefined
						: filters.division_id || undefined,
				archived: filters.include_archived ? "all" : "false",
			}),
		enabled: activeDef.filters.program,
	});

	const programOptions = useMemo(() => {
		const raw = programsListRes?.data ?? [];
		if (user.role.code === "keuangan") {
			return raw.filter((p) => KEUANGAN_ALLOWED_STATUSES.includes(p.status));
		}
		return raw;
	}, [programsListRes?.data, user.role.code]);

	const {
		data: previewData,
		isLoading: loadingPreview,
		isFetching: fetchingPreview,
		isError: previewError,
		error: previewErrorObj,
		refetch: refetchPreview,
	} = useQuery({
		queryKey: ["reports", "preview", activeReportType, queryFilters],
		queryFn: () => fetchReportPreview(activeReportType, queryFilters),
		enabled: !dateRangeInvalid,
	});

	const handleSelectReportType = (nextType: ReportType) => {
		setSelectedType(nextType);
		setExportBanner(null);
	};

	const handleFilterChange = (patch: Partial<ReportFilterState>) => {
		setFilters((prev) => ({ ...prev, ...patch }));
		setExportBanner(null);
	};

	const handleResetFilters = () => {
		setFilters(INITIAL_REPORT_FILTERS);
		setExportBanner(null);
	};

	const handleExport = async (format: ReportExportFormat) => {
		if (exportingFormat !== null || dateRangeInvalid) return;
		setExportingFormat(format);
		setExportBanner(null);
		try {
			const { filename } = await reportsApi.exportReport(
				activeReportType,
				format,
				queryFilters,
			);
			setExportBanner({
				type: "success",
				message: `Laporan berhasil diunduh: ${filename}`,
			});
		} catch (err) {
			const message =
				err instanceof Error && err.message
					? err.message
					: "Gagal mengunduh file laporan. Silakan coba lagi.";
			setExportBanner({
				type: "error",
				message,
			});
		} finally {
			setExportingFormat(null);
		}
	};

	const workYears = refsRes?.data.work_years ?? [];
	const divisions = refsRes?.data.divisions ?? [];

	return (
		<div className="space-y-6">
			{/* 1. Pemilih 5 Jenis Laporan */}
			<section aria-label="Pilih jenis laporan">
				<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
					{visibleReports.map((def) => {
						const Icon = REPORT_ICONS[def.key];
						const isActive = def.key === activeReportType;
						return (
							<button
								key={def.key}
								type="button"
								onClick={() => handleSelectReportType(def.key)}
								className={cn(
									"group flex h-full flex-col items-start rounded-2xl border p-4 text-left transition-all shadow-xs",
									isActive
										? "border-emerald-500 bg-linear-to-br from-emerald-50/90 via-white to-teal-50/60 ring-1 ring-emerald-500/20"
										: "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70",
								)}
							>
								<div className="flex w-full items-center justify-between gap-2">
									<div
										className={cn(
											"flex size-9 items-center justify-center rounded-xl transition-colors",
											isActive
												? "bg-emerald-600 text-white shadow-xs"
												: "bg-slate-100 text-slate-600 group-hover:bg-slate-200/80 group-hover:text-slate-900",
										)}
									>
										<Icon className="size-4" />
									</div>
									{isActive && (
										<span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
											Aktif
										</span>
									)}
								</div>
								<h2
									className={cn(
										"mt-3 text-sm font-semibold leading-snug",
										isActive ? "text-emerald-950" : "text-slate-900",
									)}
								>
									{def.shortLabel}
								</h2>
								<p className="mt-1 text-xs leading-relaxed text-slate-500 line-clamp-2">
									{def.description}
								</p>
							</button>
						);
					})}
				</div>
			</section>

			{/* 2. Header Laporan Aktif + Tombol Ekspor Excel & PDF */}
			<section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
				<div
					aria-hidden="true"
					className="pointer-events-none absolute inset-0 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] bg-size-[18px_18px] opacity-35 mask-[radial-gradient(ellipse_60%_80%_at_90%_20%,#000_25%,transparent_100%)]"
				/>
				<div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-lg font-bold tracking-tight text-slate-900">
								{activeDef.label}
							</h2>
							{previewData?.appliedFilters.work_year_label && (
								<span className="inline-flex items-center rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-mono text-xs font-semibold text-emerald-800 tabular-nums">
									{previewData.appliedFilters.work_year_label}
								</span>
							)}
							{previewData?.appliedFilters.division_name && (
								<span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
									{previewData.appliedFilters.division_name}
								</span>
							)}
						</div>
						<p className="mt-1 text-xs text-slate-500">
							{activeDef.description}
						</p>
						{previewData && (
							<p className="mt-2 font-mono text-[11px] text-slate-400 tabular-nums">
								Pratinjau diperbarui {formatDateTimeID(previewData.generatedAt)}{" "}
								• Oleh {previewData.generatedBy}
							</p>
						)}
					</div>

					<div className="flex flex-wrap items-center gap-2.5">
						<button
							type="button"
							onClick={() => refetchPreview()}
							disabled={fetchingPreview || dateRangeInvalid}
							className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50"
						>
							<RefreshCw
								className={cn("size-3.5", fetchingPreview && "animate-spin")}
							/>
							Segarkan
						</button>

						<button
							type="button"
							onClick={() => handleExport("xlsx")}
							disabled={exportingFormat !== null || dateRangeInvalid}
							className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-emerald-600 to-teal-600 px-4 text-xs font-semibold text-white shadow-xs transition hover:from-emerald-700 hover:to-teal-700 disabled:cursor-not-allowed disabled:opacity-60"
						>
							{exportingFormat === "xlsx" ? (
								<>
									<Loader2 className="size-4 animate-spin" />
									Menyiapkan Excel...
								</>
							) : (
								<>
									<FileSpreadsheet className="size-4" />
									Unduh Excel (.xlsx)
								</>
							)}
						</button>

						<button
							type="button"
							onClick={() => handleExport("pdf")}
							disabled={exportingFormat !== null || dateRangeInvalid}
							className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-slate-900 to-slate-800 px-4 text-xs font-semibold text-white shadow-xs transition hover:from-slate-800 hover:to-slate-700 disabled:cursor-not-allowed disabled:opacity-60"
						>
							{exportingFormat === "pdf" ? (
								<>
									<Loader2 className="size-4 animate-spin" />
									Menyiapkan PDF...
								</>
							) : (
								<>
									<FileDown className="size-4" />
									Unduh PDF (.pdf)
								</>
							)}
						</button>
					</div>
				</div>
			</section>

			{/* Banner Notifikasi Ekspor (Sukses / Error) */}
			{exportBanner && (
				<output
					className={cn(
						"flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm shadow-xs",
						exportBanner.type === "success"
							? "border-emerald-200 bg-emerald-50 text-emerald-800"
							: "border-red-200 bg-red-50 text-red-800",
					)}
				>
					<div className="flex items-center gap-2.5">
						{exportBanner.type === "success" ? (
							<CheckCircle2 className="size-4 shrink-0 text-emerald-600" />
						) : (
							<AlertCircle className="size-4 shrink-0 text-red-600" />
						)}
						<span className="text-xs font-medium wrap-break-word">
							{exportBanner.message}
						</span>
					</div>
					<button
						type="button"
						onClick={() => setExportBanner(null)}
						aria-label="Tutup notifikasi"
						className="rounded-md p-1 opacity-75 transition hover:bg-black/5 hover:opacity-100"
					>
						<X className="size-4" />
					</button>
				</output>
			)}

			{/* 3. Panel Filter Terpusat Dinamis */}
			<ReportFilterPanel
				user={user}
				reportType={activeReportType}
				filters={filters}
				onChange={handleFilterChange}
				onReset={handleResetFilters}
				workYears={workYears}
				divisions={divisions}
				programs={programOptions}
				loadingPrograms={loadingPrograms}
				dateRangeInvalid={dateRangeInvalid}
			/>

			{/* 4. Pratinjau KPI Ringkas */}
			{!dateRangeInvalid && !previewError && (
				<ReportKpiCards
					payload={previewData?.kpi ?? null}
					isLoading={loadingPreview}
				/>
			)}

			{/* 5. Pratinjau Tabel Data */}
			{dateRangeInvalid ? (
				<div className="rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 text-xs text-amber-800 shadow-xs">
					Perbaiki rentang tanggal pada panel filter agar pratinjau laporan
					dapat dimuat.
				</div>
			) : (
				<ReportPreviewTables
					payload={previewData?.preview ?? null}
					isLoading={loadingPreview}
					isError={previewError}
					errorMessage={
						previewErrorObj instanceof Error
							? previewErrorObj.message
							: undefined
					}
					onRetry={() => refetchPreview()}
				/>
			)}
		</div>
	);
}
