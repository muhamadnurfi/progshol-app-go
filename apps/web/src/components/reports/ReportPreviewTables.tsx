import { Link } from "@tanstack/react-router";
import { AlertTriangle, ExternalLink, FileX2, RefreshCw } from "lucide-react";
import { useState } from "react";
import type {
	AnnualSummaryData,
	AnnualSummaryKPIs,
	BudgetReportData,
	BudgetReportSummary,
	EvaluationReportRow,
	EvaluationReportSummary,
	ProgramReportItem,
	ProgramReportSummary,
	RealizationReportSummary,
	RealizationTransactionRow,
} from "../../lib/api";
import { cn, formatDateID, formatRupiah } from "../../lib/utils";
import {
	deltaColorClass,
	formatDeltaRupiah,
	RevisionStatusBadge,
} from "../budget-revisions/RevisionStatusBadge";
import {
	EvaluationStatusBadge,
	ProgressBar,
	safeExternalHref,
} from "../monitoring/MonitoringBadges";
import { ProgramStatusBadge } from "../programs/ProgramStatusBadge";
import { AnimatedTabs } from "../ui/animated-tabs";
import { formatPercentID } from "./reportConfig";

export type ReportPreviewPayload =
	| {
			type: "programs";
			summary: ProgramReportSummary;
			items: ProgramReportItem[];
	  }
	| {
			type: "budgets";
			summary: BudgetReportSummary;
			items: BudgetReportData;
	  }
	| {
			type: "realizations";
			summary: RealizationReportSummary;
			items: RealizationTransactionRow[];
	  }
	| {
			type: "evaluations";
			summary: EvaluationReportSummary;
			items: EvaluationReportRow[];
	  }
	| {
			type: "annual_summary";
			summary: AnnualSummaryKPIs;
			items: AnnualSummaryData;
	  };

export function ReportErrorBanner({
	message,
	onRetry,
}: {
	message: string;
	onRetry?: () => void;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-800 shadow-xs">
			<div className="flex items-start gap-3">
				<AlertTriangle className="mt-0.5 size-5 shrink-0 text-red-600" />
				<div>
					<p className="font-semibold">Gagal Memuat Pratinjau Laporan</p>
					<p className="mt-0.5 text-xs text-red-700 wrap-break-word">
						{message}
					</p>
				</div>
			</div>
			{onRetry && (
				<button
					type="button"
					onClick={onRetry}
					className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 shadow-xs transition hover:bg-red-100/70"
				>
					<RefreshCw className="size-3.5" />
					Coba Lagi
				</button>
			)}
		</div>
	);
}

function ReportEmptyState({
	title = "Belum Ada Data Laporan",
	description = "Tidak ditemukan data yang sesuai dengan kombinasi filter yang Anda pilih.",
}: {
	title?: string;
	description?: string;
}) {
	return (
		<div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
			<div className="flex size-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
				<FileX2 className="size-6" />
			</div>
			<h3 className="mt-3 text-sm font-semibold text-slate-900">{title}</h3>
			<p className="mt-1 max-w-md text-xs text-slate-500">{description}</p>
		</div>
	);
}

function ReportTableSkeleton() {
	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
			<div className="mb-4 h-4 w-52 animate-pulse rounded bg-slate-200" />
			<div className="space-y-3">
				{["r1", "r2", "r3", "r4", "r5"].map((rowKey) => (
					<div
						key={rowKey}
						className="h-10 animate-pulse rounded-lg bg-slate-100"
					/>
				))}
			</div>
		</div>
	);
}

