import type { Metadata, Viewport } from "next";
import {
  Bricolage_Grotesque,
  Hanken_Grotesk,
  JetBrains_Mono,
  Noto_Sans_Devanagari,
  Noto_Sans_Telugu,
} from "next/font/google";
import { cookies } from "next/headers";
import { cn } from "cn";
import { OfflineLabel } from "@/components/states/offline-label";
import { publicEnv } from "@/lib/env/public";
import { t } from "@/lib/i18n";
import { readTheme, THEME_COOKIE } from "@/lib/theme";
import "./globals.css";

const bricolage = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const hanken = Hanken_Grotesk({ subsets: ["latin"], variable: "--font-hanken" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", preload: false });
// Browsers fetch these two only when a page contains Hindi or Telugu.
const devanagari = Noto_Sans_Devanagari({
  subsets: ["devanagari"],
  variable: "--font-devanagari",
  preload: false,
});
const telugu = Noto_Sans_Telugu({ subsets: ["telugu"], variable: "--font-telugu", preload: false });

export const metadata: Metadata = {
  metadataBase: new URL(publicEnv.NEXT_PUBLIC_APP_URL),
  title: { default: t("app.name"), template: `%s · ${t("app.name")}` },
  description: t("app.description"),
};

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F4F7F6" },
    { media: "(prefers-color-scheme: dark)", color: "#0B1C1F" },
  ],
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const theme = readTheme((await cookies()).get(THEME_COOKIE)?.value);
  return (
    <html
      lang="en"
      className={cn(
        bricolage.variable,
        hanken.variable,
        jetbrains.variable,
        devanagari.variable,
        telugu.variable,
        "antialiased",
        theme !== "system" && theme,
      )}
    >
      <body>
        {children}
        <OfflineLabel />
      </body>
    </html>
  );
}
