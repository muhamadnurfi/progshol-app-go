import { type APIRequestContext, expect, type Page } from "@playwright/test";
import { type E2ERoleAccount, PLAYWRIGHT_API_URL } from "./env";

interface RoleRecord {
	id: string;
	code: string;
	name: string;
}

interface DivisionRecord {
	id: string;
	code: string;
	name: string;
}

interface UserRecord {
	id: string;
	email: string;
	is_active: boolean;
}

export async function openDesktopSidebar(page: Page) {
	const sidebar = page.getByRole("complementary");
	await expect(sidebar).toBeVisible();
	await sidebar.hover();
	return sidebar;
}

export async function gotoLoginReady(page: Page) {
	await page.goto("/login", { waitUntil: "networkidle" });
	await expect(page.getByLabel("Email atau Username")).toBeVisible();
	// Pastikan React SSR pada halaman /login selesai terhidrasi sebelum submit form
	await page.waitForFunction(() => {
		const form = document.querySelector("form");
		if (!form) return false;
		return Object.keys(form).some((key) => key.startsWith("__reactProps"));
	});
}

export async function loginViaUi(
	page: Page,
	identifier: string,
	password: string,
) {
	await gotoLoginReady(page);
	await page.getByLabel("Email atau Username").fill(identifier);
	await page.getByLabel("Password").fill(password);
	await page.getByRole("button", { name: /Masuk ke Progshol/i }).click();
	await expect(page).toHaveURL(/\/$/);
	await expect(
		page.getByRole("heading", { name: "Dashboard Eksekutif" }),
	).toBeVisible();
}

export async function logoutViaUi(page: Page) {
	const sidebar = await openDesktopSidebar(page);
	const logoutBtn = sidebar.getByRole("button", { name: "Keluar" });
	await expect(logoutBtn).toBeVisible();
	await logoutBtn.click();
	await expect(page).toHaveURL(/\/login$/);
	await expect(page.getByLabel("Email atau Username")).toBeVisible();
}

export async function loginViaApi(
	api: APIRequestContext,
	identifier: string,
	password: string,
) {
	const response = await api.post(`${PLAYWRIGHT_API_URL}/auth/login`, {
		data: { identifier, password },
	});

	if (!response.ok()) {
		const body = await response.text();
		throw new Error(
			`Gagal login API (${identifier}) [${response.status()}]: ${body}`,
		);
	}
}

export async function ensureProvisionedUser(
	adminApi: APIRequestContext,
	account: E2ERoleAccount,
): Promise<{ id: string; email: string }> {
	const [rolesRes, divisionsRes, usersRes] = await Promise.all([
		adminApi.get(`${PLAYWRIGHT_API_URL}/admin/roles`),
		adminApi.get(`${PLAYWRIGHT_API_URL}/admin/divisions`),
		adminApi.get(
			`${PLAYWRIGHT_API_URL}/admin/users?search=${encodeURIComponent(account.email)}`,
		),
	]);

	if (!rolesRes.ok() || !divisionsRes.ok() || !usersRes.ok()) {
		throw new Error(
			`Gagal membaca referensi admin (roles=${rolesRes.status()}, divisions=${divisionsRes.status()}, users=${usersRes.status()})`,
		);
	}

	const roles = ((await rolesRes.json()) as { data: RoleRecord[] }).data;
	const divisions = ((await divisionsRes.json()) as { data: DivisionRecord[] })
		.data;
	const users = ((await usersRes.json()) as { data: UserRecord[] }).data;

	const existing = users.find(
		(u) => u.email.toLowerCase() === account.email.toLowerCase(),
	);

	if (existing) {
		if (!existing.is_active) {
			const activateRes = await adminApi.patch(
				`${PLAYWRIGHT_API_URL}/admin/users/${existing.id}/status`,
				{ data: { is_active: true } },
			);
			if (!activateRes.ok()) {
				throw new Error(
					`Gagal mengaktifkan ulang akun E2E ${account.email}: ${await activateRes.text()}`,
				);
			}
		}

		const resetRes = await adminApi.patch(
			`${PLAYWRIGHT_API_URL}/admin/users/${existing.id}/reset-password`,
			{ data: { new_password: account.password } },
		);
		if (!resetRes.ok()) {
			throw new Error(
				`Gagal menyamakan password akun E2E ${account.email}: ${await resetRes.text()}`,
			);
		}

		return { id: existing.id, email: existing.email };
	}

	const role = roles.find((r) => r.code === account.roleCode);
	if (!role) {
		throw new Error(`Role "${account.roleCode}" tidak ditemukan di backend.`);
	}

	const division = account.divisionCode
		? divisions.find((d) => d.code === account.divisionCode)
		: undefined;
	if (account.roleCode === "divisi" && !division) {
		throw new Error(
			`Divisi "${account.divisionCode}" untuk akun E2E tidak ditemukan di backend.`,
		);
	}

	const createRes = await adminApi.post(`${PLAYWRIGHT_API_URL}/admin/users`, {
		data: {
			name: account.name,
			email: account.email,
			username: account.username,
			password: account.password,
			role_id: role.id,
			division_id: division?.id ?? null,
		},
	});

	if (!createRes.ok()) {
		throw new Error(
			`Gagal membuat akun E2E ${account.email} [${createRes.status()}]: ${await createRes.text()}`,
		);
	}

	const created = ((await createRes.json()) as { data: UserRecord }).data;
	return { id: created.id, email: created.email };
}

export async function deactivateUserViaApi(
	adminApi: APIRequestContext,
	userId: string,
) {
	const res = await adminApi.patch(
		`${PLAYWRIGHT_API_URL}/admin/users/${userId}/status`,
		{ data: { is_active: false } },
	);
	if (!res.ok()) {
		throw new Error(
			`Gagal menonaktifkan akun E2E (${userId}) [${res.status()}]: ${await res.text()}`,
		);
	}
}
