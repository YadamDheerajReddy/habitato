"use client";

import { useEffect, useState, useTransition } from "react";
import { failureText } from "@/lib/result";
import { readPush, rememberAsked, turnOffPush, turnOnPush, type PushState } from "../phone";

/** Whether this phone gets pushes, and the two ways to change that. Undefined until it is known. */
export function usePush() {
  const [state, setState] = useState<PushState>();
  const [problem, setProblem] = useState<string>();
  const [pending, start] = useTransition();
  useEffect(() => {
    let here = true;
    readPush().catch((): PushState => "none").then((now) => { if (here) setState(now); });
    return () => { here = false; };
  }, []);
  const turnOn = () => {
    setProblem(undefined);
    rememberAsked();
    start(async () => {
      const { state: now, result } = await turnOnPush();
      setState(now);
      if (!result.ok) setProblem(failureText(result));
    });
  };
  const turnOff = () => {
    setProblem(undefined);
    start(async () => {
      const result = await turnOffPush();
      if (result.ok) setState("off");
      else setProblem(failureText(result));
    });
  };
  return { state, problem, pending, turnOn, turnOff };
}
