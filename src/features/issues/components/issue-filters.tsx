"use client";

import { useState, useTransition } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Field } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { t } from "@/lib/i18n";
import { ISSUE_STATES, type Filters, type IssueState } from "../schema";

type Option = { id: string; name: string };

/** Changing a filter changes the address, and the server answers with the new list. */
export function IssueFilters({ filters, blocks, categories }: { filters: Filters; blocks: Option[]; categories: Option[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const [search, setSearch] = useState(filters.q);
  const [pending, start] = useTransition();
  const go = (change: Partial<Filters>) => {
    const next = { ...filters, q: search, ...change };
    const query = new URLSearchParams();
    if (next.q.trim()) query.set("q", next.q.trim());
    if (next.state !== "open") query.set("state", next.state);
    if (next.block) query.set("block", next.block);
    if (next.category) query.set("category", next.category);
    start(() => router.replace(query.size ? `${pathname}?${query}` : pathname, { scroll: false }));
  };
  return (
    <form role="search" aria-busy={pending} className="grid grid-cols-2 gap-3 lg:grid-cols-[2fr_1fr_1fr_1fr]" onSubmit={(event) => { event.preventDefault(); go({}); }}>
      <Field label={t("issues.search")} className="col-span-2 lg:col-span-1">
        {(control) => (
          <span className="flex gap-2">
            <Input {...control} type="search" value={search} maxLength={100} enterKeyHint="search" onChange={(event) => setSearch(event.target.value)} />
            <Button type="submit" size="icon" variant="outline" aria-label={t("issues.searchNow")}><Search aria-hidden="true" /></Button>
          </span>
        )}
      </Field>
      <Field label={t("issues.status")} className="col-span-2 sm:col-span-1">
        {(control) => (
          <NativeSelect {...control} value={filters.state} onChange={(event) => go({ state: event.target.value as IssueState })}>
            {ISSUE_STATES.map((state) => <option key={state} value={state}>{t(`issues.state.${state}`)}</option>)}
          </NativeSelect>
        )}
      </Field>
      <Field label={t("words.block")}>
        {(control) => (
          <NativeSelect {...control} value={filters.block ?? ""} onChange={(event) => go({ block: event.target.value || undefined })}>
            <option value="">{t("people.allBlocks")}</option>
            {blocks.map((block) => <option key={block.id} value={block.id}>{block.name}</option>)}
          </NativeSelect>
        )}
      </Field>
      <Field label={t("report.category")}>
        {(control) => (
          <NativeSelect {...control} value={filters.category ?? ""} onChange={(event) => go({ category: event.target.value || undefined })}>
            <option value="">{t("issues.allCategories")}</option>
            {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
          </NativeSelect>
        )}
      </Field>
    </form>
  );
}
