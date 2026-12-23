import { z } from "zod";
import { t } from "@/lib/i18n";

export const signInSchema = z.object({
  email: z.email(t("login.emailError")).max(254),
  password: z.string().min(1, t("login.passwordMissing")).max(200),
});
export const signUpSchema = z.object({
  name: z.string().trim().min(1, t("login.nameError")).max(80, t("login.nameError")),
  email: z.email(t("login.emailError")).max(254),
  password: z.string().min(8, t("login.passwordShort")).max(72, t("login.passwordLong")),
});
