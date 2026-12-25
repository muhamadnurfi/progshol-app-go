import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { INITIAL_REPORT_FILTERS } from "@/components/reports/reportConfig";
import { ReportFilterPanel } from "@/components/reports/ReportFilterPanel";
import {
	type AuthUser,
	authApi,
	type Division,
	type Role,
	type WorkYear,
} from "@/lib/api";

const navigateMock = vi.fn();

vi.mock("@tanstack/react-router", () => ({
	Link: ({
		to,
		children,
		onClick,
	}: {
		to: string;
		children: ReactNode;
		onClick?: () => void;
	}) => (
		<a href={to} onClick={onClick}>
			{children}
		</a>
	),
	useNavigate: () => navigateMock,
}));

import { AppShell } from "@/components/AppShell";

const DIVISIONS: Division[] = [
	{
		id: "div-penerobos",
		code: "penerobos",
		name: "Penerobos",
		description: "Divisi Penerobos",
		is_active: true,
	},
	{
		id: "div-ppg",
		code: "ppg",
		name: "PPG",
		description: "Divisi PPG",
		is_active: true,
	},
];

const WORK_YEARS: WorkYear[] = [
	{ id: "wy-2026", year: 2026, is_active: true },
	{ id: "wy-2025", year: 2025, is_active: false },
];

function makeUser(roleCode: Role["code"], division?: Division): AuthUser {
	const roleNames: Record<Role["code"], string> = {
		admin: "Admin",
		keimaman: "Keimaman",
		keuangan: "Keuangan",
		divisi: "User Divisi",
	};

	return {
		id: `user-${roleCode}`,
		name: `Pengguna ${roleNames[roleCode]}`,
		email: `${roleCode}@progshol.local`,
		username: roleCode,
		role_id: `role-${roleCode}`,
		role: {
			id: `role-${roleCode}`,
			code: roleCode,
			name: roleNames[roleCode],
			description: roleNames[roleCode],
		},
		division_id: division?.id ?? null,
		division: division ?? null,
		is_active: true,
	};
}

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

afterEach(() => {
	vi.restoreAllMocks();
	navigateMock.mockReset();
});

describe("AppShell Audit Trail & RBAC navigation guard", () => {
	it("renders Audit Trail menu link for admin role", async () => {
		const user = userEvent.setup();
		vi.spyOn(authApi, "me").mockResolvedValue({ user: makeUser("admin") });

		renderWithQueryClient(
			<AppShell title="Dashboard">
				{() => <div>Konten Dashboard</div>}
			</AppShell>,
		);

		expect(await screen.findByText("Konten Dashboard")).toBeInTheDocument();

		// Buka menu agar label sidebar tampil dan dapat di-query secara semantik
		await user.click(screen.getByRole("button", { name: "Buka menu" }));

		const auditLinks = screen.getAllByRole("link", { name: "Audit Trail" });
		expect(auditLinks.length).toBeGreaterThan(0);
		expect(auditLinks[0]).toHaveAttribute("href", "/audit-logs");
		expect(
			screen.getAllByRole("link", { name: "Master Data Admin" }).length,
		).toBeGreaterThan(0);
	});

	it.each<Role["code"]>(["keimaman", "keuangan", "divisi"])(
		"hides Audit Trail menu link for non-admin role: %s",
		async (roleCode) => {
			const user = userEvent.setup();
			const division = roleCode === "divisi" ? DIVISIONS[0] : undefined;
			vi.spyOn(authApi, "me").mockResolvedValue({
				user: makeUser(roleCode, division),
			});

			renderWithQueryClient(
				<AppShell title="Dashboard">
					{() => <div>Konten Dashboard</div>}
				</AppShell>,
			);

			expect(await screen.findByText("Konten Dashboard")).toBeInTheDocument();

			await user.click(screen.getByRole("button", { name: "Buka menu" }));

			expect(
				screen.queryByRole("link", { name: "Audit Trail" }),
			).not.toBeInTheDocument();
			expect(screen.queryByText("Audit Trail")).not.toBeInTheDocument();
			expect(
				screen.queryByRole("link", { name: "Master Data Admin" }),
			).not.toBeInTheDocument();
		},
	);

	it("blocks unauthorized roles when allowedRoles is specified", async () => {
		vi.spyOn(authApi, "me").mockResolvedValue({
			user: makeUser("divisi", DIVISIONS[0]),
		});

		renderWithQueryClient(
			<AppShell title="Audit Trail" allowedRoles={["admin"]}>
				{() => <div>Log Rahasia Admin</div>}
			</AppShell>,
		);

		expect(
			await screen.findByText(
				"Anda tidak memiliki hak akses untuk membuka halaman ini.",
			),
		).toBeInTheDocument();
		expect(screen.queryByText("Log Rahasia Admin")).not.toBeInTheDocument();
	});
});

describe("ReportFilterPanel division filter lock", () => {
	it("locks division filter to user division for role divisi", () => {
		const divisiUser = makeUser("divisi", DIVISIONS[0]);

		render(
			<ReportFilterPanel
				user={divisiUser}
				reportType="programs"
				filters={INITIAL_REPORT_FILTERS}
				onChange={vi.fn()}
				onReset={vi.fn()}
				workYears={WORK_YEARS}
				divisions={DIVISIONS}
				programs={[]}
				loadingPrograms={false}
				dateRangeInvalid={false}
			/>,
		);

		expect(
			screen.queryByRole("combobox", { name: "Divisi" }),
		).not.toBeInTheDocument();
		expect(screen.getByText("Penerobos")).toBeInTheDocument();
		expect(
			screen.getByTitle(
				"Cakupan laporan role divisi terkunci pada divisi Anda",
			),
		).toBeInTheDocument();
	});

	it.each<Role["code"]>(["admin", "keimaman", "keuangan"])(
		"allows selecting divisions for role %s",
		async (roleCode) => {
			const user = userEvent.setup();
			const onChange = vi.fn();

			render(
				<ReportFilterPanel
					user={makeUser(roleCode)}
					reportType="programs"
					filters={INITIAL_REPORT_FILTERS}
					onChange={onChange}
					onReset={vi.fn()}
					workYears={WORK_YEARS}
					divisions={DIVISIONS}
					programs={[]}
					loadingPrograms={false}
					dateRangeInvalid={false}
				/>,
			);

			const divisionSelect = screen.getByRole("combobox", { name: "Divisi" });
			expect(divisionSelect).toBeEnabled();
			expect(
				screen.getByRole("option", { name: "Semua Divisi" }),
			).toBeInTheDocument();

			await user.selectOptions(divisionSelect, "div-ppg");
			expect(onChange).toHaveBeenCalledWith({
				division_id: "div-ppg",
				program_id: "",
			});
		},
	);
});
