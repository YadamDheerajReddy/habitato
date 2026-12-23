"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Choice, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import type { ResidencyType } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { startPath } from "@/lib/paths";
import { failureText } from "@/lib/result";
import { redeemInvite } from "../actions";
import type { InvitePreview } from "../schema";
import { UnitPicker } from "./unit-picker";

export function JoinPanel({ code, invite }: { code: string; invite: InvitePreview }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [unit, setUnit] = useState("");
  const [residency, setResidency] = useState<ResidencyType | undefined>(invite.type === "hostel" ? "student" : undefined);
  const [missing, setMissing] = useState(false);
  const [problem, setProblem] = useState<string>();
  const poster = invite.kind === "poster";
  const word = t(`words.${invite.type}.unit`);
  const role = invite.role === "resident" && invite.residency ? t(`residency.${invite.residency}`) : t(`role.${invite.type}.${invite.role}`);

  function join() {
    if (poster && (!unit || !residency)) return setMissing(true);
    setProblem(undefined);
    start(async () => {
      const result = await redeemInvite({ code, unit: unit || null, residency: poster ? residency : null });
      if (!result.ok) return setProblem(failureText(result));
      const { slug, status } = result.data;
      router.replace(status === "active" ? `${startPath(slug, invite.role)}?welcome=1` : `/access/${slug}`);
    });
  }

  return (
    <div className="grid gap-6">
      <div className="grid gap-2">
        <h1 className="type-title">{t("join.found", { community: invite.community })}</h1>
        <p>{t(poster ? "join.poster" : "join.personal", { unit: word })}</p>
      </div>
      {poster ? (
        <>
          <UnitPicker units={invite.units} type={invite.type} value={unit} onChange={setUnit} error={missing && !unit ? t("form.chooseUnit", { unit: word }) : undefined} />
          {invite.type === "gated_community" && (
            <Choice
              legend={t("join.youAre")}
              name="residency"
              value={residency}
              onChange={setResidency}
              error={missing && !residency ? t("form.chooseOne") : undefined}
              options={[{ value: "owner", label: t("residency.owner") }, { value: "tenant", label: t("residency.tenant") }]}
            />
          )}
        </>
      ) : (
        <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 rounded-md border bg-card px-4 py-3">
          <dt className="text-muted-foreground">{t("join.as")}</dt>
          <dd className="font-semibold">{role}</dd>
          {invite.place && (
            <>
              <dt className="text-muted-foreground">{t(`words.${invite.type}.Unit`)}</dt>
              <dd className="font-semibold">{invite.place}</dd>
            </>
          )}
        </dl>
      )}
      {!poster && invite.place && <p className="text-sm text-muted-foreground">{t("join.notYours", { unit: word })}</p>}
      <FormError>{problem}</FormError>
      <div className="flex flex-wrap gap-2">
        <Button size="lg" onClick={join} disabled={pending}>
          {t(pending ? "form.sending" : poster ? "join.ask" : "join.join", { community: invite.community })}
        </Button>
        <Button size="lg" variant="ghost" asChild><Link href="/join">{t("join.other")}</Link></Button>
      </div>
    </div>
  );
}