export function ReportPreviewTables({
	payload,
	isLoading,
	isError,
	errorMessage,
	onRetry,
}: {
	payload: ReportPreviewPayload | null;
	isLoading: boolean;
	isError: boolean;
	errorMessage?: string;
	onRetry?: () => void;
}) {
	if (isError) {
		return (
			<ReportErrorBanner
				message={errorMessage || "Terjadi kesalahan saat memuat data laporan."}
				onRetry={onRetry}
			/>
		);
	}

	if (isLoading) {
		return <ReportTableSkeleton />;
	}

	if (!payload) {
		return <ReportEmptyState />;
	}

	switch (payload.type) {
		case "programs":
			return (
				<ProgramsPreviewTable summary={payload.summary} items={payload.items} />
			);
		case "budgets":
			return (
				<BudgetsPreviewTable summary={payload.summary} data={payload.items} />
			);
		case "realizations":
			return (
				<RealizationsPreviewTable
					summary={payload.summary}
					items={payload.items}
				/>
			);
		case "evaluations":
			return (
				<EvaluationsPreviewTable
					summary={payload.summary}
					items={payload.items}
				/>
			);
		case "annual_summary":
			return (
				<AnnualSummaryPreviewTable
					summary={payload.summary}
					data={payload.items}
				/>
			);
	}
}

// ============================================================================
// 1. TABEL LAPORAN PROGRAM AMAL SOLIH
// ============================================================================

function ProgramsPreviewTable({
	summary,
	items,
}: {
	summary: ProgramReportSummary;
	items: ProgramReportItem[];
}) {
	if (items.length === 0) {
		return (
			<ReportEmptyState
				title="Belum Ada Program Amal Solih"
				description="Coba ubah filter tahun amal solih, divisi, status, atau aktifkan opsi Sertakan Program Arsip."
			/>
		);
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
				<h3 className="text-sm font-semibold text-slate-900">
					Daftar Program Amal Solih
				</h3>
				<span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
					{items.length} baris
				</span>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full min-w-240 border-collapse text-left text-xs">
					<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
						<tr>
							<th className="px-4 py-3 text-center">No</th>
							<th className="px-4 py-3">Kode</th>
							<th className="px-4 py-3">Nama Program</th>
							<th className="px-4 py-3">Divisi &amp; PIC</th>
							<th className="px-4 py-3">Periode</th>
							<th className="px-4 py-3">Status</th>
							<th className="w-32 px-4 py-3">Progres</th>
							<th className="px-4 py-3 text-right">Anggaran</th>
							<th className="px-4 py-3 text-right">Realisasi</th>
							<th className="px-4 py-3 text-right">Sisa</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{items.map((item, idx) => (
							<tr
								key={item.program_id}
								className="transition-colors hover:bg-slate-50/70"
							>
								<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
									{idx + 1}
								</td>
								<td className="px-4 py-3 whitespace-nowrap">
									<Link
										to="/programs/$programId"
										params={{ programId: item.program_id }}
										className="font-mono font-semibold text-emerald-700 hover:text-emerald-800 hover:underline tabular-nums"
									>
										{item.code}
									</Link>
								</td>
								<td className="max-w-xs px-4 py-3">
									<p className="font-medium text-slate-900 wrap-break-word">
										{item.name}
									</p>
									{item.supporting_divisions.length > 0 && (
										<p className="mt-0.5 text-[11px] text-slate-400 wrap-break-word">
											Pendukung: {item.supporting_divisions.join(", ")}
										</p>
									)}
								</td>
								<td className="px-4 py-3">
									<p className="font-medium text-slate-800">
										{item.division_name}
									</p>
									<p className="text-[11px] text-slate-500">{item.pic_name}</p>
								</td>
								<td className="px-4 py-3 font-mono text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
									{formatDateID(item.start_date)} –{" "}
									{formatDateID(item.end_date)}
								</td>
								<td className="px-4 py-3">
									<div className="flex flex-wrap items-center gap-1">
										<ProgramStatusBadge status={item.status} />
										{item.is_archived && (
											<span className="inline-flex items-center rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
												Arsip
											</span>
										)}
									</div>
								</td>
								<td className="px-4 py-3">
									<ProgressBar percent={item.progress_percent} />
								</td>
								<td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
									{formatRupiah(item.total_budget)}
								</td>
								<td className="px-4 py-3 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
									{formatRupiah(item.total_spent)}
								</td>
								<td
									className={cn(
										"px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums",
										item.total_remaining < 0
											? "text-red-700"
											: "text-slate-700",
									)}
								>
									{formatRupiah(item.total_remaining)}
								</td>
							</tr>
						))}
					</tbody>
					<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
						<tr>
							<td className="px-4 py-3" />
							<td className="px-4 py-3 font-mono">TOTAL</td>
							<td colSpan={4} className="px-4 py-3 text-slate-600">
								{summary.total_programs} Program ({summary.completed_programs}{" "}
								Selesai)
							</td>
							<td className="px-4 py-3 font-mono text-right tabular-nums">
								{formatPercentID(summary.avg_progress_percent)}
							</td>
							<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
								{formatRupiah(summary.total_budget)}
							</td>
							<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
								{formatRupiah(summary.total_spent)}
							</td>
							<td
								className={cn(
									"px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums",
									summary.total_remaining < 0
										? "text-red-700"
										: "text-slate-900",
								)}
							>
								{formatRupiah(summary.total_remaining)}
							</td>
						</tr>
					</tfoot>
				</table>
			</div>
		</div>
	);
}

