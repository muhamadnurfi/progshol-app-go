import { afterEach, describe, expect, it, vi } from "vitest";
import {
	ApiError,
	authApi,
	buildReportQueryString,
	extractFilenameFromDisposition,
} from "@/lib/api";

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("API request and ApiError handling", () => {
	it("always sends credentials: include and JSON content type", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					user: { id: "u-1", name: "Admin", email: "admin@progshol.local" },
				}),
				{
					status: 200,
					headers: { "Content-Type": "application/json" },
				},
			),
		);
		vi.stubGlobal("fetch", fetchMock);

		const result = await authApi.me();

		expect(result.user.id).toBe("u-1");
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
		expect(init.credentials).toBe("include");
		expect(new Headers(init.headers).get("Content-Type")).toBe(
			"application/json",
		);
	});

	it("throws ApiError with status 429 and rounded retryAfterSeconds from JSON body", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(
				JSON.stringify({
					error: "Terlalu banyak percobaan login dari IP Anda.",
					retry_after_seconds: 42.2,
				}),
				{
					status: 429,
					headers: { "Content-Type": "application/json" },
				},
			),
		);
		vi.stubGlobal("fetch", fetchMock);

		try {
			await authApi.login({
				identifier: "admin@progshol.local",
				password: "wrong",
			});
			expect.unreachable("Expected authApi.login to throw ApiError");
		} catch (err) {
			expect(err).toBeInstanceOf(ApiError);
			const apiErr = err as ApiError;
			expect(apiErr.status).toBe(429);
			expect(apiErr.retryAfterSeconds).toBe(43);
			expect(apiErr.message).toBe(
				"Terlalu banyak percobaan login dari IP Anda.",
			);
		}
	});

	it("parses Retry-After header and falls back to default 429 message", async () => {
		const fetchMock = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({}), {
				status: 429,
				headers: {
					"Content-Type": "application/json",
					"Retry-After": "90",
				},
			}),
		);
		vi.stubGlobal("fetch", fetchMock);

		try {
			await authApi.login({ identifier: "admin", password: "wrong" });
			expect.unreachable("Expected authApi.login to throw ApiError");
		} catch (err) {
			expect(err).toBeInstanceOf(ApiError);
			const apiErr = err as ApiError;
			expect(apiErr.status).toBe(429);
			expect(apiErr.retryAfterSeconds).toBe(90);
			expect(apiErr.message).toBe(
				"Terlalu banyak percobaan. Silakan tunggu sebentar sebelum mencoba lagi.",
			);
		}
	});

	it("surfaces server error message on 401 and default fallback on non-JSON 500", async () => {
		const fetch401 = vi.fn().mockResolvedValue(
			new Response(JSON.stringify({ error: "Email atau password salah" }), {
				status: 401,
				headers: { "Content-Type": "application/json" },
			}),
		);
		vi.stubGlobal("fetch", fetch401);

		await expect(
			authApi.login({ identifier: "admin", password: "bad" }),
		).rejects.toMatchObject({
			name: "ApiError",
			status: 401,
			message: "Email atau password salah",
		});

		const fetch500 = vi.fn().mockResolvedValue(
			new Response("Internal Server Error", {
				status: 500,
				headers: { "Content-Type": "text/plain" },
			}),
		);
		vi.stubGlobal("fetch", fetch500);

		await expect(authApi.me()).rejects.toMatchObject({
			name: "ApiError",
			status: 500,
			message: "Terjadi kesalahan pada server",
		});
	});
});

describe("extractFilenameFromDisposition (Modul 8)", () => {
	it("parses quoted filename parameter", () => {
		expect(
			extractFilenameFromDisposition(
				'attachment; filename="progshol-laporan-anggaran-2026.xlsx"',
				"fallback.xlsx",
			),
		).toBe("progshol-laporan-anggaran-2026.xlsx");
	});

	it("prioritizes and decodes RFC 5987 UTF-8 filename* parameter", () => {
		expect(
			extractFilenameFromDisposition(
				"attachment; filename=\"fallback-ascii.pdf\"; filename*=UTF-8''ringkasan%20tahunan%202026.pdf",
				"fallback.pdf",
			),
		).toBe("ringkasan tahunan 2026.pdf");
	});

	it("parses unquoted filename parameter", () => {
		expect(
			extractFilenameFromDisposition(
				"attachment; filename=laporan-evaluasi-2026.pdf",
				"fallback.pdf",
			),
		).toBe("laporan-evaluasi-2026.pdf");
	});

	it("sanitizes unsafe path characters in filename", () => {
		expect(
			extractFilenameFromDisposition(
				'attachment; filename="../laporan:2026?.xlsx"',
				"fallback.xlsx",
			),
		).toBe(".._laporan_2026_.xlsx");
	});

	it("returns fallback when Content-Disposition header is missing or has no filename", () => {
		expect(extractFilenameFromDisposition(null, "default-report.pdf")).toBe(
			"default-report.pdf",
		);
		expect(
			extractFilenameFromDisposition("inline", "default-report.pdf"),
		).toBe("default-report.pdf");
	});
});

describe("buildReportQueryString", () => {
	it("serializes active report filters and omits empty values", () => {
		const qs = buildReportQueryString(
			{
				work_year_id: "wy-2026",
				division_id: "div-1",
				status: "approved",
				start_date: "2026-01-01",
				end_date: "2026-12-31",
				include_archived: true,
			},
			"pdf",
		);
		const params = new URLSearchParams(qs);
		expect(params.get("format")).toBe("pdf");
		expect(params.get("work_year_id")).toBe("wy-2026");
		expect(params.get("division_id")).toBe("div-1");
		expect(params.get("status")).toBe("approved");
		expect(params.get("start_date")).toBe("2026-01-01");
		expect(params.get("end_date")).toBe("2026-12-31");
		expect(params.get("include_archived")).toBe("true");
		expect(params.has("program_id")).toBe(false);
	});
});
