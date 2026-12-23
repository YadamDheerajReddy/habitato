"use client";

import { useState } from "react";
import { Check, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { PRIORITIES, type Priority } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { changeCategory } from "../actions";
import { CATEGORY_ICONS, CategoryIcon } from "../icons";
import type { Category } from "../queries";
import { useSave } from "./use-save";

type Person = { id: string; name: string };

export function CategoriesEditor({ categories, team }: { categories: Category[]; team: Person[] }) {
  const [openId, setOpenId] = useState<string>();
  const open = categories.find((category) => category.id === openId);
  return (
    <div className="grid gap-4">
      <p className="max-w-prose text-muted-foreground">{t("categories.intro")}</p>
      <ul className="divide-y rounded-md border bg-card">
        {categories.map((category) => (
          <li key={category.id}>
            <button type="button" onClick={() => setOpenId(category.id)} className="flex min-h-16 w-full items-center gap-4 px-4 py-2 text-left hover:bg-subtle">
              <CategoryIcon name={category.icon} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{category.name}</span>
                <span className="block text-sm text-muted-foreground">
                  {[t(`priority.${category.default_priority}`), category.is_sensitive ? t("categories.private") : team.find((person) => person.id === category.default_assignee_id)?.name ?? t("categories.nobody")].join(". ")}
                </span>
              </span>
              {!category.is_active && <span className="rounded-full bg-status-neutral-bg px-3 py-1 text-sm font-semibold text-status-neutral">{t("categories.off")}</span>}
            </button>
          </li>
        ))}
      </ul>
      <Dialog open={!!open} onOpenChange={(next) => !next && setOpenId(undefined)}>
        <DialogContent aria-describedby={undefined}>{open && <Edit category={open} team={team} onDone={() => setOpenId(undefined)} />}</DialogContent>
      </Dialog>
    </div>
  );
}

function Edit({ category, team, onDone }: { category: Category; team: Person[]; onDone: () => void }) {
  const [name, setName] = useState(category.name);
  const [icon, setIcon] = useState(category.icon);
  const [priority, setPriority] = useState<Priority>(category.default_priority);
  const [assignee, setAssignee] = useState(category.default_assignee_id ?? "");
  const [active, setActive] = useState(category.is_active);
  const { pending, problem, save } = useSave();
  return (
    <>
      <DialogHeader><DialogTitle>{category.name}</DialogTitle></DialogHeader>
      <form className="grid gap-4" onSubmit={(event) => {
        event.preventDefault();
        if (name.trim()) save(() => changeCategory({ category: category.id, name, icon, priority, assignee: assignee || null, active }), onDone);
      }}>
        <Field label={t("places.name")} error={name.trim() ? undefined : t("places.nameError")}>
          {(control) => <Input {...control} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />}
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-medium">{t("categories.icon")}</legend>
          <div className="flex flex-wrap gap-2">
            {CATEGORY_ICONS.map((item) => (
              <label key={item} className="flex size-11 cursor-pointer items-center justify-center rounded-md border has-checked:border-primary has-checked:bg-subtle has-checked:ring-1 has-checked:ring-primary has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring">
                <input type="radio" name="icon" value={item} checked={icon === item} onChange={() => setIcon(item)} className="sr-only" aria-label={item.replaceAll("-", " ").replace(/ \d$/, "")} />
                <CategoryIcon name={item} />
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={t("categories.priority")} hint={t("categories.newOnly")}>
          {(control) => (
            <NativeSelect {...control} value={priority} onChange={(event) => setPriority(event.target.value as Priority)}>
              {PRIORITIES.map((item) => <option key={item} value={item}>{t(`priority.${item}`)}</option>)}
            </NativeSelect>
          )}
        </Field>
        {category.is_sensitive ? <p className="text-sm text-muted-foreground">{t("categories.conduct")}</p> : (
          <>
            <Field label={t("categories.person")} hint={t("categories.personHint")}>
              {(control) => (
                <NativeSelect {...control} value={assignee} onChange={(event) => setAssignee(event.target.value)}>
                  <option value="">{t("categories.nobody")}</option>
                  {team.map((person) => <option key={person.id} value={person.id}>{person.name}</option>)}
                </NativeSelect>
              )}
            </Field>
            <Check label={t("categories.on")} hint={t("categories.onHint")} checked={active} onChange={(event) => setActive(event.target.checked)} />
          </>
        )}
        <FormError>{problem}</FormError>
        <Button type="submit" disabled={pending}>{t(pending ? "form.sending" : "form.save")}</Button>
      </form>
    </>
  );
}
