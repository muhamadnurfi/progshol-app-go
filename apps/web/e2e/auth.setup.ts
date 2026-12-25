import fs from "node:fs";
import { request, test as setup } from "@playwright/test";
import { ensureProvisionedUser, loginViaApi } from "./helpers/auth";
import {
	AUTH_STATE_PATHS,
	E2E_AUTH_DIR,
	getAdminAccount,
	getDivisiAccount,
	getKeimamanAccount,
	PLAYWRIGHT_API_URL,
	PROVISIONED_MANIFEST_PATH,
} from "./helpers/env";

setup("siapkan akun uji dan simpan storageState lintas role", async () => {
	fs.mkdirSync(E2E_AUTH_DIR, { recursive: true });

	const healthCtx = await request.newContext();
	try {
		const healthRes = await healthCtx.get(`${PLAYWRIGHT_API_URL}/health`);
		if (!healthRes.ok()) {
			throw new Error(
				`Backend API di ${PLAYWRIGHT_API_URL}/health tidak sehat (status ${healthRes.status()}). Pastikan server Go & database sudah aktif.`,
			);
		}
	} finally {
		await healthCtx.dispose();
	}

	const adminAccount = getAdminAccount();
	const keimamanAccount = getKeimamanAccount();
	const divisiAccount = getDivisiAccount();

	const provisionedUserIds: string[] = [];

	// 1. Login admin & simpan storageState
	const adminCtx = await request.newContext();
	try {
		await loginViaApi(adminCtx, adminAccount.email, adminAccount.password);
		await adminCtx.storageState({ path: AUTH_STATE_PATHS.admin });

		// 2. Pastikan akun keimaman & divisi tersedia bila tidak disediakan lewat env
		if (keimamanAccount.autoProvision) {
			const created = await ensureProvisionedUser(adminCtx, keimamanAccount);
			provisionedUserIds.push(created.id);
		}
		if (divisiAccount.autoProvision) {
			const created = await ensureProvisionedUser(adminCtx, divisiAccount);
			provisionedUserIds.push(created.id);
		}
	} finally {
		await adminCtx.dispose();
	}

	fs.writeFileSync(
		PROVISIONED_MANIFEST_PATH,
		JSON.stringify({ userIds: provisionedUserIds }, null, 2),
		"utf-8",
	);

	// 3. Simpan storageState untuk keimaman
	const keimamanCtx = await request.newContext();
	try {
		await loginViaApi(
			keimamanCtx,
			keimamanAccount.email,
			keimamanAccount.password,
		);
		await keimamanCtx.storageState({ path: AUTH_STATE_PATHS.keimaman });
	} finally {
		await keimamanCtx.dispose();
	}

	// 4. Simpan storageState untuk divisi
	const divisiCtx = await request.newContext();
	try {
		await loginViaApi(divisiCtx, divisiAccount.email, divisiAccount.password);
		await divisiCtx.storageState({ path: AUTH_STATE_PATHS.divisi });
	} finally {
		await divisiCtx.dispose();
	}
});
