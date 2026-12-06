import { ApiError } from "../../services/api/client";

export type SignInMethod = "password" | "google";

/** Only the Google account lookup may offer signup. A missing API route,
 * failed session bootstrap, or interrupted request must remain an error.
 * The current API exposes this case through its specific 404 message.
 */
export function needsGoogleRegistration(
  method: SignInMethod,
  error: unknown,
): boolean {
  return (
    method === "google" &&
    error instanceof ApiError &&
    error.status === 404 &&
    !error.unknownOutcome &&
    error.message.startsWith("Email Google này chưa có tài khoản SCANMS.")
  );
}
