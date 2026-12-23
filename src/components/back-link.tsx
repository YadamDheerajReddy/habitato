import Link from "next/link";
import { ChevronLeft } from "lucide-react";

export function BackLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-1 justify-self-start font-semibold text-ring underline-offset-4 hover:underline print:hidden">
      <ChevronLeft aria-hidden="true" className="size-4" />{children}
    </Link>
  );
}
