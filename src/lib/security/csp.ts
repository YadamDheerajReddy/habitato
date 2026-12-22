type CspInput = { nonce: string; supabaseUrl: string; appUrl: string; isDev: boolean };

export function buildCsp({ nonce, supabaseUrl, appUrl, isDev }: CspInput): string {
  const supabase = new URL(supabaseUrl).origin;
  const realtime = supabase.replace(/^http/, "ws");
  const rules = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    // Dialogs and motion set inline styles, which nonces cannot cover. Scripts stay strict.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' blob: data: ${supabase}`,
    "font-src 'self'",
    `connect-src 'self' ${supabase} ${realtime}${isDev ? " ws:" : ""}`,
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ];
  if (appUrl.startsWith("https://")) rules.push("upgrade-insecure-requests");
  return rules.join("; ");
}
