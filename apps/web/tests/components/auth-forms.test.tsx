import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ChangePasswordModal } from "@/components/auth/ChangePasswordModal";
import { ApiError, type AuthUser, authApi } from "@/lib/api";

const navigateMock = vi.fn();

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => () => ({}),
	useNavigate: () => navigateMock,
}));

import { LoginPage } from "@/routes/login";

function renderWithQueryClient(ui: ReactNode) {
	const queryClient = new QueryClient({
		defaultOptions: {
			queries: { retry: false },
			mutations: { retry: false },
		},
	});
	return render(
		<QueryClientProvider client={queryClient}>{ui}</QueryClientProvider>,
	);
}

const mockAdminUser: AuthUser = {
	id: "u-admin",
	name: "Admin Progshol",
	email: "admin@progshol.local",
	username: "admin",
	role_id: "r-admin",
	role: {
		id: "r-admin",
		code: "admin",
		name: "Admin",
		description: "Administrator sistem",
	},
	division_id: null,
	division: null,
	is_active: true,
};

afterEach(() => {
	vi.restoreAllMocks();
	navigateMock.mockReset();
});

describe("LoginPage", () => {
	it("submits trimmed email identifier and navigates to dashboard on success", async () => {
		const user = userEvent.setup();
		const loginSpy = vi.spyOn(authApi, "login").mockResolvedValue({
			message: "Login berhasil",
			user: mockAdminUser,
		});

		renderWithQueryClient(<LoginPage />);

		await user.type(
			screen.getByLabelText("Email atau Username"),
			"  admin@progshol.local  ",
		);
		await user.type(screen.getByLabelText("Password"), "Progshol2026!");
		await user.click(
			screen.getByRole("button", { name: /Masuk ke Progshol/i }),
		);

		await waitFor(() => {
			expect(loginSpy).toHaveBeenCalledWith(
				{
					identifier: "admin@progshol.local",
					password: "Progshol2026!",
				},
				expect.anything(),
			);
		});
		expect(navigateMock).toHaveBeenCalledWith({ to: "/" });
	});

	it("accepts username without email format and submits normally", async () => {
		const user = userEvent.setup();
		const loginSpy = vi.spyOn(authApi, "login").mockResolvedValue({
			message: "Login berhasil",
			user: mockAdminUser,
		});

		renderWithQueryClient(<LoginPage />);

		await user.type(
			screen.getByLabelText("Email atau Username"),
			"ketua_penerobos",
		);
		await user.type(screen.getByLabelText("Password"), "Progshol2026!");
		await user.click(
			screen.getByRole("button", { name: /Masuk ke Progshol/i }),
		);

		await waitFor(() => {
			expect(loginSpy).toHaveBeenCalledWith(
				{
					identifier: "ketua_penerobos",
					password: "Progshol2026!",
				},
				expect.anything(),
			);
		});
	});

	it("shows alert error message on invalid credentials", async () => {
		const user = userEvent.setup();
		vi.spyOn(authApi, "login").mockRejectedValue(
			new ApiError("Email/username atau password salah", 401),
		);

		renderWithQueryClient(<LoginPage />);

		await user.type(screen.getByLabelText("Email atau Username"), "admin");
		await user.type(screen.getByLabelText("Password"), "Salah123");
		await user.click(
			screen.getByRole("button", { name: /Masuk ke Progshol/i }),
		);

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Email/username atau password salah");
		expect(navigateMock).not.toHaveBeenCalled();
	});

	it("shows rate-limit countdown alert and disables submit button on HTTP 429", async () => {
		const user = userEvent.setup();
		vi.spyOn(authApi, "login").mockRejectedValue(
			new ApiError("Terlalu banyak percobaan login.", 429, 45),
		);

		renderWithQueryClient(<LoginPage />);

		await user.type(screen.getByLabelText("Email atau Username"), "admin");
		await user.type(screen.getByLabelText("Password"), "Salah123");
		await user.click(
			screen.getByRole("button", { name: /Masuk ke Progshol/i }),
		);

		const alert = await screen.findByRole("alert");
		expect(alert).toHaveTextContent("Terlalu banyak percobaan login.");
		expect(alert).toHaveTextContent("45 detik");

		const submitButton = screen.getByRole("button", {
			name: /Tunggu 45 detik/i,
		});
		expect(submitButton).toBeDisabled();
	});
});

