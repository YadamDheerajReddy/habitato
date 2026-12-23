/** What people type: any spaces, dashes or small letters. What the database wants: 12 plain characters. */
export const cleanCode = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 40);

/** "ABCDEFGHJKLM" becomes "ABCD-EFGH-JKLM", which is easier to read out. */
export const showCode = (code: string) => cleanCode(code).replace(/(.{4})(?=.)/g, "$1-");

export const joinLink = (origin: string, code: string) => `${origin}/join?code=${showCode(code)}`;
