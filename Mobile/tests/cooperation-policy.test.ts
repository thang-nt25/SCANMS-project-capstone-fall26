import assert from "node:assert/strict";
import test from "node:test";
import {
  canRequestCooperation,
  canRespondToCooperation,
  canTerminateCooperation,
  TerminationEligibilitySchema,
  terminationChecks,
} from "../src/features/cooperation/cooperation-policy";

test("only the recipient can decide a pending cooperation request", () => {
  for (const requestedByKol of [true, false]) {
    assert.equal(canRespondToCooperation({ status: "PENDING", requestedByKol }, requestedByKol), true);
    assert.equal(canRespondToCooperation({ status: "PENDING", requestedByKol }, !requestedByKol), false);
  }
  assert.equal(canRespondToCooperation({ status: "APPROVED", requestedByKol: false }, false), false);
  assert.equal(canRequestCooperation("TERMINATED"), true);
  assert.equal(canRequestCooperation("BLOCKED"), false);
  assert.equal(canRequestCooperation("PENDING"), false);
});

test("termination requires approved cooperation and a clear server checklist", () => {
  assert.equal(canTerminateCooperation(), false);
  const allowed = TerminationEligibilitySchema.parse({ status: "APPROVED", canTerminate: true, blockers: [] });
  assert.equal(canTerminateCooperation(allowed), true);
  assert.equal(canTerminateCooperation({ ...allowed, status: "TERMINATED" }), false);
  assert.equal(canTerminateCooperation({ ...allowed, canTerminate: false }), false);
  for (const key of Object.keys(terminationChecks)) {
    const blocked = TerminationEligibilitySchema.parse({
      ...allowed,
      blockers: [{ key, label: "Ràng buộc", count: 1, detail: "Vẫn còn đang xử lý." }],
    });
    assert.equal(canTerminateCooperation(blocked), false);
  }
});