describe("ChangePasswordModal", () => {
	it("validates password complexity, mismatch, and reuse before calling API", async () => {
		const user = userEvent.setup();
		const changePasswordSpy = vi.spyOn(authApi, "changePassword");

		renderWithQueryClient(
			<ChangePasswordModal
				open
				userName="Admin Progshol"
				userEmail="admin@progshol.local"
				onClose={vi.fn()}
			/>,
		);

		expect(
			screen.getByRole("dialog", { name: "Ganti Password" }),
		).toBeInTheDocument();

		const currentInput = screen.getByLabelText("Password Saat Ini");
		const newInput = screen.getByLabelText("Password Baru");
		const confirmInput = screen.getByLabelText("Konfirmasi Password Baru");
		const submitBtn = screen.getByRole("button", { name: "Simpan Password" });

		// 1. Minimal 8 karakter
		await user.type(currentInput, "Lama2026");
		await user.type(newInput, "abc12");
		await user.type(confirmInput, "abc12");
		fireEvent.submit(submitBtn.closest("form") as HTMLFormElement);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Password baru minimal 8 karakter.",
		);
		expect(changePasswordSpy).not.toHaveBeenCalled();

		// 2. Harus kombinasi huruf dan angka
		await user.clear(newInput);
		await user.clear(confirmInput);
		await user.type(newInput, "12345678");
		await user.type(confirmInput, "12345678");
		await user.click(submitBtn);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Password baru harus mengandung kombinasi huruf dan angka.",
		);
		expect(changePasswordSpy).not.toHaveBeenCalled();

		// 3. Tidak boleh sama dengan password saat ini
		await user.clear(newInput);
		await user.clear(confirmInput);
		await user.type(newInput, "Lama2026");
		await user.type(confirmInput, "Lama2026");
		await user.click(submitBtn);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Password baru tidak boleh sama dengan password saat ini.",
		);
		expect(changePasswordSpy).not.toHaveBeenCalled();

		// 4. Konfirmasi password tidak cocok
		await user.clear(newInput);
		await user.clear(confirmInput);
		await user.type(newInput, "Baru2026!");
		await user.type(confirmInput, "Beda2026!");
		await user.click(submitBtn);

		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Konfirmasi password baru tidak cocok.",
		);
		expect(changePasswordSpy).not.toHaveBeenCalled();
	});

	it("submits valid password change, shows success message, and clears fields", async () => {
		const user = userEvent.setup();
		const changePasswordSpy = vi
			.spyOn(authApi, "changePassword")
			.mockResolvedValue({ message: "Password berhasil diperbarui." });

		renderWithQueryClient(
			<ChangePasswordModal
				open
				userName="Admin Progshol"
				userEmail="admin@progshol.local"
				onClose={vi.fn()}
			/>,
		);

		const currentInput = screen.getByLabelText("Password Saat Ini");
		const newInput = screen.getByLabelText("Password Baru");
		const confirmInput = screen.getByLabelText("Konfirmasi Password Baru");

		await user.type(currentInput, "Lama2026!");
		await user.type(newInput, "Baru2026!");
		await user.type(confirmInput, "Baru2026!");
		await user.click(screen.getByRole("button", { name: "Simpan Password" }));

		await waitFor(() => {
			expect(changePasswordSpy).toHaveBeenCalledWith(
				{
					current_password: "Lama2026!",
					new_password: "Baru2026!",
					confirm_password: "Baru2026!",
				},
				expect.anything(),
			);
		});

		expect(
			await screen.findByText("Password berhasil diperbarui."),
		).toBeInTheDocument();
		expect(currentInput).toHaveValue("");
		expect(newInput).toHaveValue("");
		expect(confirmInput).toHaveValue("");
		expect(screen.getByRole("button", { name: "Tutup" })).toBeInTheDocument();
	});
});
