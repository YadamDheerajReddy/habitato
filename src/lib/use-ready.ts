"use client";

import { useSyncExternalStore } from "react";

const noChange = () => () => {};

/** False on the server and until this page's code runs on the device. What is tapped before then would be lost. */
export const useReady = () => useSyncExternalStore(noChange, () => true, () => false);
