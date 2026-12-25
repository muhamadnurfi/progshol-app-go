import type {
	AnnualSummaryKPIs,
	BudgetReportSummary,
	EvaluationReportSummary,
	ProgramReportSummary,
	RealizationReportSummary,
} from "../../lib/api";
import { cn, formatRupiah } from "../../lib/utils";
import { formatPercentID } from "./reportConfig";

interface KpiCardItem {
	label: string;
	value: string;
	sub: string;
	monoValue?: boolean;
	valueClass?: string;
}

export type ReportKpiPayload =
	| { type: "programs"; summary: ProgramReportSummary }
	| { type: "budgets"; summary: BudgetReportSummary }
	| { type: "realizations"; summary: RealizationReportSummary }
	| { type: "evaluations"; summary: EvaluationReportSummary }
	| { type: "annual_summary"; summary: AnnualSummaryKPIs };

function buildCards(payload: ReportKpiPayload): KpiCardItem[] {
	switch (payload.type) {
		case "programs": {
			const s = payload.summary;
			return [
				{
					label: "Total Program",
					value: `${s.total_programs} Program`,
					sub: `${s.active_programs} aktif • ${s.completed_programs} selesai${s.archived_programs > 0 ? ` • ${s.archived_programs} arsip` : ""}`,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Pagu Anggaran",
					value: formatRupiah(s.total_budget),
					sub: `Rata-rata progres ${formatPercentID(s.avg_progress_percent)}`,
					monoValue: true,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Realisasi",
					value: formatRupiah(s.total_spent),
					sub: `Serapan ${formatPercentID(s.utilization_percent)} dari pagu`,
					monoValue: true,
					valueClass:
						s.utilization_percent > 100 ? "text-red-700" : "text-emerald-700",
				},
				{
					label: "Sisa Anggaran",
					value: formatRupiah(s.total_remaining),
					sub:
						s.total_remaining < 0
							? "Melebihi pagu anggaran"
							: "Saldo pagu tersedia",
					monoValue: true,
					valueClass: s.total_remaining < 0 ? "text-red-700" : "text-teal-700",
				},
			];
		}

		case "budgets": {
			const s = payload.summary;
			return [
				{
					label: "Total Pagu Aktif",
					value: formatRupiah(s.total_budget),
					sub: `${s.total_programs} program • ${s.total_budget_items} komponen`,
					monoValue: true,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Realisasi",
					value: formatRupiah(s.total_spent),
					sub: `Serapan ${formatPercentID(s.utilization_percent)}`,
					monoValue: true,
					valueClass: "text-emerald-700",
				},
				{
					label: "Sisa Pagu",
					value: formatRupiah(s.total_remaining),
					sub:
						s.total_remaining < 0
							? "Melebihi pagu aktif"
							: "Tersedia untuk direalisasikan",
					monoValue: true,
					valueClass: s.total_remaining < 0 ? "text-red-700" : "text-teal-700",
				},
				{
					label: "Riwayat Revisi",
					value: `${s.total_revisions} Revisi`,
					sub: `${s.approved_revisions} disetujui • ${s.pending_revisions} pending • ${s.rejected_revisions} ditolak`,
					valueClass: "text-slate-900",
				},
			];
		}

		case "realizations": {
			const s = payload.summary;
			return [
				{
					label: "Total Transaksi",
					value: `${s.total_transactions} Transaksi`,
					sub: `Tersebar pada ${s.total_programs} program terkait`,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Pengeluaran",
					value: formatRupiah(s.total_spent),
					sub: "Akumulasi nominal transaksi sesuai filter",
					monoValue: true,
					valueClass: "text-emerald-700",
				},
				{
					label: "Pagu Program Terkait",
					value: formatRupiah(s.total_program_budget),
					sub: `Serapan ${formatPercentID(s.utilization_percent)}`,
					monoValue: true,
					valueClass: "text-slate-900",
				},
				{
					label: "Sisa Pagu Terkait",
					value: formatRupiah(s.total_program_remaining),
					sub:
						s.total_program_remaining < 0
							? "Realisasi melebihi pagu program"
							: "Selisih pagu terhadap transaksi",
					monoValue: true,
					valueClass:
						s.total_program_remaining < 0 ? "text-red-700" : "text-teal-700",
				},
			];
		}

		case "evaluations": {
			const s = payload.summary;
			return [
				{
					label: "Program Tercakup",
					value: `${s.total_programs} Program`,
					sub: `Tingkat penyelesaian ${formatPercentID(s.completion_rate_percent)}`,
					valueClass: "text-slate-900",
				},
				{
					label: "Selesai Dievaluasi",
					value: `${s.completed_evaluations} Program`,
					sub: "Evaluasi akhir telah difinalisasi",
					valueClass: "text-emerald-700",
				},
				{
					label: "Proses / Belum",
					value: `${s.in_progress_evaluations + s.not_evaluated_count} Program`,
					sub: `${s.in_progress_evaluations} dalam proses • ${s.not_evaluated_count} belum`,
					valueClass: "text-amber-700",
				},
				{
					label: "Total Realisasi",
					value: formatRupiah(s.total_realization),
					sub: `Dari pagu ${formatRupiah(s.total_budget)}`,
					monoValue: true,
					valueClass: "text-slate-900",
				},
			];
		}

		case "annual_summary": {
			const s = payload.summary;
			return [
				{
					label: "Total Program",
					value: `${s.total_programs} Program`,
					sub: `${s.approved_programs + s.in_progress_programs} aktif • ${s.completed_programs} selesai • ${s.rejected_programs} ditolak`,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Pagu Aktif",
					value: formatRupiah(s.total_budget),
					sub: `Sisa pagu ${formatRupiah(s.total_remaining)}`,
					monoValue: true,
					valueClass: "text-slate-900",
				},
				{
					label: "Total Realisasi",
					value: formatRupiah(s.total_spent),
					sub: `Serapan ${formatPercentID(s.utilization_percent)} • ${s.approved_revisions}/${s.total_revisions} revisi disetujui`,
					monoValue: true,
					valueClass: "text-emerald-700",
				},
				{
					label: "Progres & Evaluasi",
					value: formatPercentID(s.avg_progress_percent),
					sub: `${s.evaluated_programs} dievaluasi • ${s.pending_evaluation_programs} menunggu evaluasi`,
					monoValue: true,
					valueClass: "text-teal-700",
				},
			];
		}
	}
}

