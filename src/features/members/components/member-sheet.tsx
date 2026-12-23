"use client";

import { useState, useTransition } from "react";
import { toast } from "sonner";
import { Check, Field, FormError } from "@/components/form/field";
import { Person } from "@/components/person";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { rolesFor, type MemberRole, type ResidencyType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText, type Result } from "@/lib/result";
import { endMembership, updateMember } from "../actions";
import { describe, mayManage, stayText, type Member } from "../people";
import type { MemberChanges } from "../schema";
import { WorkPicker } from "./invite-form";
import type { PeopleProps } from "./people-screen";
import { UnitPicker } from "./unit-picker";

/** One person's details. Moving out lives here and never in the list (document 03, "People"). */
export function MemberSheet({ member, community, viewer, members, units, work, today, onClose }: PeopleProps & { member: Member; onClose: () => void }) {
  const type = community.type;
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const [ending, setEnding] = useState(false);
  // Some open jobs are hidden from this viewer. The database still asks for someone to take them.
  const [needsHeir, setNeedsHeir] = useState(member.openJobs > 0);
  const here = member.status === "active" || member.status === "suspended";
  const may = here && mayManage(viewer.role, member.role);
  const admin = may && viewer.role === "admin";

  const run = (work: () => Promise<Result>, message: string, close = false) =>
    start(async () => {
      setProblem(undefined);
      const result = await work();
      if (!result.ok && result.code === "HAS_OPEN_JOBS") setNeedsHeir(true);
      if (!result.ok) return setProblem(result.code === "HAS_OPEN_JOBS" ? t("people.hasJobs", { name: member.name }) : failureText(result));
      toast.success(message);
      if (close) onClose();
    });
  const change = (changes: MemberChanges, message = t("form.saved")) => run(() => updateMember({ member: member.id, changes }), message);

  return (
    <Sheet open onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full! max-w-md! overflow-y-auto text-base">
        <SheetHeader className="pr-16">
          <SheetTitle className="sr-only">{member.name}</SheetTitle>
          <Person name={member.name} role={member.role} communityType={type} photoUrl={member.photo} />
          <SheetDescription className="mt-2 text-base">
            {[member.role === "resident" ? describe(type, member.role, member.residency) : null, member.place, member.stayEndsOn && here ? stayText(member.stayEndsOn, today) : null].filter(Boolean).join(". ")}
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-6 px-4 pb-8">
          <FormError>{problem}</FormError>
          {member.status === "left" && <p>{t("people.leftBody", { name: member.name })}</p>}
          {here && !may && <p>{t("people.adminOnly")}</p>}

          {may && !ending && member.role === "resident" && (
            <>
              {member.residency !== "owner" && <StayForm key={member.stayEndsOn} member={member} today={today} label={t(`words.${type}.ends`)} pending={pending} onSave={(date) => change({ stay_ends_on: date })} />}
              {member.residency === "owner" && (
                <Check label={t("people.livesHere")} hint={t("people.livesHereHint")} checked={member.livesHere} disabled={pending} onChange={(event) => change({ lives_here: event.target.checked })} />
              )}
            </>
          )}
          {admin && !ending && member.role === "staff" && <WorkForm key={member.work.join()} member={member} work={work} pending={pending} onSave={(ids) => change({ category_ids: ids })} />}
          {admin && !ending && <RoleForm key={member.role} member={member} units={units} type={type} pending={pending} onSave={(changes) => change(changes)} />}

          {may && !ending && (
            <div className="grid gap-3 border-t pt-6">
              <div>
                <Button variant="outline" disabled={pending} onClick={() => change({ status: member.status === "active" ? "suspended" : "active" })}>
                  {t(member.status === "active" ? "people.suspend" : "people.resume")}
                </Button>
                <p className="mt-1 text-sm text-muted-foreground">{t(member.status === "active" ? "people.suspendHint" : "people.resumeHint")}</p>
              </div>
              <Button variant="ghost" className="justify-self-start text-late hover:text-late" onClick={() => { setProblem(undefined); setEnding(true); }}>
                {t(member.role === "resident" ? "people.moveOut" : "people.endRole")}
              </Button>
            </div>
          )}

          {may && ending && (
            <EndForm member={member} jobs={needsHeir} pending={pending} onCancel={() => { setProblem(undefined); setEnding(false); }}
              heirs={members.filter((other) => other.id !== member.id && other.status === "active" && other.role !== "resident" && other.role !== "guard").map((other) => ({ id: other.id, name: `${other.name} (${t(`role.${type}.${other.role}`)})` }))}
              onEnd={(reason, handOverTo) => run(() => endMembership({ member: member.id, reason, handOverTo }), t("people.ended", { name: member.name }), true)} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function StayForm({ member, today, label, pending, onSave }: { member: Member; today: string; label: string; pending: boolean; onSave: (date: string | null) => void }) {
  const [date, setDate] = useState(member.stayEndsOn ?? "");
  const past = !!date && date < today;
  return (
    <form className="grid gap-2" onSubmit={(event) => { event.preventDefault(); if (!past) onSave(date || null); }}>
      <Field label={label} hint={t("people.stayHint")} error={past && date !== member.stayEndsOn ? t("invite.endsError") : undefined}>
        {(control) => <Input {...control} type="date" value={date} onChange={(event) => setDate(event.target.value)} />}
      </Field>
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending || past || date === (member.stayEndsOn ?? "")}>{t(member.stayEndsOn ? "people.extend" : "form.save")}</Button>
    </form>
  );
}

function WorkForm({ member, work, pending, onSave }: { member: Member; work: { id: string; name: string }[]; pending: boolean; onSave: (ids: string[]) => void }) {
  const [picked, setPicked] = useState(member.work);
  return (
    <div className="grid gap-2">
      <WorkPicker work={work} picked={picked} onChange={setPicked} />
      <Button variant="outline" className="justify-self-start" disabled={pending} onClick={() => onSave(picked)}>{t("form.save")}</Button>
    </div>
  );
}

type RoleProps = Pick<PeopleProps, "units"> & { member: Member; type: PeopleProps["community"]["type"]; pending: boolean; onSave: (changes: MemberChanges) => void };

function RoleForm({ member, units, type, pending, onSave }: RoleProps) {
  const [role, setRole] = useState<MemberRole>(member.role);
  const [unit, setUnit] = useState(member.unitId ?? "");
  const [residency, setResidency] = useState<ResidencyType | "">(member.residency ?? (type === "hostel" ? "student" : ""));
  const [tried, setTried] = useState(false);
  const needsHome = role === "resident" && role !== member.role;
  return (
    <form className="grid gap-3" onSubmit={(event) => {
      event.preventDefault();
      setTried(true);
      if (needsHome && (!unit || !residency)) return;
      onSave(needsHome && residency ? { role, location_id: unit, residency } : { role });
    }}>
      <Field label={t("people.role")}>
        {(control) => (
          <NativeSelect {...control} value={role} onChange={(event) => setRole(event.target.value as MemberRole)}>
            {rolesFor(type).map((item) => <option key={item} value={item}>{t(`role.${type}.${item}`)}</option>)}
          </NativeSelect>
        )}
      </Field>
      {needsHome && (
        <>
          <UnitPicker units={units} type={type} value={unit} onChange={setUnit} error={tried && !unit ? t("form.chooseUnit", { unit: t(`words.${type}.unit`) }) : undefined} />
          {type === "gated_community" && (
            <Field label={t("invite.type")} error={tried && !residency ? t("form.chooseOne") : undefined}>
              {(control) => (
                <NativeSelect {...control} value={residency} onChange={(event) => setResidency(event.target.value as ResidencyType)}>
                  <option value="" disabled>{t("form.choose")}</option>
                  <option value="owner">{t("residency.owner")}</option>
                  <option value="tenant">{t("residency.tenant")}</option>
                </NativeSelect>
              )}
            </Field>
          )}
        </>
      )}
      <Button type="submit" variant="outline" className="justify-self-start" disabled={pending || role === member.role}>{t("people.changeRole")}</Button>
    </form>
  );
}

type EndProps = { member: Member; jobs: boolean; heirs: { id: string; name: string }[]; pending: boolean; onCancel: () => void; onEnd: (reason: string, handOverTo: string | null) => void };

/** Says exactly what will happen, before it does. */
function EndForm({ member, jobs, heirs, pending, onCancel, onEnd }: EndProps) {
  const resident = member.role === "resident";
  const [reason, setReason] = useState(t(resident ? "people.movedOutReason" : "people.endedReason"));
  const [heir, setHeir] = useState("");
  const [tried, setTried] = useState(false);
  return (
    <form className="grid gap-4" onSubmit={(event) => {
      event.preventDefault();
      setTried(true);
      if (reason.trim() && (!jobs || heir)) onEnd(reason, heir || null);
    }}>
      <h2 className="type-section">{t(resident ? "people.moveOutTitle" : "people.endRoleTitle", { name: member.name })}</h2>
      <p>{t("people.endBody", { name: member.name })}</p>
      {jobs && (
        <Field label={t("people.handOver")} hint={member.openJobs <= 1 ? t("people.handOverOne") : t("people.handOverMany", { n: member.openJobs })} error={tried && !heir ? t("form.chooseOne") : undefined}>
          {(control) => (
            <NativeSelect {...control} value={heir} onChange={(event) => setHeir(event.target.value)}>
              <option value="" disabled>{t("form.choose")}</option>
              {heirs.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </NativeSelect>
          )}
        </Field>
      )}
      <Field label={t("reason.label")} hint={t("people.endReasonHint")} error={tried && !reason.trim() ? t("people.reasonMissing") : undefined}>
        {(control) => <Input {...control} value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} />}
      </Field>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="destructive" disabled={pending}>{t(pending ? "form.sending" : resident ? "people.moveOut" : "people.endRole")}</Button>
        <Button type="button" variant="outline" onClick={onCancel}>{t("reason.cancel")}</Button>
      </div>
    </form>
  );
}
