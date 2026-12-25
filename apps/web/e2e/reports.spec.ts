import { expect, test } from "@playwright/test";
import { AUTH_STATE_PATHS, PLAYWRIGHT_API_URL } from "./helpers/env";

test.describe("Laporan & Analitik — Role Admin", () => {
	test.use({ storageState: AUTH_STATE_PATHS.admin });

	test("admin dapat memfilter pratinjau laporan dan mengakses Ringkasan Tahunan", async ({
		page,
	}) => {
		await page.goto("/reports");
		await expect(
			page.getByRole("heading", { name: "Laporan & Analitik" }),
		).toBeVisible();

		const selectorRegion = page.getByRole("region", {
			name: "Pilih jenis laporan",
		});
		await expect(
			selectorRegion.getByRole("button", { name: /Program Amal Solih/i }),
		).toBeVisible();
		await expect(
			selectorRegion.getByRole("button", { name: /Ringkasan Tahunan/i }),
		).toBeVisible();

		// Tunggu pratinjau awal termuat
		await expect(page.getByText(/Pratinjau diperbarui/i)).toBeVisible();

		// Uji perubahan filter laporan + tombol Reset Filter
		const workYearSelect = page.getByLabel("Tahun Amal Solih");
		const statusSelect = page.getByLabel("Status Program");
		const includeArchivedCheckbox = page.getByLabel("Sertakan Program Arsip");

		await workYearSelect.selectOption("all");
		await statusSelect.selectOption("approved");
		await includeArchivedCheckbox.check();

		const resetBtn = page.getByRole("button", { name: "Reset Filter" });
		await expect(resetBtn).toBeVisible();
		await expect(page.getByText(/Pratinjau diperbarui/i)).toBeVisible();

		await resetBtn.click();
		await expect(workYearSelect).toHaveValue("");
		await expect(statusSelect).toHaveValue("");
		await expect(includeArchivedCheckbox).not.toBeChecked();

		// Buka laporan Ringkasan Tahunan
		await selectorRegion
			.getByRole("button", { name: /Ringkasan Tahunan/i })
			.click();
		await expect(
			page.getByRole("heading", { name: "Laporan Ringkasan Tahunan" }),
		).toBeVisible();
		await expect(page.getByText(/Pratinjau diperbarui/i)).toBeVisible();
	});
});

test.describe("Laporan & Analitik — Role Divisi", () => {
	test.use({ storageState: AUTH_STATE_PATHS.divisi });

	test("divisi tidak dapat melihat atau mengakses Ringkasan Tahunan lintas divisi", async ({
		page,
	}) => {
		await page.goto("/reports");
		await expect(
			page.getByRole("heading", { name: "Laporan & Analitik" }),
		).toBeVisible();

		const selectorRegion = page.getByRole("region", {
			name: "Pilih jenis laporan",
		});
		await expect(
			selectorRegion.getByRole("button", { name: /Program Amal Solih/i }),
		).toBeVisible();
		await expect(
			selectorRegion.getByRole("button", { name: /Ringkasan Tahunan/i }),
		).toHaveCount(0);

		// Filter divisi harus terkunci (bukan dropdown/combobox pilih divisi lain)
		await expect(page.getByRole("combobox", { name: "Divisi" })).toHaveCount(0);

		// Filter status pada laporan divisi tetap berfungsi
		await page.getByLabel("Status Program").selectOption("draft");
		await expect(
			page.getByRole("button", { name: "Reset Filter" }),
		).toBeVisible();
		await expect(page.getByText(/Pratinjau diperbarui/i)).toBeVisible();

		// Validasi penegakan RBAC langsung di backend API
		const annualSummaryRes = await page.request.get(
			`${PLAYWRIGHT_API_URL}/reports/annual-summary`,
		);
		expect(annualSummaryRes.status()).toBe(403);
	});
});
