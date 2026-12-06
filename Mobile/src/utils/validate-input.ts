import type { z } from "zod";
import { messageOf } from "../components/error-message";
/** Local form failures are actionable; response-contract failures remain a separate UI message. */
export function validateInput<T>(
  schema: z.ZodType<T>,
  input: unknown,
  fields?: readonly { key: string; label: string }[],
): T {
  const result = schema.safeParse(input);
  if (!result.success)
    throw new Error(
      result.error.issues
        .map((issue) => {
          if (!fields) return `${issue.path.join(".")}: ${issue.message}`;
          const label = fields.find(field => field.key === issue.path[0])?.label;
          const message = messageOf(issue.message);
          return label ? `${label}: ${message}` : message;
        })
        .join("\n"),
    );
  return result.data;
}
