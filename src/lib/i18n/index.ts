import en from "@/messages/en.json";
import { createTranslate } from "./translate";

export type { MessageKey, Translate } from "./translate";

/** English only for now. Hindi and Telugu arrive in Phase 11. */
export const t = createTranslate(en);
