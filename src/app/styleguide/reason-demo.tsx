"use client";

import { useState } from "react";
import { ReasonDialog, type ReasonKind } from "@/components/issue/reason-dialog";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

const kinds: ReasonKind[] = ["decline", "hold", "resolve", "reopen", "appeal", "priority"];

export function ReasonDemo() {
  const [last, setLast] = useState("");
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap gap-2">
        {kinds.map((kind) => (
          <ReasonDialog
            key={kind}
            kind={kind}
            trigger={<Button variant="outline">{t(`reason.${kind}.action`)}</Button>}
            onConfirm={async (reason) => {
              setLast(reason);
              return true;
            }}
          />
        ))}
      </div>
      <p role="status">{last && t("styleguide.lastReason", { reason: last })}</p>
    </div>
  );
}
