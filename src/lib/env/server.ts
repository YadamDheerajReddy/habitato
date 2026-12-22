import "server-only";
import { parseSettings, serverSchema } from "./schema";

export const serverEnv = parseSettings(serverSchema, process.env);
