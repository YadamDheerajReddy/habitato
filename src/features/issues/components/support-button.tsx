"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { failureText } from "@/lib/result";
import { toggleSupport } from "../actions";

/** "Me too": says this affects you as well. Pressing again takes it back. */
export function SupportButton({ issue, supported, count }: { issue: string; supported: boolean; count: number }) {
  const router = useRouter();
  const [state, setState] = useState({ supported, count });
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  const press = () => start(async () => {
    setProblem(undefined);
    try {
      const result = await toggleSupport({ issue });
      if (!result.ok) return setProblem(failureText(result));
      setState(result.data);
      router.refresh();
    } catch {
      setProblem(t("issue.noSignal"));
    }
  });
  return (
    <div className="grid justify-items-start gap-2">
      <Button variant={state.supported ? "default" : "outline"} aria-pressed={state.supported} disabled={pending} onClick={press}>
        <Users aria-hidden="true" />{t("issue.meToo")}<span className="tabular-nums" aria-label={t(state.count === 1 ? "issues.oneMore" : "issues.more", { n: state.count })}>{state.count}</span>
      </Button>
      <p className="text-sm text-muted-foreground">{t(state.supported ? "issue.meTooOn" : "issue.meTooHint")}</p>
      {problem && <p role="alert" className="text-sm text-late">{problem}</p>}
    </div>
  );
}
