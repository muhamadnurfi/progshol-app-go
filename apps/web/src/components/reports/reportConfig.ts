import type {
	EvaluationStatus,
	ProgramStatus,
	ReportQueryFilters,
	ReportType,
	Role,
} from "../../lib/api";
import { PROGRAM_STATUS_OPTIONS } from "../programs/ProgramStatusBadge";

export interface ReportFilterState {
	work_year_id: string;
	division_id: string;
	program_id: string;
	status: string;
	start_date: string;
	end_date: string;
	evaluation_status: EvaluationStatus | "";
	include_archived: boolean;
}

export const INITIAL_REPORT_FILTERS: ReportFilterState = {
	work_year_id: "",
	division_id: "",
	program_id: "",
	status: "",
	start_date: "",
	end_date: "",
	evaluation_status: "",
	include_archived: false,
};

export interface ReportFilterCapabilities {
	status: boolean;
	program: boolean;
	dateRange: boolean;
	dateRangeLabel: string;
	evaluationStatus: boolean;
	includeArchived: boolean;
}

export interface ReportDefinition {
	key: ReportType;
	label: string;
	shortLabel: string;
	description: string;
	allowedRoles: Role["code"][];
	filters: ReportFilterCapabilities;
}

export const REPORT_DEFINITIONS: ReportDefinition[] = [
	{
		key: "programs",
		label: "Laporan Program Amal Solih",
		shortLabel: "Program Amal Solih",
		description:
			"Rekapitulasi seluruh Program Amal Solih, progres pelaksanaan, status, dan serapan anggaran.",
		allowedRoles: ["admin", "keimaman", "keuangan", "divisi"],
		filters: {
			status: true,
			program: true,
			dateRange: true,
			dateRangeLabel: "Rentang Periode Program",
			evaluationStatus: true,
			includeArchived: true,
		},
	},
	{
		key: "budgets",
		label: "Laporan Anggaran",
		shortLabel: "Anggaran",
		description:
			"Rincian pagu aktif per program, daftar komponen kebutuhan, serta riwayat revisi anggaran.",
		allowedRoles: ["admin", "keimaman", "keuangan", "divisi"],
		filters: {
			status: true,
			program: true,
			dateRange: true,
			dateRangeLabel: "Rentang Periode Program",
			evaluationStatus: false,
			includeArchived: true,
		},
	},
	{
		key: "realizations",
		label: "Laporan Realisasi Pengeluaran",
		shortLabel: "Realisasi Pengeluaran",
		description:
			"Buku besar transaksi realisasi pengeluaran anggaran lengkap dengan komponen dan pencatat.",
		allowedRoles: ["admin", "keimaman", "keuangan", "divisi"],
		filters: {
			status: true,
			program: true,
			dateRange: true,
			dateRangeLabel: "Rentang Tanggal Transaksi",
			evaluationStatus: false,
			includeArchived: true,
		},
	},
	{
		key: "evaluations",
		label: "Laporan Evaluasi Program",
		shortLabel: "Evaluasi Program",
		description:
			"Dokumentasi hasil pelaksanaan, target tercapai, kendala, saran perbaikan, dan realisasi akhir.",
		allowedRoles: ["admin", "keimaman", "keuangan", "divisi"],
		filters: {
			status: true,
			program: true,
			dateRange: true,
			dateRangeLabel: "Rentang Periode Program",
			evaluationStatus: true,
			includeArchived: true,
		},
	},
	{
		key: "annual_summary",
		label: "Laporan Ringkasan Tahunan",
		shortLabel: "Ringkasan Tahunan",
		description:
			"Ringkasan eksekutif kinerja program, distribusi status, dan rekapitulasi anggaran per divisi.",
		allowedRoles: ["admin", "keimaman", "keuangan"],
		filters: {
			status: false,
			program: false,
			dateRange: true,
			dateRangeLabel: "Rentang Periode Program",
			evaluationStatus: false,
			includeArchived: true,
		},
	},
];

export const KEUANGAN_ALLOWED_STATUSES: ProgramStatus[] = [
	"approved",
	"in_progress",
	"completed",
];

export function getVisibleReportDefinitions(
	role: Role["code"],
): ReportDefinition[] {
	return REPORT_DEFINITIONS.filter((item) => item.allowedRoles.includes(role));
}

export function getReportDefinition(reportType: ReportType): ReportDefinition {
	return (
		REPORT_DEFINITIONS.find((item) => item.key === reportType) ??
		REPORT_DEFINITIONS[0]
	);
}

export function getStatusOptionsForRole(
	role: Role["code"],
): { value: ProgramStatus; label: string }[] {
	if (role === "keuangan") {
		return PROGRAM_STATUS_OPTIONS.filter((opt) =>
			KEUANGAN_ALLOWED_STATUSES.includes(opt.value),
		);
	}
	return PROGRAM_STATUS_OPTIONS;
}

export function sanitizeReportFilters(
	reportType: ReportType,
	filters: ReportFilterState,
	role: Role["code"],
): ReportQueryFilters {
	const def = getReportDefinition(reportType);
	const allowedStatuses = getStatusOptionsForRole(role).map((s) => s.value);

	const effectiveStatus =
		def.filters.status &&
		filters.status &&
		allowedStatuses.includes(filters.status as ProgramStatus)
			? filters.status
			: undefined;

	return {
		work_year_id: filters.work_year_id || undefined,
		division_id:
			role === "divisi" ? undefined : filters.division_id || undefined,
		program_id: def.filters.program
			? filters.program_id || undefined
			: undefined,
		status: effectiveStatus,
		start_date: def.filters.dateRange
			? filters.start_date || undefined
			: undefined,
		end_date: def.filters.dateRange ? filters.end_date || undefined : undefined,
		evaluation_status: def.filters.evaluationStatus
			? filters.evaluation_status || undefined
			: undefined,
		include_archived: def.filters.includeArchived && filters.include_archived,
	};
}

export function formatPercentID(value: number): string {
	const safe = Number.isFinite(value) ? value : 0;
	return `${safe.toLocaleString("id-ID", { maximumFractionDigits: 1 })}%`;
}
