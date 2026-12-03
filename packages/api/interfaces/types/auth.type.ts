import { z } from "zod";

export const PasswordSchema = z
  .string({ error: "auth.validation.passwordRequired" })
  .min(1, { error: "auth.validation.passwordRequired" })
  .min(8, { error: "auth.validation.passwordTooShort" })
  .refine(password => password.trim().length >= 8, {
    error: "auth.validation.passwordTooShort",
  })
  .max(1024, { error: "auth.validation.passwordTooLong" })
  .regex(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s])/, {
    error: "auth.validation.passwordStrength",
  });

export const AccountSchema = z
  .string({ error: "auth.validation.accountRequired" })
  .min(1, { error: "auth.validation.accountRequired" })
  .refine(
    account =>
      z.email().safeParse(account).success ||
      (/^[\p{L}\p{N}]+$/u.test(account) &&
        /[a-zA-Z]/.test(account) &&
        /\d/.test(account)),
    { error: "auth.validation.accountFormat" }
  );

export const AuthCodeSchema = z
  .string({ error: "validation.authCode" })
  .regex(/^\d{6}$/, { error: "validation.authCode" });

export const PKCECodeVerifierSchema = z
  .string()
  .regex(/^[A-Za-z0-9._~\-]{43,128}$/, {
    error: "auth.validation.oauthCodeInvalid",
  });
