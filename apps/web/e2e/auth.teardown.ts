import fs from "node:fs";
import { request, test as teardown } from "@playwright/test";
import { deactivateUserViaApi } from "./helpers/auth";
import { AUTH_STATE_PATHS, PROVISIONED_MANIFEST_PATH } from "./helpers/env";

teardown("bersihkan akun E2E yang dibuat otomatis", async () => {
	if (!fs.existsSync(PROVISIONED_MANIFEST_PATH)) {
		return;
	}

	const raw = fs.readFileSync(PROVISIONED_MANIFEST_PATH, "utf-8");
	const manifest = JSON.parse(raw) as { userIds?: string[] };
	const userIds = manifest.userIds ?? [];

	if (userIds.length > 0 && fs.existsSync(AUTH_STATE_PATHS.admin)) {
		const adminCtx = await request.newContext({
			storageState: AUTH_STATE_PATHS.admin,
		});
		try {
			for (const id of userIds) {
				await deactivateUserViaApi(adminCtx, id);
			}
		} finally {
			await adminCtx.dispose();
		}
	}

	fs.rmSync(PROVISIONED_MANIFEST_PATH, { force: true });
});
