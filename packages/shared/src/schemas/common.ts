import { z } from "zod";

export const HealthStatusSchema = z.object({
  status: z.enum(["healthy", "degraded"]),
  database: z.string(),
  version: z.string(),
  timestamp: z.string(),
});

export type HealthStatus = z.infer<typeof HealthStatusSchema>;

export const AuthTokensSchema = z.object({
  access: z.string().min(1),
  refresh: z.string().min(1),
});

export type AuthTokens = z.infer<typeof AuthTokensSchema>;

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  first_name: z.string().optional().default(""),
  last_name: z.string().optional().default(""),
});

export type User = z.infer<typeof UserSchema>;

export const ApiErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    details: z.unknown().nullable().optional(),
  }),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
