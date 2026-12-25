import { describe, expect, it } from "vitest";
import {
	buildReportQueryString,
	extractFilenameFromDisposition,
} from "../../lib/api";
import {
	getStatusOptionsForRole,
	getVisibleReportDefinitions,
	INITIAL_REPORT_FILTERS,
	sanitizeReportFilters,
} from "./reportConfig";

describe("extractFilenameFromDisposition", () => {
	it("parses quoted filename header", () => {
		expect(
			extractFilenameFromDisposition(
				'attachment; filename="progshol-laporan-program-2026-20261225.xlsx"',
				"fallback.xlsx",
			),
		).toBe("progshol-laporan-program-2026-20261225.xlsx");
	});

	it("parses RFC 5987 UTF-8 filename* header", () => {
		expect(
			extractFilenameFromDisposition(
				"attachment; filename*=UTF-8''laporan%20program%202026.pdf",
				"fallback.pdf",
			),
		).toBe("laporan program 2026.pdf");
	});

	it("returns fallback when header is missing", () => {
		expect(extractFilenameFromDisposition(null, "fallback.pdf")).toBe(
			"fallback.pdf",
		);
	});
});

describe("reportConfig RBAC and filter sanitization", () => {
	it("hides annual_summary for divisi and shows all 5 for admin/keimaman/keuangan", () => {
		expect(
			getVisibleReportDefinitions("divisi").map((r) => r.key),
		).not.toContain("annual_summary");
		expect(getVisibleReportDefinitions("divisi")).toHaveLength(4);
		expect(getVisibleReportDefinitions("admin")).toHaveLength(5);
		expect(getVisibleReportDefinitions("keimaman")).toHaveLength(5);
		expect(getVisibleReportDefinitions("keuangan")).toHaveLength(5);
	});

	it("restricts status options for keuangan to approved/in_progress/completed", () => {
		expect(getStatusOptionsForRole("keuangan").map((s) => s.value)).toEqual([
			"approved",
			"in_progress",
			"completed",
		]);
		expect(getStatusOptionsForRole("admin")).toHaveLength(7);
	});

	it("strips division_id for divisi and drops disallowed statuses for keuangan", () => {
		const divResult = sanitizeReportFilters(
			"programs",
			{
				...INITIAL_REPORT_FILTERS,
				division_id: "div-other",
				status: "draft",
				include_archived: true,
			},
			"divisi",
		);
		expect(divResult.division_id).toBeUndefined();
		expect(divResult.status).toBe("draft");
		expect(divResult.include_archived).toBe(true);

		const keuResult = sanitizeReportFilters(
			"programs",
			{
				...INITIAL_REPORT_FILTERS,
				status: "draft",
			},
			"keuangan",
		);
		expect(keuResult.status).toBeUndefined();
	});

	it("strips unsupported filters on annual_summary and builds query string", () => {
		const annualFilters = sanitizeReportFilters(
			"annual_summary",
			{
				...INITIAL_REPORT_FILTERS,
				work_year_id: "all",
				program_id: "prog-1",
				status: "approved",
				evaluation_status: "completed",
				include_archived: true,
			},
			"admin",
		);
		expect(annualFilters.program_id).toBeUndefined();
		expect(annualFilters.status).toBeUndefined();
		expect(annualFilters.evaluation_status).toBeUndefined();

		const qs = buildReportQueryString(annualFilters, "xlsx");
		expect(qs).toContain("format=xlsx");
		expect(qs).toContain("work_year_id=all");
		expect(qs).toContain("include_archived=true");
		expect(qs).not.toContain("program_id=");
	});
});
