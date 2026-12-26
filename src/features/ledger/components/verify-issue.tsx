"use client";

import type { ReactNode } from "react";
import { readLedger } from "../actions";
import { Verify } from "./verify";

export const VerifyIssue = ({ issue, ...rest }: { issue: string; code: string; lines: Record<number, string>; children: ReactNode }) => <Verify {...rest} load={() => readLedger({ issue })} />;
