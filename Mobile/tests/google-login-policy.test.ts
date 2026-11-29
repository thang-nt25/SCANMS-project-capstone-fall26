import test from "node:test";
import assert from "node:assert/strict";
import { ApiError } from "../src/services/api/client";
import { needsGoogleRegistration } from "../src/features/auth/google-login-policy";

const missingAccount = "Email Google này chưa có tài khoản SCANMS. Hãy chọn Đăng ký bằng Google.";

test("an unregistered Google login can offer manual signup navigation", () => {
  assert.equal(needsGoogleRegistration("google", new ApiError(missingAccount, 404)), true);
});

test("a password login must not be redirected to Google signup", () => {
  assert.equal(needsGoogleRegistration("password", new ApiError(missingAccount, 404)), false);
});

test("missing endpoints and bootstrap records do not imply an unregistered Google account", () => {
  for (const message of ["Cannot POST /api/auth/google", "Cannot GET /api/mobile/bootstrap", "User not found"]) {
    assert.equal(needsGoogleRegistration("google", new ApiError(message, 404)), false);
  }
});

test("Google auth, blocked account and network failures stay errors rather than offering signup", () => {
  for (const error of [
    new ApiError("Phiên đăng nhập Google không hợp lệ.", 401),
    new ApiError("Tài khoản đã bị tạm khóa hoặc xóa", 403),
    new ApiError(missingAccount, 401),
    new ApiError(missingAccount, 500),
    new ApiError(missingAccount, 0, true),
    new ApiError(missingAccount, 404, true),
    new Error(missingAccount),
    null,
  ]) {
    assert.equal(needsGoogleRegistration("google", error), false);
  }
});