export function ReportKpiCards({
	payload,
	isLoading,
}: {
	payload: ReportKpiPayload | null;
	isLoading: boolean;
}) {
	if (isLoading) {
		return (
			<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
				{["kpi-1", "kpi-2", "kpi-3", "kpi-4"].map((key) => (
					<div
						key={key}
						className="h-24 animate-pulse rounded-xl border border-slate-200 bg-white p-4 shadow-xs"
					>
						<div className="h-3 w-24 rounded bg-slate-200" />
						<div className="mt-3 h-6 w-36 rounded bg-slate-200" />
						<div className="mt-2 h-2.5 w-40 rounded bg-slate-100" />
					</div>
				))}
			</div>
		);
	}

	if (!payload) return null;

	const cards = buildCards(payload);

	return (
		<div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
			{cards.map((card) => (
				<article
					key={card.label}
					className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs transition-colors hover:border-emerald-300/80 hover:bg-linear-to-br hover:from-emerald-50/40 hover:to-white"
				>
					<p className="text-xs font-medium text-slate-500">{card.label}</p>
					<p
						className={cn(
							"mt-1.5 text-lg font-bold tracking-tight tabular-nums",
							card.monoValue && "font-mono text-base",
							card.valueClass ?? "text-slate-900",
						)}
					>
						{card.value}
					</p>
					<p className="mt-1 text-xs text-slate-500 wrap-break-word">
						{card.sub}
					</p>
				</article>
			))}
		</div>
	);
}
