import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/services/api/client";
import { syncCooperationLinks } from "../src/features/marketing/sync-cooperation-links";

test("older APIs can still display existing links when provisioning is unsupported", async () => {
  for (const status of [404, 405]) {
    assert.deepEqual(await syncCooperationLinks(async () => { throw new ApiError("Unavailable", status); }), { supported: false, created: 0 });
  }
  let path = "";
  assert.deepEqual(await syncCooperationLinks(async value => { path = value; return { created: 2 }; }, "store/id"), { supported: true, created: 2 });
  assert.equal(path, "/collaborator/referral-links/sync-cooperation?storeId=store%2Fid");
});

test("provisioning does not hide permission, server, invalid data or uncertain write failures", async () => {
  for (const error of [new ApiError("Denied", 403), new ApiError("Server", 500), new ApiError("Uncertain", 0, true)])
    await assert.rejects(syncCooperationLinks(async () => { throw error; }), candidate => candidate === error);
  await assert.rejects(syncCooperationLinks(async () => ({ created: -1 })));
});
