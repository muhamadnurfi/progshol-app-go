import { AlertCircle, Filter, Lock, RotateCcw } from "lucide-react";
import type {
	AuthUser,
	Division,
	EvaluationStatus,
	Program,
	ReportType,
	WorkYear,
} from "../../lib/api";
import { cn } from "../../lib/utils";
import { EVALUATION_STATUS_OPTIONS } from "../monitoring/MonitoringBadges";
import {
	getReportDefinition,
	getStatusOptionsForRole,
	type ReportFilterState,
} from "./reportConfig";

interface ReportFilterPanelProps {
	user: AuthUser;
	reportType: ReportType;
	filters: ReportFilterState;
	onChange: (patch: Partial<ReportFilterState>) => void;
	onReset: () => void;
	workYears: WorkYear[];
	divisions: Division[];
	programs: Program[];
	loadingPrograms: boolean;
	dateRangeInvalid: boolean;
}

const SELECT_CLASS =
	"h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 shadow-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";

const DATE_INPUT_CLASS =
	"h-10 w-full rounded-lg border border-slate-200 bg-white px-3 font-mono text-xs text-slate-800 tabular-nums shadow-xs outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20";

export function ReportFilterPanel({
	user,
	reportType,
	filters,
	onChange,
	onReset,
	workYears,
	divisions,
	programs,
	loadingPrograms,
	dateRangeInvalid,
}: ReportFilterPanelProps) {
	const definition = getReportDefinition(reportType);
	const caps = definition.filters;
	const isDivisi = user.role.code === "divisi";
	const isKeuangan = user.role.code === "keuangan";
	const statusOptions = getStatusOptionsForRole(user.role.code);

	const hasActiveFilters = Boolean(
		filters.work_year_id ||
			(!isDivisi && filters.division_id) ||
			(caps.status && filters.status) ||
			(caps.program && filters.program_id) ||
			(caps.dateRange && (filters.start_date || filters.end_date)) ||
			(caps.evaluationStatus && filters.evaluation_status) ||
			filters.include_archived,
	);

	return (
		<section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div className="flex items-center gap-2">
					<div className="flex size-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
						<Filter className="size-4" />
					</div>
					<div>
						<h2 className="text-sm font-semibold text-slate-900">
							Filter Laporan
						</h2>
						<p className="text-xs text-slate-500">
							Filter menyesuaikan jenis laporan aktif dan hak akses akun Anda.
						</p>
					</div>
				</div>

				{hasActiveFilters && (
					<button
						type="button"
						onClick={onReset}
						className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 shadow-xs transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900"
					>
						<RotateCcw className="size-3.5" />
						Reset Filter
					</button>
				)}
			</div>

			<div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
				{/* 1. Tahun Amal Solih */}
				<div>
					<label
						htmlFor="report-work-year"
						className="mb-1 block text-xs font-medium text-slate-600"
					>
						Tahun Amal Solih
					</label>
					<select
						id="report-work-year"
						value={filters.work_year_id}
						onChange={(e) =>
							onChange({ work_year_id: e.target.value, program_id: "" })
						}
						className={SELECT_CLASS}
					>
						<option value="">Tahun Aktif (Default)</option>
						<option value="all">Semua Tahun Amal Solih</option>
						{workYears.map((wy) => (
							<option key={wy.id} value={wy.id}>
								{wy.year}
								{wy.is_active ? " (Aktif)" : ""}
							</option>
						))}
					</select>
				</div>

				{/* 2. Divisi (otomatis terkunci untuk role divisi) */}
				<div>
					<label
						htmlFor="report-division"
						className="mb-1 block text-xs font-medium text-slate-600"
					>
						Divisi
					</label>
					{isDivisi ? (
						<div
							id="report-division"
							className="flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm text-slate-700"
							title="Cakupan laporan role divisi terkunci pada divisi Anda"
						>
							<Lock className="size-3.5 shrink-0 text-emerald-600" />
							<span className="truncate font-medium">
								{user.division?.name ?? "Divisi Anda"}
							</span>
						</div>
					) : (
						<select
							id="report-division"
							value={filters.division_id}
							onChange={(e) =>
								onChange({ division_id: e.target.value, program_id: "" })
							}
							className={SELECT_CLASS}
						>
							<option value="">Semua Divisi</option>
							{divisions.map((div) => (
								<option key={div.id} value={div.id}>
									{div.name}
								</option>
							))}
						</select>
					)}
				</div>

				{/* 3. Status Program */}
				{caps.status && (
					<div>
						<label
							htmlFor="report-status"
							className="mb-1 block text-xs font-medium text-slate-600"
						>
							Status Program
						</label>
						<select
							id="report-status"
							value={filters.status}
							onChange={(e) => onChange({ status: e.target.value })}
							className={SELECT_CLASS}
						>
							<option value="">
								{reportType === "evaluations"
									? "Default (Selesai / Ada Evaluasi)"
									: isKeuangan
										? "Semua Status Keuangan"
										: "Semua Status Program"}
							</option>
							{statusOptions.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</select>
						{isKeuangan && (
							<p className="mt-1 text-[11px] text-slate-400">
								Cakupan Keuangan: Disetujui, Berjalan, Selesai.
							</p>
						)}
					</div>
				)}

				{/* 4. Status Evaluasi */}
				{caps.evaluationStatus && (
					<div>
						<label
							htmlFor="report-eval-status"
							className="mb-1 block text-xs font-medium text-slate-600"
						>
							Status Evaluasi
						</label>
						<select
							id="report-eval-status"
							value={filters.evaluation_status}
							onChange={(e) =>
								onChange({
									evaluation_status: e.target.value as EvaluationStatus | "",
								})
							}
							className={SELECT_CLASS}
						>
							<option value="">Semua Status Evaluasi</option>
							{EVALUATION_STATUS_OPTIONS.map((opt) => (
								<option key={opt.value} value={opt.value}>
									{opt.label}
								</option>
							))}
						</select>
					</div>
				)}

				{/* 5. Program Tertentu */}
				{caps.program && (
					<div className="sm:col-span-2">
						<label
							htmlFor="report-program"
							className="mb-1 block text-xs font-medium text-slate-600"
						>
							Program Tertentu
						</label>
						<select
							id="report-program"
							value={filters.program_id}
							onChange={(e) => onChange({ program_id: e.target.value })}
							disabled={loadingPrograms}
							className={SELECT_CLASS}
						>
							<option value="">
								{loadingPrograms
									? "Memuat daftar program..."
									: "Semua Program Amal Solih"}
							</option>
							{programs.map((prog) => (
								<option key={prog.id} value={prog.id}>
									{prog.code} — {prog.name}
								</option>
							))}
						</select>
					</div>
				)}

				{/* 6. Rentang Tanggal */}
				{caps.dateRange && (
					<div className="sm:col-span-2">
						<p className="mb-1 text-xs font-medium text-slate-600">
							{caps.dateRangeLabel}
						</p>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							<div>
								<label htmlFor="report-start-date" className="sr-only">
									Tanggal Mulai
								</label>
								<input
									id="report-start-date"
									type="date"
									value={filters.start_date}
									onChange={(e) => onChange({ start_date: e.target.value })}
									className={cn(
										DATE_INPUT_CLASS,
										dateRangeInvalid &&
											"border-red-300 focus:border-red-500 focus:ring-red-500/20",
									)}
								/>
							</div>
							<div>
								<label htmlFor="report-end-date" className="sr-only">
									Tanggal Selesai
								</label>
								<input
									id="report-end-date"
									type="date"
									value={filters.end_date}
									onChange={(e) => onChange({ end_date: e.target.value })}
									className={cn(
										DATE_INPUT_CLASS,
										dateRangeInvalid &&
											"border-red-300 focus:border-red-500 focus:ring-red-500/20",
									)}
								/>
							</div>
						</div>
						{dateRangeInvalid && (
							<p className="mt-1.5 flex items-center gap-1.5 text-xs text-red-600">
								<AlertCircle className="size-3.5 shrink-0" />
								Tanggal mulai tidak boleh melebihi tanggal selesai.
							</p>
						)}
					</div>
				)}
			</div>

			{/* Toggle Sertakan Arsip */}
			{caps.includeArchived && (
				<div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
					<label
						htmlFor="report-include-archived"
						className="inline-flex cursor-pointer items-center gap-2.5 select-none"
					>
						<input
							id="report-include-archived"
							type="checkbox"
							checked={filters.include_archived}
							onChange={(e) =>
								onChange({
									include_archived: e.target.checked,
									program_id: "",
								})
							}
							className="size-4 rounded border-slate-300 text-emerald-600 accent-emerald-600 focus:ring-2 focus:ring-emerald-500/30"
						/>
						<span className="text-xs font-medium text-slate-700">
							Sertakan Program Arsip
						</span>
						<span className="text-xs text-slate-400">
							(secara default hanya menampilkan program aktif)
						</span>
					</label>
				</div>
			)}
		</section>
	);
}
