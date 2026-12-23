"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Check, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { updateMember } from "@/features/members/actions";
import type { CommunityType, MemberRole } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { changeContacts } from "../actions";
import { contactSchema } from "../schema";
import { useSave } from "./use-save";

type Person = { id: string; name: string; role: MemberRole; handler: boolean };
type Contact = { name: string; phone: string };

export function SafeDeskEditor({ community, type, team, contacts }: { community: string; type: CommunityType; team: Person[]; contacts: Contact[] }) {
  const { pending, problem, save } = useSave();
  const handlers = team.filter((person) => person.handler).length;
  return (
    <div className="grid gap-10">
      <section className="grid gap-3" aria-labelledby="handlers">
        <h2 id="handlers" className="type-section">{t("safe.handlers")}</h2>
        <p className="max-w-prose">{t("safe.handlersBody")}</p>
        {handlers < 2 && <p role="status" className="max-w-prose rounded-md bg-status-active-bg px-3 py-2 text-status-active">{t(handlers === 0 ? "safe.none" : "safe.one")}</p>}
        <ul className="divide-y rounded-md border bg-card px-4">
          {team.map((person) => (
            <li key={person.id}>
              <Check label={person.name} hint={t(`role.${type}.${person.role}`)} checked={person.handler} disabled={pending}
                onChange={(event) => { const on = event.target.checked; save(() => updateMember({ member: person.id, changes: { handles_sensitive: on } })); }} />
            </li>
          ))}
        </ul>
        <FormError>{problem}</FormError>
      </section>
      <Contacts key={JSON.stringify(contacts)} community={community} contacts={contacts} />
    </div>
  );
}

function Contacts({ community, contacts }: { community: string; contacts: Contact[] }) {
  const [rows, setRows] = useState(() => contacts.map((contact, key) => ({ ...contact, key })));
  const [tried, setTried] = useState(false);
  const { pending, problem, save } = useSave();
  const set = (key: number, change: Partial<Contact>) => setRows(rows.map((row) => (row.key === key ? { ...row, ...change } : row)));
  return (
    <section className="grid gap-3" aria-labelledby="contacts">
      <h2 id="contacts" className="type-section">{t("safe.contacts")}</h2>
      <p className="max-w-prose">{t("safe.contactsBody")}</p>
      <form className="grid gap-4" noValidate onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (rows.every((row) => contactSchema.safeParse(row).success)) save(() => changeContacts({ community, contacts: rows.map(({ name, phone }) => ({ name, phone })) }));
      }}>
        {rows.map((row) => (
          <div key={row.key} className="grid gap-3 rounded-md border bg-card p-4 sm:grid-cols-[2fr_1fr_auto] sm:items-start">
            <Field label={t("safe.contactName")} error={tried && !contactSchema.shape.name.safeParse(row.name).success ? t("places.nameError") : undefined}>
              {(control) => <Input {...control} value={row.name} maxLength={80} onChange={(event) => set(row.key, { name: event.target.value })} />}
            </Field>
            <Field label={t("safe.phone")} error={tried && !contactSchema.shape.phone.safeParse(row.phone).success ? t("safe.phoneError") : undefined}>
              {(control) => <Input {...control} type="tel" value={row.phone} maxLength={20} onChange={(event) => set(row.key, { phone: event.target.value })} />}
            </Field>
            <Button type="button" size="icon" variant="ghost" className="sm:mt-5" aria-label={t("safe.removeContact", { name: row.name })} onClick={() => setRows(rows.filter((item) => item.key !== row.key))}><Trash2 aria-hidden="true" /></Button>
          </div>
        ))}
        <FormError>{problem}</FormError>
        <div className="flex flex-wrap gap-2">
          {rows.length < 10 && <Button type="button" variant="outline" onClick={() => setRows([...rows, { name: "", phone: "", key: Math.max(-1, ...rows.map((row) => row.key)) + 1 }])}><Plus aria-hidden="true" />{t("safe.addContact")}</Button>}
          {(rows.length > 0 || contacts.length > 0) && <Button type="submit" disabled={pending}>{t(pending ? "form.sending" : "form.save")}</Button>}
        </div>
      </form>
    </section>
  );
}
