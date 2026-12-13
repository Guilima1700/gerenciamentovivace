import { z } from "zod";
import { zones } from "./catalog";
export const emailField = z.email().max(254);
export const signIn = z.object({
  email: emailField,
  password: z.string().min(1).max(1024),
});
export const newPassword = z.string().min(12).max(128);
export const settings = z.object({
  name: z.string().trim().min(2).max(100),
  timezone: z.enum(zones),
  version: z.coerce.number().int().positive(),
  request: z.uuid(),
});
