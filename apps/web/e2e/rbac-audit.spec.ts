import { expect, test } from "@playwright/test";
import { openDesktopSidebar } from "./helpers/auth";
import { AUTH_STATE_PATHS, PLAYWRIGHT_API_URL } from "./helpers/env";

test.describe("RBAC Audit Trail — Role Admin", () => {
	test.use({ storageState: AUTH_STATE_PATHS.admin });

	test("admin dapat melihat panel aktivitas terbaru di dashboard dan membuka /audit-logs", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(
			page.getByRole("heading", { name: "Dashboard Eksekutif" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Aktivitas Audit Terbaru" }),
		).toBeVisible();
		await expect(page.getByRole("link", { name: /Semua Log/i })).toBeVisible();

		const sidebar = await openDesktopSidebar(page);
		const auditNavLink = sidebar.getByRole("link", { name: "Audit Trail" });
		await expect(auditNavLink).toBeVisible();
		await auditNavLink.click();

		await expect(page).toHaveURL(/\/audit-logs$/);
		await expect(
			page.getByRole("heading", { name: "Audit Trail" }),
		).toBeVisible();
		await expect(page.getByLabel("Filter Aksi")).toBeVisible();
		await expect(page.getByRole("table")).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Akses Terbatas" }),
		).toHaveCount(0);
	});
});

test.describe("RBAC Audit Trail — Role Keimaman", () => {
	test.use({ storageState: AUTH_STATE_PATHS.keimaman });

	test("keimaman tidak melihat menu Audit Trail dan mendapat Akses Terbatas di /audit-logs", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(
			page.getByRole("heading", { name: "Dashboard Eksekutif" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Aktivitas Audit Terbaru" }),
		).toHaveCount(0);

		const sidebar = await openDesktopSidebar(page);
		await expect(
			sidebar.getByRole("link", { name: "Dashboard" }),
		).toBeVisible();
		await expect(
			sidebar.getByRole("link", { name: "Audit Trail" }),
		).toHaveCount(0);

		await page.goto("/audit-logs");
		await expect(
			page.getByRole("heading", { name: "Akses Terbatas" }),
		).toBeVisible();
		await expect(
			page.getByText(
				/Halaman Audit Trail hanya dapat diakses oleh role Admin/i,
			),
		).toBeVisible();

		const apiRes = await page.request.get(`${PLAYWRIGHT_API_URL}/audit-logs`);
		expect(apiRes.status()).toBe(403);
	});
});

test.describe("RBAC Audit Trail — Role Divisi", () => {
	test.use({ storageState: AUTH_STATE_PATHS.divisi });

	test("divisi tidak melihat menu Audit Trail dan mendapat Akses Terbatas di /audit-logs", async ({
		page,
	}) => {
		await page.goto("/");
		await expect(
			page.getByRole("heading", { name: "Dashboard Eksekutif" }),
		).toBeVisible();
		await expect(
			page.getByRole("heading", { name: "Aktivitas Audit Terbaru" }),
		).toHaveCount(0);

		const sidebar = await openDesktopSidebar(page);
		await expect(
			sidebar.getByRole("link", { name: "Dashboard" }),
		).toBeVisible();
		await expect(
			sidebar.getByRole("link", { name: "Audit Trail" }),
		).toHaveCount(0);

		await page.goto("/audit-logs");
		await expect(
			page.getByRole("heading", { name: "Akses Terbatas" }),
		).toBeVisible();
		await expect(
			page.getByText(
				/Halaman Audit Trail hanya dapat diakses oleh role Admin/i,
			),
		).toBeVisible();

		const apiRes = await page.request.get(`${PLAYWRIGHT_API_URL}/audit-logs`);
		expect(apiRes.status()).toBe(403);
	});
});
