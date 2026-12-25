"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { FileSpreadsheet, Printer, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { Field, FormError } from "@/components/form/field";
import { Person } from "@/components/person";
import { Message } from "@/components/states/message";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { rolesFor, type CommunityType, type MemberRole } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { decideRequest, revokeInvite } from "../actions";
import { daysBetween, describe, isLeavingSoon, mayManage, stayText, type Invited, type Member } from "../people";
import { InviteForm } from "./invite-form";
import { MemberSheet } from "./member-sheet";
import type { Unit } from "./unit-picker";

export type Community = { id: string; name: string; slug: string; type: CommunityType };
export type Option = { id: string; name: string };
export type PeopleProps = {
  community: Community; viewer: { role: MemberRole; memberId: string }; members: Member[]; invites: Invited[];
  blocks: Option[]; units: Unit[]; work: Option[]; today: string;
};

const FILTERS = ["everyone", "requests", "invited", "active", "leaving", "suspended", "left"] as const;
type Filter = (typeof FILTERS)[number];

export function PeopleScreen({ openMember, ...props }: PeopleProps & { openMember?: string }) {
  const { community, viewer, members, invites, blocks, work, today } = props;
  const [search, setSearch] = useState("");
  const [block, setBlock] = useState("");
  const [role, setRole] = useState("");
  const [filter, setFilter] = useState<Filter>("everyone");
  const [adding, setAdding] = useState<"choose" | "one" | null>(null);
  const [openId, setOpenId] = useState(openMember);
  const type = community.type;

  const matches = (person: { name: string | null; place: string | null; blockId: string | null; role: MemberRole }) =>
    (!block || person.blockId === block) && (!role || person.role === role) &&
    (!search.trim() || `${person.name ?? ""} ${person.place ?? ""}`.toLowerCase().includes(search.trim().toLowerCase()));

  const requests = members.filter((member) => member.status === "pending" && matches(member));
  const leaving = members.filter((member) => isLeavingSoon(member, today) && matches(member));
  const listed = members.filter((member) => matches(member) && (
    filter === "everyone" ? member.status === "active" || member.status === "suspended"
      : filter === "active" ? member.status === "active"
        : filter === "leaving" ? isLeavingSoon(member, today)
          : member.status === filter));
  const invited = invites.filter((invite) => (filter === "everyone" || filter === "invited") && matches(invite));
  const showRequests = filter === "everyone" || filter === "requests";
  const nothing = listed.length + invited.length + (showRequests ? requests.length : 0) === 0;
  const open = members.find((member) => member.id === openId);
  const filtering = !!(search || block || role || filter !== "everyone");

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="type-title">{t("people.title", { community: community.name })}</h1>
        <Button onClick={() => setAdding("choose")}><UserPlus aria-hidden="true" />{t("people.add")}</Button>
      </div>

      {showRequests && requests.length > 0 && (
        <section aria-labelledby="requests" className="grid gap-3">
          <h2 id="requests" className="type-section">{t("people.requests")}</h2>
          {requests.map((member) => <Request key={member.id} member={member} {...props} />)}
        </section>
      )}

      {filter === "everyone" && leaving.length > 0 && (
        <section aria-labelledby="leaving" className="grid gap-3">
          <h2 id="leaving" className="type-section">{t("people.leaving")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {leaving.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <span>
                  <span className="block font-semibold">{member.name}</span>
                  <span className="text-sm text-muted-foreground">{[member.place, stayText(member.stayEndsOn!, today)].filter(Boolean).join(". ")}</span>
                </span>
                {mayManage(viewer.role, member.role) && <Button variant="outline" onClick={() => setOpenId(member.id)}>{t("people.extendOrMove")}</Button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={t("people.list")} className="grid gap-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Field label={t("people.search")}>{(control) => <Input {...control} type="search" value={search} onChange={(event) => setSearch(event.target.value)} />}</Field>
          <Field label={t("people.status")}>
            {(control) => (
              <NativeSelect {...control} value={filter} onChange={(event) => setFilter(event.target.value as Filter)}>
                {FILTERS.map((item) => <option key={item} value={item}>{t(`people.filter.${item}`)}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Field label={t("words.block")}>
            {(control) => (
              <NativeSelect {...control} value={block} onChange={(event) => setBlock(event.target.value)}>
                <option value="">{t("people.allBlocks")}</option>
                {blocks.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </NativeSelect>
            )}
          </Field>
          <Field label={t("people.role")}>
            {(control) => (
              <NativeSelect {...control} value={role} onChange={(event) => setRole(event.target.value)}>
                <option value="">{t("people.allRoles")}</option>
                {rolesFor(type).map((item) => <option key={item} value={item}>{t(`role.${type}.${item}`)}</option>)}
              </NativeSelect>
            )}
          </Field>
        </div>

        {nothing ? (
          <Message title={t(filtering ? "people.noneMatch" : "people.none")} body={t(filtering ? "people.noneMatchBody" : "people.noneBody")} className="mx-0" />
        ) : (
          <ul className="divide-y rounded-md border bg-card">
            {listed.map((member) => (
              <li key={member.id}>
                <button type="button" onClick={() => setOpenId(member.id)} className="grid w-full gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-subtle sm:grid-cols-[1fr_1fr_12rem] sm:items-center">
                  <Person name={member.name} role={member.role} communityType={type} photoUrl={member.photo} />
                  <span className="text-sm">
                    <span className="block">{[member.role === "resident" ? describe(type, member.role, member.residency) : null, member.place].filter(Boolean).join(", ")}</span>
                    <span className="block text-muted-foreground">{details(member, work, today)}</span>
                  </span>
                  <StatusWord member={member} today={today} />
                </button>
              </li>
            ))}
            {invited.map((invite) => (
              <li key={invite.id} className="grid gap-x-4 gap-y-1 px-4 py-3 sm:grid-cols-[1fr_1fr_12rem] sm:items-center">
                <span>
                  <span className="block font-semibold">{invite.kind === "poster" ? t("people.poster") : (invite.name ?? t("people.noName"))}</span>
                  <span className="block text-sm text-muted-foreground">
                    {invite.kind === "poster" ? (invite.place ?? t("people.wholeCommunity")) : [describe(type, invite.role, invite.residency), invite.place].filter(Boolean).join(", ")}
                  </span>
                </span>
                <span className="text-sm text-muted-foreground">{linkEnds(invite.expiresAt, today)}{invite.usedCount > 0 && `. ${t(invite.usedCount === 1 ? "people.usedOnce" : "people.used", { n: invite.usedCount })}`}</span>
                <span className="flex items-center gap-3">
                  <Chip tone="info">{t("people.filter.invited")}</Chip>
                  {mayManage(viewer.role, invite.role) && <CancelInvite invite={invite} />}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Dialog open={adding !== null} onOpenChange={(open) => !open && setAdding(null)}>
        <DialogContent>
          {adding === "choose" ? (
            <>
              <DialogHeader>
                <DialogTitle>{t("people.add")}</DialogTitle>
                <DialogDescription className="text-base">{t("people.addBody")}</DialogDescription>
              </DialogHeader>
              <div className="grid gap-2">
                <Button size="lg" className="justify-start" onClick={() => setAdding("one")}><UserPlus aria-hidden="true" />{t("people.addOne")}</Button>
                <Button size="lg" variant="outline" className="justify-start" asChild>
                  <Link href={`/c/${community.slug}/settings/people/posters`}><Printer aria-hidden="true" />{t("people.addPoster")}</Link>
                </Button>
                <Button size="lg" variant="outline" className="justify-start" asChild>
                  <Link href={`/c/${community.slug}/settings/people/import`}><FileSpreadsheet aria-hidden="true" />{t("people.addMany")}</Link>
                </Button>
              </div>
            </>
          ) : adding === "one" ? (
            <InviteForm {...props} onOpenMember={(id) => { setAdding(null); setOpenId(id); }} />
          ) : null}
        </DialogContent>
      </Dialog>

      {open && open.status !== "pending" && <MemberSheet key={open.id} member={open} onClose={() => setOpenId(undefined)} {...props} />}
    </div>
  );
}

function details(member: Member, work: Option[], today: string) {
  const parts = [];
  if (member.role === "resident" && !member.livesHere) parts.push(t("people.elsewhere"));
  if (member.stayEndsOn && member.status === "active") parts.push(stayText(member.stayEndsOn, today));
  if (member.work.length) parts.push(work.filter((item) => member.work.includes(item.id)).map((item) => item.name).join(", "));
  if (member.openJobs) parts.push(member.openJobs === 1 ? t("people.oneJob") : t("people.jobs", { n: member.openJobs }));
  if (member.handler) parts.push(t("people.handler"));
  return parts.join(". ");
}

function linkEnds(expiresAt: string, today: string) {
  const days = daysBetween(today, expiresAt.slice(0, 10));
  return days <= 1 ? t("people.linkEndsSoon") : t("people.linkEndsIn", { n: days });
}

const tones = { ok: "bg-status-ok-bg text-status-ok", active: "bg-status-active-bg text-status-active", info: "bg-status-info-bg text-status-info", neutral: "bg-status-neutral-bg text-status-neutral" };

function Chip({ tone, children }: { tone: keyof typeof tones; children: React.ReactNode }) {
  return <span className={`w-fit rounded-full px-3 py-1 text-sm font-semibold ${tones[tone]}`}>{children}</span>;
}

function StatusWord({ member, today }: { member: Member; today: string }) {
  if (member.status === "left") return <Chip tone="neutral">{t("people.filter.left")}</Chip>;
  if (member.status === "suspended") return <Chip tone="active">{t("people.filter.suspended")}</Chip>;
  if (isLeavingSoon(member, today)) return <Chip tone="active">{t("people.filter.leaving")}</Chip>;
  return <Chip tone="ok">{t("people.filter.active")}</Chip>;
}

function CancelInvite({ invite }: { invite: Invited }) {
  const [pending, start] = useTransition();
  return (
    <Button variant="ghost" disabled={pending} aria-label={t("people.cancelInviteFor", { name: invite.kind === "poster" ? t("people.poster") : (invite.name ?? t("people.noName")) })}
      onClick={() => start(async () => {
        const result = await revokeInvite({ invite: invite.id });
        if (result.ok) toast.success(t("people.inviteCancelled"));
        else toast.error(failureText(result));
      })}>
      {t("people.cancelInvite")}
    </Button>
  );
}

/** The flat, owner or tenant, and who already lives there, so a wrong claim is easy to spot. */
function Request({ member, community, viewer, members }: PeopleProps & { member: Member }) {
  const [refusing, setRefusing] = useState(false);
  const [reason, setReason] = useState("");
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const who = describe(community.type, member.role, member.residency);
  const there = members.filter((other) => other.unitId && other.unitId === member.unitId && other.status === "active");
  const decide = (approve: boolean) =>
    start(async () => {
      const result = await decideRequest(approve ? { member: member.id, approve } : { member: member.id, approve, reason });
      if (!result.ok) return setProblem(failureText(result));
      setRefusing(false);
      toast.success(t(approve ? "people.approved" : "people.refused", { name: member.name }));
    });
  return (
    <div className="grid gap-3 rounded-md bg-status-active-bg px-4 py-3 text-status-active lg:grid-cols-[1fr_auto] lg:items-center">
      <div>
        <p className="font-semibold">{t("people.asks", { name: member.name, who: who.toLowerCase(), place: member.place ? `, ${member.place}` : "" })}</p>
        {member.unitId && (
          <p className="text-sm">
            {there.length ? t("people.alreadyThere", { people: there.map((other) => `${other.name} (${describe(community.type, other.role, other.residency).toLowerCase()}${other.livesHere ? "" : `, ${t("people.elsewhereLower")}`})`).join(", ") }) : t("people.nobodyThere")}
          </p>
        )}
      </div>
      {mayManage(viewer.role, member.role) && (
        <div className="flex gap-2">
          <Button variant="outline" className="text-foreground" disabled={pending} onClick={() => { setProblem(undefined); setRefusing(true); }}>{t("people.refuse")}</Button>
          <Button disabled={pending} onClick={() => decide(true)}>{t("people.approve")}</Button>
        </div>
      )}
      {!refusing && <FormError>{problem}</FormError>}
      <Dialog open={refusing} onOpenChange={setRefusing}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("people.refuseTitle", { name: member.name })}</DialogTitle>
            <DialogDescription className="text-base">{t("people.refuseBody")}</DialogDescription>
          </DialogHeader>
          <form className="grid gap-4" onSubmit={(event) => {
            event.preventDefault();
            if (!reason.trim()) return setProblem(t("people.reasonMissing"));
            decide(false);
          }}>
            <Field label={t("reason.label")} error={problem}>
              {(control) => <Textarea {...control} value={reason} maxLength={1000} onChange={(event) => setReason(event.target.value)} />}
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setRefusing(false)}>{t("reason.cancel")}</Button>
              <Button type="submit" variant="destructive" disabled={pending}>{t(pending ? "form.sending" : "people.refuse")}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
