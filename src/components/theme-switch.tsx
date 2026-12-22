"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { THEME_COOKIE, THEMES, type Theme } from "@/lib/theme";

function applyTheme(theme: Theme) {
  document.documentElement.classList.remove("light", "dark");
  if (theme !== "system") document.documentElement.classList.add(theme);
  // The server reads this cookie, so the right theme is there from the first paint.
  document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=31536000; samesite=lax`;
}

export function ThemeSwitch({ initial }: { initial: Theme }) {
  const [theme, setTheme] = useState(initial);
  return (
    <div role="group" aria-label={t("theme.label")} className="flex flex-wrap gap-2">
      {THEMES.map((option) => (
        <Button
          key={option}
          variant={theme === option ? "default" : "outline"}
          aria-pressed={theme === option}
          onClick={() => {
            setTheme(option);
            applyTheme(option);
          }}
        >
          {t(`theme.${option}`)}
        </Button>
      ))}
    </div>
  );
}
