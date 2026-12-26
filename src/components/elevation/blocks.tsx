import { Building } from "./building";

export type BlockShape = { name: string; floors: number; columns: number };

/** The buildings with every window dark, while a community is being set up. */
export function Blocks({ blocks, label }: { blocks: BlockShape[]; label: string }) {
  const tallest = Math.max(1, ...blocks.map((block) => block.floors));
  return (
    <div role="img" aria-label={label} className="flex items-end gap-3 overflow-x-auto rounded-md border bg-card px-4 pt-6">
      {blocks.map((block, index) => (
        <figure key={index} className="shrink-0 text-center">
          <Building floors={block.floors} columns={block.columns} tallest={tallest} />
          <figcaption className="max-w-24 truncate border-t py-2 text-sm">{block.name || "\u00a0"}</figcaption>
        </figure>
      ))}
    </div>
  );
}
