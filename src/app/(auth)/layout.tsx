import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { t } from "@/lib/i18n";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="mx-auto min-h-dvh max-w-xl px-4 pb-16">
      <header className="flex h-20 items-center">
        <Link href="/" className="flex min-h-11 items-center rounded-md">
          <Logo className="text-xl" />
          <span className="sr-only">, {t("states.goHome")}</span>
        </Link>
      </header>
      <main>{children}</main>
    </div>
  );
}
