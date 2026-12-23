"use client";

import { useState, useTransition } from "react";
import { Check, Choice, Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { rolesFor, type MemberRole, type ResidencyType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { createInvite } from "../actions";
import { describe, mayManage } from "../people";
import { InviteShare } from "./invite-share";
import type { PeopleProps } from "./people-screen";
import { UnitPicker } from "./unit-picker";

/** Invite one person. The answer is a link that works once, for 14 days. */
export function InviteForm({ community, viewer, members, units, work, today, onOpenMember }: PeopleProps & { onOpenMember: (id: string) => void }) {
  const type = community.type;
  const [role, setRole] = useState<MemberRole>("resident");
  const [name, setName] = useState("");
  const [unit, setUnit] = useState("");
  const [residency, setResidency] = useState<ResidencyType | undefined>(type === "hostel" ? "student" : undefined);
  const [livesHere, setLivesHere] = useState(true);
  const [ends, setEnds] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string>();
  const [code, setCode] = useState<string>();
  const [pending, start] = useTransition();

  const roles = rolesFor(type).filter((item) => mayManage(viewer.role, item));
  const resident = role === "resident";
  const unitWord = t(`words.${type}.unit`);
  const place = units.find((item) => item.id === unit);
  const placeName = place ? `${place.block} ${place.name}` : null;
  const there = resident && unit ? members.filter((member) => member.unitId === unit && member.status === "active") : [];
  const badDate = !!ends && ends < today;

  if (code) {
    return (
      <>
        <DialogHeader>
          <DialogTitle>{t("invite.ready", { name })}</DialogTitle>
          <DialogDescription className="text-base">{t("invite.readyBody")}</DialogDescription>
        </DialogHeader>
        <InviteShare code={code} community={community.name} type={type} name={name.trim()} place={resident ? placeName : null} />
        <Button variant="ghost" onClick={() => { setCode(undefined); setName(""); setUnit(""); setEnds(""); setPicked([]); setTried(false); }}>{t("invite.another")}</Button>
      </>
    );
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    setTried(true);
    setProblem(undefined);
    if (!name.trim() || badDate || (resident && (!unit || !residency))) return;
    start(async () => {
      const result = await createInvite({
        community: community.id, role, name, autoApprove: true,
        unit: resident ? unit : null,
        residency: resident ? residency : null,
        livesHere: !resident || residency !== "owner" || livesHere,
        stayEndsOn: resident && residency !== "owner" && ends ? ends : null,
        categories: role === "staff" ? picked : [],
      });
      if (result.ok) setCode(result.data.code);
      else setProblem(failureText(result));
    });
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t("people.addOne")}</DialogTitle>
        <DialogDescription className="sr-only">{t("invite.intro")}</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate className="grid gap-4">
        {roles.length > 1 && (
          <Field label={t("people.role")}>
            {(control) => (
              <NativeSelect {...control} value={role} onChange={(event) => setRole(event.target.value as MemberRole)}>
                {roles.map((item) => <option key={item} value={item}>{t(`role.${type}.${item}`)}</option>)}
              </NativeSelect>
            )}
          </Field>
        )}
        <Field label={t("invite.name")} error={tried && !name.trim() ? t("invite.nameError") : undefined}>
          {(control) => <Input {...control} value={name} maxLength={80} autoComplete="off" onChange={(event) => setName(event.target.value)} />}
        </Field>
        {resident && (
          <>
            <UnitPicker units={units} type={type} value={unit} onChange={setUnit} error={tried && !unit ? t("form.chooseUnit", { unit: unitWord }) : undefined} />
            {there.length > 0 && (
              <div className="grid gap-2 rounded-md bg-status-active-bg px-3 py-2 text-status-active">
                <p>{t("invite.occupied", { place: placeName ?? "", people: there.map((member) => `${member.name} (${describe(type, member.role, member.residency).toLowerCase()})`).join(", ") })}</p>
                <div className="flex flex-wrap gap-2">
                  {there.filter((member) => mayManage(viewer.role, member.role)).map((member) => (
                    <Button key={member.id} type="button" variant="outline" className="h-auto min-h-11 whitespace-normal text-foreground" onClick={() => onOpenMember(member.id)}>{t("invite.moveOutFirst", { name: member.name })}</Button>
                  ))}
                </div>
                <p className="text-sm">{t("invite.keepBoth")}</p>
              </div>
            )}
            {type === "gated_community" && (
              <Choice legend={t("invite.type")} name="residency" value={residency} onChange={setResidency} error={tried && !residency ? t("form.chooseOne") : undefined}
                options={[{ value: "owner", label: t("residency.owner") }, { value: "tenant", label: t("residency.tenant") }]} />
            )}
            {residency === "owner" && <Check label={t("people.livesHere")} hint={t("people.livesHereHint")} checked={livesHere} onChange={(event) => setLivesHere(event.target.checked)} />}
            {residency && residency !== "owner" && (
              <Field label={t(`words.${type}.ends`)} hint={t("invite.endsHint")} error={badDate ? t("invite.endsError") : undefined}>
                {(control) => <Input {...control} type="date" min={today} value={ends} onChange={(event) => setEnds(event.target.value)} />}
              </Field>
            )}
          </>
        )}
        {role === "staff" && <WorkPicker work={work} picked={picked} onChange={setPicked} hint={t("invite.workHint")} />}
        <FormError>{problem}</FormError>
        <Button type="submit" size="lg" disabled={pending}>{t(pending ? "form.sending" : "invite.make")}</Button>
      </form>
    </>
  );
}

export function WorkPicker({ work, picked, onChange, hint }: { work: { id: string; name: string }[]; picked: string[]; onChange: (ids: string[]) => void; hint?: string }) {
  return (
    <fieldset>
      <legend className="font-semibold">{t("people.work")}</legend>
      {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      <div className="mt-1 grid gap-x-4 sm:grid-cols-2">
        {work.map((item) => (
          <Check key={item.id} label={item.name} checked={picked.includes(item.id)}
            onChange={(event) => onChange(event.target.checked ? [...picked, item.id] : picked.filter((id) => id !== item.id))} />
        ))}
      </div>
    </fieldset>
  );
}
