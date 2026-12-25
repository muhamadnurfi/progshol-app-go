import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const currentDir = path.dirname(fileURLToPath(import.meta.url));
export const E2E_AUTH_DIR = path.resolve(currentDir, "..", ".auth");

export const PLAYWRIGHT_BASE_URL =
	process.env.PLAYWRIGHT_BASE_URL ?? "http://localhost:3000";

export const PLAYWRIGHT_API_URL = (
	process.env.PLAYWRIGHT_API_URL ?? "http://localhost:8080/api/v1"
).replace(/\/+$/, "");

export const AUTH_STATE_PATHS = {
	admin: path.join(E2E_AUTH_DIR, "admin.json"),
	keimaman: path.join(E2E_AUTH_DIR, "keimaman.json"),
	divisi: path.join(E2E_AUTH_DIR, "divisi.json"),
} as const;

export const PROVISIONED_MANIFEST_PATH = path.join(
	E2E_AUTH_DIR,
	"provisioned-users.json",
);

export interface E2ERoleAccount {
	email: string;
	username: string;
	password: string;
	name: string;
	roleCode: "admin" | "keimaman" | "divisi";
	divisionCode?: string;
	autoProvision: boolean;
}

export function getAdminAccount(): E2ERoleAccount {
	return {
		email: process.env.E2E_ADMIN_EMAIL?.trim() || "admin@progshol.local",
		username: process.env.E2E_ADMIN_USERNAME?.trim() || "admin",
		password: process.env.E2E_ADMIN_PASSWORD || "Admin123!",
		name: "Administrator",
		roleCode: "admin",
		autoProvision: false,
	};
}

export function getKeimamanAccount(): E2ERoleAccount {
	const envEmail = process.env.E2E_KEIMAMAN_EMAIL?.trim();
	const envPassword = process.env.E2E_KEIMAMAN_PASSWORD;
	if (envEmail && envPassword) {
		return {
			email: envEmail,
			username: process.env.E2E_KEIMAMAN_USERNAME?.trim() || envEmail,
			password: envPassword,
			name: "Keimaman E2E",
			roleCode: "keimaman",
			divisionCode: "keimaman",
			autoProvision: false,
		};
	}

	return {
		email: "e2e.keimaman@progshol.local",
		username: "e2e_keimaman",
		password: "E2eKeimaman123!",
		name: "E2E Keimaman",
		roleCode: "keimaman",
		divisionCode: "keimaman",
		autoProvision: true,
	};
}

export function getDivisiAccount(): E2ERoleAccount {
	const envEmail = process.env.E2E_DIVISI_EMAIL?.trim();
	const envPassword = process.env.E2E_DIVISI_PASSWORD;
	if (envEmail && envPassword) {
		return {
			email: envEmail,
			username: process.env.E2E_DIVISI_USERNAME?.trim() || envEmail,
			password: envPassword,
			name: "Divisi E2E",
			roleCode: "divisi",
			divisionCode: "penerobos",
			autoProvision: false,
		};
	}

	return {
		email: "e2e.divisi@progshol.local",
		username: "e2e_divisi",
		password: "E2eDivisi123!",
		name: "E2E Divisi Penerobos",
		roleCode: "divisi",
		divisionCode: "penerobos",
		autoProvision: true,
	};
}