// ============================================================================
// 2. TABEL LAPORAN ANGGARAN (3 SUB-TAB)
// ============================================================================

type BudgetSubTab = "programs" | "components" | "revisions";

function BudgetsPreviewTable({
	summary,
	data,
}: {
	summary: BudgetReportSummary;
	data: BudgetReportData;
}) {
	const [subTab, setSubTab] = useState<BudgetSubTab>("programs");

	const tabs = [
		{
			key: "programs" as const,
			label: `Ringkasan per Program (${data.programs.length})`,
		},
		{
			key: "components" as const,
			label: `Rincian Komponen (${data.components.length})`,
		},
		{
			key: "revisions" as const,
			label: `Riwayat Revisi (${data.revisions.length})`,
		},
	];

	return (
		<div className="space-y-4">
			<AnimatedTabs
				tabs={tabs}
				activeTab={subTab}
				onChange={setSubTab}
				layoutId="report-budgets-subtab"
			/>

			{subTab === "programs" &&
				(data.programs.length === 0 ? (
					<ReportEmptyState
						title="Belum Ada Data Anggaran Program"
						description="Tidak ditemukan program dengan pagu anggaran pada filter yang dipilih."
					/>
				) : (
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
						<div className="overflow-x-auto">
							<table className="w-full min-w-240 border-collapse text-left text-xs">
								<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
									<tr>
										<th className="px-4 py-3 text-center">No</th>
										<th className="px-4 py-3">Kode</th>
										<th className="px-4 py-3">Nama Program</th>
										<th className="px-4 py-3">Divisi</th>
										<th className="px-4 py-3">Status</th>
										<th className="px-4 py-3 text-right">Item</th>
										<th className="px-4 py-3 text-right">Revisi</th>
										<th className="px-4 py-3 text-right">Pagu Aktif</th>
										<th className="px-4 py-3 text-right">Realisasi</th>
										<th className="px-4 py-3 text-right">Sisa</th>
										<th className="px-4 py-3 text-right">Serapan</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{data.programs.map((row, idx) => (
										<tr
											key={row.program_id}
											className="transition-colors hover:bg-slate-50/70"
										>
											<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
												{idx + 1}
											</td>
											<td className="px-4 py-3 whitespace-nowrap">
												<Link
													to="/programs/$programId"
													params={{ programId: row.program_id }}
													className="font-mono font-semibold text-emerald-700 hover:underline tabular-nums"
												>
													{row.program_code}
												</Link>
											</td>
											<td className="max-w-xs px-4 py-3 font-medium text-slate-900 wrap-break-word">
												{row.program_name}
											</td>
											<td className="px-4 py-3 text-slate-700">
												{row.division_name}
											</td>
											<td className="px-4 py-3">
												<ProgramStatusBadge status={row.status} />
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
												{row.budget_item_count}
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
												{row.approved_revision_count}
												{row.pending_revision_count > 0 && (
													<span className="ml-1 text-[10px] text-amber-600">
														(+{row.pending_revision_count})
													</span>
												)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
												{formatRupiah(row.total_budget)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
												{formatRupiah(row.total_spent)}
											</td>
											<td
												className={cn(
													"px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums",
													row.is_over_budget
														? "text-red-700"
														: "text-slate-700",
												)}
											>
												{formatRupiah(row.total_remaining)}
											</td>
											<td
												className={cn(
													"px-4 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums",
													row.is_over_budget
														? "text-red-700"
														: "text-emerald-700",
												)}
											>
												{formatPercentID(row.utilization_percent)}
											</td>
										</tr>
									))}
								</tbody>
								<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
									<tr>
										<td className="px-4 py-3" />
										<td className="px-4 py-3 font-mono">TOTAL</td>
										<td colSpan={3} className="px-4 py-3 text-slate-600">
											{summary.total_programs} Program
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.total_budget_items}
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.approved_revisions}
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_budget)}
										</td>
										<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_spent)}
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_remaining)}
										</td>
										<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
											{formatPercentID(summary.utilization_percent)}
										</td>
									</tr>
								</tfoot>
							</table>
						</div>
					</div>
				))}

			{subTab === "components" &&
				(data.components.length === 0 ? (
					<ReportEmptyState
						title="Belum Ada Komponen Anggaran"
						description="Tidak ada rincian komponen kebutuhan pada filter yang dipilih."
					/>
				) : (
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
						<div className="overflow-x-auto">
							<table className="w-full min-w-240 border-collapse text-left text-xs">
								<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
									<tr>
										<th className="px-4 py-3 text-center">No</th>
										<th className="px-4 py-3">Kode Program</th>
										<th className="px-4 py-3">Divisi</th>
										<th className="px-4 py-3">Komponen Kebutuhan</th>
										<th className="px-4 py-3 text-center">Volume</th>
										<th className="px-4 py-3 text-right">Harga Satuan</th>
										<th className="px-4 py-3 text-right">Total Pagu</th>
										<th className="px-4 py-3 text-right">Realisasi</th>
										<th className="px-4 py-3 text-right">Sisa</th>
										<th className="px-4 py-3 text-right">Serapan</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{data.components.map((comp, idx) => (
										<tr
											key={comp.budget_item_id}
											className="transition-colors hover:bg-slate-50/70"
										>
											<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
												{idx + 1}
											</td>
											<td className="px-4 py-3 font-mono font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
												{comp.program_code}
											</td>
											<td className="px-4 py-3 text-slate-700">
												{comp.division_name}
											</td>
											<td className="max-w-xs px-4 py-3">
												<p className="font-medium text-slate-900 wrap-break-word">
													{comp.item_name}
												</p>
												{comp.description && (
													<p className="mt-0.5 text-[11px] text-slate-500 wrap-break-word">
														{comp.description}
													</p>
												)}
											</td>
											<td className="px-4 py-3 text-center font-mono text-slate-700 whitespace-nowrap tabular-nums">
												{comp.quantity} {comp.unit}
											</td>
											<td className="px-4 py-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
												{formatRupiah(comp.unit_price)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
												{formatRupiah(comp.budget_amount)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
												{formatRupiah(comp.spent_amount)}
											</td>
											<td
												className={cn(
													"px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums",
													comp.remaining_amount < 0
														? "text-red-700"
														: "text-slate-700",
												)}
											>
												{formatRupiah(comp.remaining_amount)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-semibold text-slate-700 whitespace-nowrap tabular-nums">
												{formatPercentID(comp.utilization_percent)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				))}

			{subTab === "revisions" &&
				(data.revisions.length === 0 ? (
					<ReportEmptyState
						title="Belum Ada Riwayat Revisi Anggaran"
						description="Belum terdapat pengajuan revisi anggaran untuk filter yang dipilih."
					/>
				) : (
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
						<div className="overflow-x-auto">
							<table className="w-full min-w-240 border-collapse text-left text-xs">
								<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
									<tr>
										<th className="px-4 py-3 text-center">No</th>
										<th className="px-4 py-3">Program</th>
										<th className="px-4 py-3 text-center">Ke-</th>
										<th className="px-4 py-3">Alasan Revisi</th>
										<th className="px-4 py-3 text-right">Pagu Sebelum</th>
										<th className="px-4 py-3 text-right">Pagu Usulan</th>
										<th className="px-4 py-3 text-right">Selisih</th>
										<th className="px-4 py-3">Status</th>
										<th className="px-4 py-3">Pengaju &amp; Tanggal</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{data.revisions.map((rev, idx) => (
										<tr
											key={rev.revision_id}
											className="transition-colors hover:bg-slate-50/70"
										>
											<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
												{idx + 1}
											</td>
											<td className="max-w-xs px-4 py-3">
												<p className="font-mono font-semibold text-emerald-700 tabular-nums">
													{rev.program_code}
												</p>
												<p className="text-slate-700 wrap-break-word">
													{rev.program_name}
												</p>
											</td>
											<td className="px-4 py-3 text-center font-mono font-semibold text-slate-700 tabular-nums">
												#{rev.revision_number}
											</td>
											<td className="max-w-sm px-4 py-3 text-slate-700 wrap-break-word">
												{rev.reason}
											</td>
											<td className="px-4 py-3 text-right font-mono text-slate-600 whitespace-nowrap tabular-nums">
												{formatRupiah(rev.previous_total)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-slate-900 whitespace-nowrap tabular-nums">
												{formatRupiah(rev.proposed_total)}
											</td>
											<td
												className={cn(
													"px-4 py-3 text-right font-mono font-semibold whitespace-nowrap tabular-nums",
													deltaColorClass(rev.delta),
												)}
											>
												{formatDeltaRupiah(rev.delta)}
											</td>
											<td className="px-4 py-3">
												<RevisionStatusBadge status={rev.status} />
											</td>
											<td className="px-4 py-3">
												<p className="font-medium text-slate-800">
													{rev.requester_name}
												</p>
												<p className="font-mono text-[11px] text-slate-500 tabular-nums">
													{formatDateID(rev.requested_at)}
												</p>
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					</div>
				))}
		</div>
	);
}

// ============================================================================
// 3. TABEL LAPORAN REALISASI PENGELUARAN
// ============================================================================

function RealizationsPreviewTable({
	summary,
	items,
}: {
	summary: RealizationReportSummary;
	items: RealizationTransactionRow[];
}) {
	if (items.length === 0) {
		return (
			<ReportEmptyState
				title="Belum Ada Transaksi Realisasi"
				description="Tidak ditemukan catatan transaksi realisasi pengeluaran untuk filter yang dipilih."
			/>
		);
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
				<h3 className="text-sm font-semibold text-slate-900">
					Buku Besar Transaksi Realisasi Pengeluaran
				</h3>
				<span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
					{items.length} transaksi
				</span>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full min-w-240 border-collapse text-left text-xs">
					<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
						<tr>
							<th className="px-4 py-3 text-center">No</th>
							<th className="px-4 py-3">Tanggal</th>
							<th className="px-4 py-3">Program</th>
							<th className="px-4 py-3">Divisi</th>
							<th className="px-4 py-3">Komponen Anggaran</th>
							<th className="px-4 py-3">Deskripsi Transaksi</th>
							<th className="px-4 py-3">Dicatat Oleh</th>
							<th className="px-4 py-3 text-right">Nominal</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100">
						{items.map((tx, idx) => {
							const receiptHref = safeExternalHref(tx.receipt_url);
							return (
								<tr
									key={tx.transaction_id}
									className="transition-colors hover:bg-slate-50/70"
								>
									<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
										{idx + 1}
									</td>
									<td className="px-4 py-3 font-mono text-slate-700 whitespace-nowrap tabular-nums">
										{formatDateID(tx.transaction_date)}
									</td>
									<td className="max-w-xs px-4 py-3">
										<Link
											to="/programs/$programId"
											params={{ programId: tx.program_id }}
											className="font-mono font-semibold text-emerald-700 hover:underline tabular-nums"
										>
											{tx.program_code}
										</Link>
										<p className="text-slate-700 wrap-break-word">
											{tx.program_name}
										</p>
									</td>
									<td className="px-4 py-3 text-slate-700">
										{tx.division_name}
									</td>
									<td className="max-w-xs px-4 py-3 font-medium text-slate-800 wrap-break-word">
										{tx.budget_item_name}
									</td>
									<td className="max-w-sm px-4 py-3">
										<p className="text-slate-700 wrap-break-word">
											{tx.description}
										</p>
										{receiptHref && (
											<a
												href={receiptHref}
												target="_blank"
												rel="noopener noreferrer"
												className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 hover:underline"
											>
												<ExternalLink className="size-3" />
												Lihat Bukti
											</a>
										)}
									</td>
									<td className="px-4 py-3 text-slate-600">
										{tx.recorder_name}
									</td>
									<td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 whitespace-nowrap tabular-nums">
										{formatRupiah(tx.amount)}
									</td>
								</tr>
							);
						})}
					</tbody>
					<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
						<tr>
							<td className="px-4 py-3" />
							<td className="px-4 py-3 font-mono">TOTAL</td>
							<td colSpan={5} className="px-4 py-3 text-slate-600">
								{summary.total_transactions} Transaksi dari{" "}
								{summary.total_programs} Program
							</td>
							<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
								{formatRupiah(summary.total_spent)}
							</td>
						</tr>
					</tfoot>
				</table>
			</div>
		</div>
	);
}

// ============================================================================
// 4. TABEL LAPORAN EVALUASI PROGRAM
// ============================================================================

function EvaluationsPreviewTable({
	summary,
	items,
}: {
	summary: EvaluationReportSummary;
	items: EvaluationReportRow[];
}) {
	if (items.length === 0) {
		return (
			<ReportEmptyState
				title="Belum Ada Data Evaluasi Program"
				description="Secara default laporan ini menampilkan program berstatus Selesai atau yang sudah memiliki evaluasi."
			/>
		);
	}

	return (
		<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
			<div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3.5">
				<h3 className="text-sm font-semibold text-slate-900">
					Rekapitulasi Evaluasi Akhir Program
				</h3>
				<span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 font-mono text-xs font-medium text-slate-600 tabular-nums">
					{items.length} program
				</span>
			</div>
			<div className="overflow-x-auto">
				<table className="w-full min-w-260 border-collapse text-left text-xs">
					<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
						<tr>
							<th className="px-4 py-3 text-center">No</th>
							<th className="px-4 py-3">Program</th>
							<th className="px-4 py-3">Divisi &amp; PIC</th>
							<th className="px-4 py-3">Status Evaluasi</th>
							<th className="px-4 py-3">Hasil &amp; Target Tercapai</th>
							<th className="px-4 py-3">Kendala &amp; Saran Perbaikan</th>
							<th className="px-4 py-3 text-right">Realisasi / Pagu</th>
							<th className="px-4 py-3">Evaluator &amp; Tanggal</th>
						</tr>
					</thead>
					<tbody className="divide-y divide-slate-100 align-top">
						{items.map((row, idx) => (
							<tr
								key={row.program_id}
								className="transition-colors hover:bg-slate-50/70"
							>
								<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
									{idx + 1}
								</td>
								<td className="max-w-xs px-4 py-3">
									<Link
										to="/programs/$programId"
										params={{ programId: row.program_id }}
										className="font-mono font-semibold text-emerald-700 hover:underline tabular-nums"
									>
										{row.program_code}
									</Link>
									<p className="mt-0.5 font-medium text-slate-900 wrap-break-word">
										{row.program_name}
									</p>
								</td>
								<td className="px-4 py-3">
									<p className="font-medium text-slate-800">
										{row.division_name}
									</p>
									<p className="text-[11px] text-slate-500">{row.pic_name}</p>
								</td>
								<td className="px-4 py-3">
									<EvaluationStatusBadge status={row.evaluation_status} />
								</td>
								<td className="max-w-sm space-y-1.5 px-4 py-3 text-slate-700">
									<div>
										<span className="font-semibold text-slate-500">
											Hasil:{" "}
										</span>
										<span className="wrap-break-word">
											{row.execution_result || "-"}
										</span>
									</div>
									<div>
										<span className="font-semibold text-emerald-700">
											Target Tercapai:{" "}
										</span>
										<span className="wrap-break-word">
											{row.achieved_targets || "-"}
										</span>
									</div>
								</td>
								<td className="max-w-sm space-y-1.5 px-4 py-3 text-slate-700">
									<div>
										<span className="font-semibold text-amber-700">
											Kendala:{" "}
										</span>
										<span className="wrap-break-word">
											{row.obstacles || "-"}
										</span>
									</div>
									<div>
										<span className="font-semibold text-slate-500">
											Saran:{" "}
										</span>
										<span className="wrap-break-word">
											{row.improvement_suggestions || "-"}
										</span>
									</div>
								</td>
								<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
									<p className="font-semibold text-emerald-700">
										{formatRupiah(row.total_realization)}
									</p>
									<p className="text-[11px] text-slate-400">
										Pagu: {formatRupiah(row.total_budget)} (
										{formatPercentID(row.utilization_percent)})
									</p>
								</td>
								<td className="px-4 py-3 whitespace-nowrap">
									<p className="font-medium text-slate-800">
										{row.evaluator_name || "-"}
									</p>
									<p className="font-mono text-[11px] text-slate-500 tabular-nums">
										{formatDateID(row.evaluated_at)}
									</p>
								</td>
							</tr>
						))}
					</tbody>
					<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
						<tr>
							<td className="px-4 py-3" />
							<td className="px-4 py-3 font-mono">TOTAL</td>
							<td colSpan={4} className="px-4 py-3 text-slate-600">
								{summary.completed_evaluations} dari {summary.total_programs}{" "}
								Program Selesai Dievaluasi (
								{formatPercentID(summary.completion_rate_percent)})
							</td>
							<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
								{formatRupiah(summary.total_realization)}
							</td>
							<td className="px-4 py-3" />
						</tr>
					</tfoot>
				</table>
			</div>
		</div>
	);
}

// ============================================================================
// 5. TABEL LAPORAN RINGKASAN TAHUNAN (2 SUB-TAB)
// ============================================================================

type AnnualSubTab = "divisions" | "statuses";

function AnnualSummaryPreviewTable({
	summary,
	data,
}: {
	summary: AnnualSummaryKPIs;
	data: AnnualSummaryData;
}) {
	const [subTab, setSubTab] = useState<AnnualSubTab>("divisions");

	const tabs = [
		{
			key: "divisions" as const,
			label: `Rekap per Divisi (${data.division_recap.length})`,
		},
		{
			key: "statuses" as const,
			label: `Distribusi Status (${data.status_breakdown.length})`,
		},
	];

	const totalStatusBudget = data.status_breakdown.reduce(
		(acc, item) => acc + item.total_budget,
		0,
	);
	const totalStatusSpent = data.status_breakdown.reduce(
		(acc, item) => acc + item.total_spent,
		0,
	);

	return (
		<div className="space-y-4">
			<AnimatedTabs
				tabs={tabs}
				activeTab={subTab}
				onChange={setSubTab}
				layoutId="report-annual-subtab"
			/>

			{subTab === "divisions" &&
				(data.division_recap.length === 0 ? (
					<ReportEmptyState
						title="Belum Ada Rekapitulasi Divisi"
						description="Belum ada data program pada tahun amal solih atau filter yang dipilih."
					/>
				) : (
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
						<div className="overflow-x-auto">
							<table className="w-full min-w-240 border-collapse text-left text-xs">
								<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
									<tr>
										<th className="px-4 py-3 text-center">No</th>
										<th className="px-4 py-3">Divisi</th>
										<th className="px-4 py-3 text-right">Program</th>
										<th className="px-4 py-3 text-right">Aktif</th>
										<th className="px-4 py-3 text-right">Selesai</th>
										<th className="px-4 py-3 text-right">Evaluasi</th>
										<th className="px-4 py-3 text-right">Total Pagu</th>
										<th className="px-4 py-3 text-right">Realisasi</th>
										<th className="px-4 py-3 text-right">Sisa Anggaran</th>
										<th className="px-4 py-3 text-right">Serapan</th>
										<th className="px-4 py-3 text-right">Avg Progres</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{data.division_recap.map((div, idx) => (
										<tr
											key={div.division_id}
											className="transition-colors hover:bg-slate-50/70"
										>
											<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
												{idx + 1}
											</td>
											<td className="px-4 py-3 font-semibold text-slate-900">
												{div.division_name}
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-slate-800">
												{div.program_count}
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-slate-700">
												{div.active_count}
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-teal-700">
												{div.completed_count}
											</td>
											<td className="px-4 py-3 text-right font-mono tabular-nums text-emerald-700">
												{div.evaluated_count}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
												{formatRupiah(div.total_budget)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
												{formatRupiah(div.total_spent)}
											</td>
											<td
												className={cn(
													"px-4 py-3 text-right font-mono font-medium whitespace-nowrap tabular-nums",
													div.total_remaining < 0
														? "text-red-700"
														: "text-slate-700",
												)}
											>
												{formatRupiah(div.total_remaining)}
											</td>
											<td className="px-4 py-3 text-right font-mono font-semibold text-emerald-700 whitespace-nowrap tabular-nums">
												{formatPercentID(div.utilization_percent)}
											</td>
											<td className="px-4 py-3 text-right font-mono text-slate-700 whitespace-nowrap tabular-nums">
												{formatPercentID(div.avg_progress_percent)}
											</td>
										</tr>
									))}
								</tbody>
								<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
									<tr>
										<td className="px-4 py-3" />
										<td className="px-4 py-3">TOTAL ORGANISASI</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.total_programs}
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.approved_programs + summary.in_progress_programs}
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.completed_programs}
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.evaluated_programs}
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_budget)}
										</td>
										<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_spent)}
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatRupiah(summary.total_remaining)}
										</td>
										<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
											{formatPercentID(summary.utilization_percent)}
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatPercentID(summary.avg_progress_percent)}
										</td>
									</tr>
								</tfoot>
							</table>
						</div>
					</div>
				))}

			{subTab === "statuses" &&
				(data.status_breakdown.length === 0 ? (
					<ReportEmptyState
						title="Belum Ada Distribusi Status"
						description="Tidak terdapat data distribusi status untuk filter yang dipilih."
					/>
				) : (
					<div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
						<div className="overflow-x-auto">
							<table className="w-full min-w-180 border-collapse text-left text-xs">
								<thead className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
									<tr>
										<th className="px-4 py-3 text-center">No</th>
										<th className="px-4 py-3">Status Program</th>
										<th className="px-4 py-3 text-right">Jumlah Program</th>
										<th className="px-4 py-3 text-right">Proporsi</th>
										<th className="px-4 py-3 text-right">Total Pagu</th>
										<th className="px-4 py-3 text-right">Total Realisasi</th>
									</tr>
								</thead>
								<tbody className="divide-y divide-slate-100">
									{data.status_breakdown.map((row, idx) => {
										const pct =
											summary.total_programs > 0
												? (row.count / summary.total_programs) * 100
												: 0;
										return (
											<tr
												key={row.status}
												className="transition-colors hover:bg-slate-50/70"
											>
												<td className="px-4 py-3 text-center font-mono text-slate-400 tabular-nums">
													{idx + 1}
												</td>
												<td className="px-4 py-3">
													<ProgramStatusBadge status={row.status} />
												</td>
												<td className="px-4 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
													{row.count}
												</td>
												<td className="px-4 py-3 text-right font-mono text-slate-600 tabular-nums">
													{formatPercentID(pct)}
												</td>
												<td className="px-4 py-3 text-right font-mono font-medium text-slate-800 whitespace-nowrap tabular-nums">
													{formatRupiah(row.total_budget)}
												</td>
												<td className="px-4 py-3 text-right font-mono font-medium text-emerald-700 whitespace-nowrap tabular-nums">
													{formatRupiah(row.total_spent)}
												</td>
											</tr>
										);
									})}
								</tbody>
								<tfoot className="border-t-2 border-slate-200 bg-slate-50 font-semibold text-slate-900">
									<tr>
										<td className="px-4 py-3" />
										<td className="px-4 py-3">TOTAL</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											{summary.total_programs}
										</td>
										<td className="px-4 py-3 text-right font-mono tabular-nums">
											100%
										</td>
										<td className="px-4 py-3 text-right font-mono whitespace-nowrap tabular-nums">
											{formatRupiah(totalStatusBudget)}
										</td>
										<td className="px-4 py-3 text-right font-mono text-emerald-700 whitespace-nowrap tabular-nums">
											{formatRupiah(totalStatusSpent)}
										</td>
									</tr>
								</tfoot>
							</table>
						</div>
					</div>
				))}
		</div>
	);
}
