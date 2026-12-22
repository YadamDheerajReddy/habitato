"use client";

import ErrorPage from "./error";
import "./globals.css";

/** Used only when the root layout itself fails. */
export default function GlobalError(props: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <ErrorPage {...props} />
      </body>
    </html>
  );
}
