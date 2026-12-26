import { t } from "@/lib/i18n";

/** On iPhone and iPad, pushes work only from the Home Screen. */
export function InstallSteps() {
  return (
    <div className="grid gap-2">
      <p>{t("push.installWhy")}</p>
      <ol className="grid list-decimal gap-1 pl-6">
        <li>{t("push.install1")}</li>
        <li>{t("push.install2")}</li>
        <li>{t("push.install3")}</li>
      </ol>
    </div>
  );
}
