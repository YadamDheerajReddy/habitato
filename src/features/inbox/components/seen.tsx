"use client";

import { useEffect, useEffectEvent } from "react";
import { useUnread } from "@/components/shell/unread";
import { markRead } from "../actions";
import { keepPush } from "../phone";

/** Opening an issue reads what the inbox said about it, however the person got here. */
export function SeenIssue({ issue, unread }: { issue: string; unread: number }) {
  const { look } = useUnread();
  const lookAgain = useEffectEvent(look);
  useEffect(() => {
    if (unread > 0) void markRead({ issue }).then(() => lookAgain(), () => {});
  }, [issue, unread]);
  return null;
}

export function KeepPush({ userId }: { userId: string }) {
  useEffect(() => { void keepPush(userId); }, [userId]);
  return null;
}
