import { describe, expect, it } from "vitest";
import {
	formatDateID,
	formatDateTimeID,
	formatRupiah,
	toDateInputValue,
} from "@/lib/utils";

describe("formatRupiah", () => {
	it("formats zero and positive integers as IDR without decimals", () => {
		expect(formatRupiah(0)).toMatch(/^Rp\s*0$/);
		expect(formatRupiah(1_500_000)).toMatch(/^Rp\s*1\.500\.000$/);
		expect(formatRupiah(25_000)).toMatch(/^Rp\s*25\.000$/);
	});

	it("formats negative amounts and truncates fractional digits", () => {
		expect(formatRupiah(-250_000)).toMatch(/^-Rp\s*250\.000$/);
		expect(formatRupiah(12_500.99)).toMatch(/^Rp\s*12\.500$/);
	});

	it("falls back to Rp 0 for non-finite values", () => {
		expect(formatRupiah(Number.NaN)).toMatch(/^Rp\s*0$/);
		expect(formatRupiah(Number.POSITIVE_INFINITY)).toMatch(/^Rp\s*0$/);
	});
});

describe("date formatting helpers", () => {
	it("extracts YYYY-MM-DD for date inputs", () => {
		expect(toDateInputValue("2026-04-15T08:30:00Z")).toBe("2026-04-15");
		expect(toDateInputValue("2026-12-01")).toBe("2026-12-01");
		expect(toDateInputValue(null)).toBe("");
		expect(toDateInputValue(undefined)).toBe("");
		expect(toDateInputValue("")).toBe("");
	});

	it("formats valid ISO dates in Indonesian locale and handles empty/invalid values", () => {
		expect(formatDateID(null)).toBe("-");
		expect(formatDateID(undefined)).toBe("-");
		expect(formatDateID("")).toBe("-");

		const formatted = formatDateID("2026-04-15T12:00:00Z");
		expect(formatted).toContain("15");
		expect(formatted).toContain("Apr");
		expect(formatted).toContain("2026");

		expect(formatDateID("bukan-tanggal-valid")).toBe("bukan-tang");
	});

	it("formats valid ISO timestamps with time and handles empty/invalid values", () => {
		expect(formatDateTimeID(null)).toBe("-");
		expect(formatDateTimeID(undefined)).toBe("-");
		expect(formatDateTimeID("")).toBe("-");

		const formatted = formatDateTimeID("2026-04-15T05:30:00Z");
		expect(formatted).toContain("2026");
		expect(formatted).toMatch(/\d{2}[.:]\d{2}/);

		expect(formatDateTimeID("invalid-timestamp")).toBe("invalid-timestamp");
	});
});
