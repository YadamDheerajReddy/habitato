import type { Place } from "@/features/community/places";
import type { Priority } from "@/lib/domain";

/** What the report form knows about a place. The sticker's secret stays on the server. */
export type ReportPlace = Pick<Place, "id" | "name" | "kind" | "label" | "blockId" | "floor">;
export type ReportCategory = { id: string; key: string; name: string; icon: string; default_priority: Priority; is_sensitive: boolean };
export type Contact = { name: string; phone: string };
