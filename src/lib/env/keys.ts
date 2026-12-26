import { createECDH } from "node:crypto";

/** True when the two push keys were made together. A mixed pair builds fine, and then every push is refused. */
export function keysMatch(publicKey: string, privateKey: string): boolean {
  try {
    const pair = createECDH("prime256v1");
    pair.setPrivateKey(Buffer.from(privateKey, "base64url"));
    return pair.getPublicKey("base64url") === publicKey;
  } catch {
    return false;
  }
}
