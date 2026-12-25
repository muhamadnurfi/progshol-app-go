import { expect, test } from "@playwright/test";
import { AUTH_STATE_PATHS, PLAYWRIGHT_API_URL } from "./helpers/env";

test.use({ storageState: AUTH_STATE_PATHS.admin });

test.describe("Siklus Draft Program & ConfirmDialog", () => {
	test("buat program draft dummy, uji Batal lalu Konfirmasi hapus via ConfirmDialog tanpa window.confirm", async ({
		page,
	}) => {
		let nativeDialogCount = 0;
		page.on("dialog", async (dialog) => {
			nativeDialogCount += 1;
			await dialog.dismiss();
		});

		const programName = `[E2E] Program Draft ${Date.now()}`;
		let createdProgramId: string | null = null;

		try {
			await page.goto("/programs/new");
			await expect(
				page.getByRole("heading", { name: "Buat Program Amal Solih" }),
			).toBeVisible();

			await page.getByLabel("Nama Program Amal Solih").fill(programName);
			await page
				.getByLabel("Divisi Penanggung Jawab")
				.selectOption({ label: "Penerobos" });
			await page.getByLabel("Tanggal Mulai").fill("2026-06-01");
			await page.getByLabel("Tanggal Selesai").fill("2026-06-30");
			await page
				.getByLabel("Deskripsi Singkat Program")
				.fill(
					"Program dummy untuk verifikasi pembuatan dan penghapusan draft.",
				);
			await page
				.getByLabel("Tujuan Pelaksanaan")
				.fill(
					"Menguji ConfirmDialog (Batal & Konfirmasi) tanpa dialog native.",
				);
			await page.getByLabel("Sasaran / Peserta").fill("Tim Pengujian E2E");
			await page
				.getByLabel("Output yang Diharapkan")
				.fill("Draft dibuat lalu dihapus bersih dari database");

			await page
				.getByPlaceholder("Contoh: Konsumsi Peserta")
				.fill("Konsumsi Uji E2E");
			await page.getByPlaceholder("15000").fill("25000");

			await page.getByRole("button", { name: "Simpan sebagai Draft" }).click();

			await expect(page).toHaveURL(/\/programs\/[0-9a-f-]+$/i);
			const match = page.url().match(/\/programs\/([0-9a-f-]+)$/i);
			createdProgramId = match?.[1] ?? null;
			expect(createdProgramId).not.toBeNull();

			await expect(
				page.getByRole("heading", { name: programName }),
			).toBeVisible();

			// 1. Klik Hapus Draft lalu klik Batal -> dialog tertutup & program masih ada
			await page.getByRole("button", { name: "Hapus Draft" }).click();

			const dialog = page.getByRole("alertdialog");
			await expect(dialog).toBeVisible();
			await expect(
				dialog.getByRole("heading", {
					name: "Hapus Draft Program Amal Solih?",
				}),
			).toBeVisible();

			await dialog.getByRole("button", { name: "Batal" }).click();
			await expect(dialog).toBeHidden();
			await expect(
				page.getByRole("heading", { name: programName }),
			).toBeVisible();

			// 2. Klik Hapus Draft lagi lalu Konfirmasi -> draft terhapus dan kembali ke daftar
			await page.getByRole("button", { name: "Hapus Draft" }).click();
			await expect(dialog).toBeVisible();
			await dialog.getByRole("button", { name: "Ya, Hapus Draft" }).click();

			await expect(page).toHaveURL(/\/programs\/?$/);
			createdProgramId = null;

			await page
				.getByPlaceholder("Cari kode atau nama program...")
				.fill(programName);
			await expect(
				page.getByText("Belum ada Program Amal Solih yang sesuai filter."),
			).toBeVisible();

			// Pastikan tidak pernah memunculkan window.confirm / window.alert native
			expect(nativeDialogCount).toBe(0);
		} finally {
			// Cleanup defensif bila tes gagal sebelum tahap penghapusan
			if (createdProgramId) {
				await page.request.delete(
					`${PLAYWRIGHT_API_URL}/programs/${createdProgramId}`,
				);
			}
		}
	});
});
