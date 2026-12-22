import Link from "next/link";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

export default function NotFound() {
  return (
    <main className="px-4">
      <Message
        heading="h1"
        title={t("states.notFoundTitle")}
        body={t("states.notFoundBody")}
        action={
          <Button asChild>
            <Link href="/">{t("states.goHome")}</Link>
          </Button>
        }
      />
    </main>
  );
}
