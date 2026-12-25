import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";

describe("ConfirmDialog", () => {
	it("does not render dialog when open is false", () => {
		render(
			<ConfirmDialog
				open={false}
				title="Hapus Transaksi"
				description="Transaksi akan dihapus permanen."
				onConfirm={vi.fn()}
				onCancel={vi.fn()}
			/>,
		);

		expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
	});

	it("renders alertdialog with title, description, details, and warning text", () => {
		render(
			<ConfirmDialog
				open
				title="Hapus Transaksi Realisasi"
				description="Apakah Anda yakin ingin menghapus transaksi ini?"
				warningText="Tindakan ini tidak dapat dibatalkan."
				details={[
					{ label: "Program", value: "PAS-2026-001" },
					{ label: "Nominal", value: "Rp 500.000", highlight: true },
				]}
				confirmLabel="Ya, Hapus"
				cancelLabel="Batal"
				onConfirm={vi.fn()}
				onCancel={vi.fn()}
			/>,
		);

		const dialog = screen.getByRole("alertdialog", {
			name: "Hapus Transaksi Realisasi",
		});
		expect(dialog).toBeInTheDocument();
		expect(
			screen.getByText("Apakah Anda yakin ingin menghapus transaksi ini?"),
		).toBeInTheDocument();
		expect(screen.getByText("PAS-2026-001")).toBeInTheDocument();
		expect(screen.getByText("Rp 500.000")).toBeInTheDocument();
		expect(
			screen.getByText("Tindakan ini tidak dapat dibatalkan."),
		).toBeInTheDocument();
	});

	it("calls onCancel and never calls onConfirm when clicking Batal or pressing Escape", async () => {
		const user = userEvent.setup();
		const onConfirm = vi.fn();
		const onCancel = vi.fn();

		render(
			<ConfirmDialog
				open
				title="Arsipkan Program"
				description="Program akan dipindahkan ke arsip."
				confirmLabel="Ya, Arsipkan"
				cancelLabel="Batal"
				onConfirm={onConfirm}
				onCancel={onCancel}
			/>,
		);

		await user.click(screen.getByRole("button", { name: "Batal" }));
		expect(onCancel).toHaveBeenCalledTimes(1);
		expect(onConfirm).not.toHaveBeenCalled();

		await user.keyboard("{Escape}");
		expect(onCancel).toHaveBeenCalledTimes(2);
		expect(onConfirm).not.toHaveBeenCalled();
	});

	it("calls onConfirm when clicking confirm button", async () => {
		const user = userEvent.setup();
		const onConfirm = vi.fn();
		const onCancel = vi.fn();

		render(
			<ConfirmDialog
				open
				title="Aktifkan Tahun Amal Solih"
				description="Tahun sebelumnya akan menjadi read-only."
				confirmLabel="Konfirmasi Aktifkan"
				onConfirm={onConfirm}
				onCancel={onCancel}
			/>,
		);

		await user.click(
			screen.getByRole("button", { name: "Konfirmasi Aktifkan" }),
		);

		expect(onConfirm).toHaveBeenCalledTimes(1);
		expect(onCancel).not.toHaveBeenCalled();
	});

	it("disables buttons, shows loadingLabel, and blocks Escape when isLoading is true", async () => {
		const user = userEvent.setup();
		const onConfirm = vi.fn();
		const onCancel = vi.fn();

		render(
			<ConfirmDialog
				open
				title="Hapus Program"
				description="Sedang menghapus data."
				confirmLabel="Hapus"
				cancelLabel="Batal"
				isLoading
				loadingLabel="Menghapus..."
				onConfirm={onConfirm}
				onCancel={onCancel}
			/>,
		);

		const confirmButton = screen.getByRole("button", {
			name: "Menghapus...",
		});
		const cancelButton = screen.getByRole("button", { name: "Batal" });
		const closeButton = screen.getByRole("button", {
			name: "Tutup dialog konfirmasi",
		});

		expect(confirmButton).toBeDisabled();
		expect(cancelButton).toBeDisabled();
		expect(closeButton).toBeDisabled();

		await user.keyboard("{Escape}");
		expect(onCancel).not.toHaveBeenCalled();
		expect(onConfirm).not.toHaveBeenCalled();
	});
});
