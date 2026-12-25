import { expect, test } from "@playwright/test";
import { gotoLoginReady, loginViaUi, logoutViaUi } from "./helpers/auth";
import { getAdminAccount } from "./helpers/env";

test.use({ storageState: { cookies: [], origins: [] } });

test.describe("Autentikasi Progshol", () => {
	test("login sukses memakai email lalu logout bersih", async ({ page }) => {
		const admin = getAdminAccount();

		await loginViaUi(page, admin.email, admin.password);
		await logoutViaUi(page);

		// Pastikan sesi benar-benar berakhir saat mengakses rute privat
		await page.goto("/");
		await expect(page).toHaveURL(/\/login$/);
		await expect(page.getByLabel("Email atau Username")).toBeVisible();
	});

	test("login sukses memakai username", async ({ page }) => {
		const admin = getAdminAccount();

		await loginViaUi(page, admin.username, admin.password);
		await logoutViaUi(page);
	});

	test("login gagal menampilkan pesan generik tanpa membocorkan eksistensi akun", async ({
		page,
	}) => {
		const admin = getAdminAccount();
		const expectedError = "Email/username atau password salah";

		await gotoLoginReady(page);

		// 1. Akun valid dengan password salah
		await page.getByLabel("Email atau Username").fill(admin.email);
		await page.getByLabel("Password").fill("PasswordSalah123!");
		await page.getByRole("button", { name: /Masuk ke Progshol/i }).click();

		await expect(page.getByRole("alert")).toContainText(expectedError);
		await expect(page).toHaveURL(/\/login$/);

		// 2. Akun tidak terdaftar harus memunculkan pesan generik yang sama
		await page
			.getByLabel("Email atau Username")
			.fill("tidak-terdaftar-e2e@progshol.local");
		await page.getByLabel("Password").fill("PasswordSalah123!");
		await page.getByRole("button", { name: /Masuk ke Progshol/i }).click();

		await expect(page.getByRole("alert")).toContainText(expectedError);
		await expect(page).toHaveURL(/\/login$/);
	});
});
