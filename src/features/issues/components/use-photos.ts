"use client";

import { useEffect, useRef, useState } from "react";
import { shrinkPhoto, type Shrunk } from "@/lib/photo";
import type { PhotoKind } from "../schema";
import { recordPhoto, sendFiles, type Uploaded } from "../upload";

export const MAX_PHOTOS = 5;
export type PhotoState = "preparing" | "unreadable" | "ready" | "sending" | "sent" | "failed";
export type PickedPhoto = { id: string; state: PhotoState; preview?: string; shrunk?: Shrunk };

/** Photos for one issue: made small as soon as they are picked, sent when the person confirms. */
export function usePhotos(kind: PhotoKind = "report", max = MAX_PHOTOS) {
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  // Files already stored whose record was lost on the way. A retry must not send them again.
  const stored = useRef(new Map<string, Uploaded>());
  const previews = useRef(new Set<string>());
  useEffect(() => {
    const links = previews.current;
    return () => links.forEach((link) => URL.revokeObjectURL(link));
  }, []);
  const change = (id: string, next: Partial<PickedPhoto>) => setPhotos((all) => all.map((photo) => (photo.id === id ? { ...photo, ...next } : photo)));

  const add = async (files: File[]) => {
    const picked = files.slice(0, max - photos.length).map((file) => ({ file, id: crypto.randomUUID() }));
    setPhotos((all) => [...all, ...picked.map(({ id }) => ({ id, state: "preparing" as const }))]);
    // One at a time: five full-size photos at once can exhaust a cheap phone.
    for (const { file, id } of picked) {
      try {
        const shrunk = await shrinkPhoto(file);
        const preview = URL.createObjectURL(shrunk.thumb.blob);
        previews.current.add(preview);
        change(id, { state: "ready", shrunk, preview });
      } catch {
        change(id, { state: "unreadable" });
      }
    }
  };
  const remove = (id: string) => setPhotos((all) => all.filter((photo) => photo.id !== id));

  const sendOne = async (issue: string, photo: PickedPhoto) => {
    if (!photo.shrunk) return true;
    change(photo.id, { state: "sending" });
    try {
      const paths = stored.current.get(photo.id) ?? (await sendFiles(issue, kind, photo.shrunk));
      stored.current.set(photo.id, paths);
      await recordPhoto(issue, kind, paths, photo.shrunk);
      change(photo.id, { state: "sent" });
      return true;
    } catch {
      change(photo.id, { state: "failed" });
      return false;
    }
  };
  /** True when every photo has arrived. */
  const send = async (issue: string) => {
    let all = true;
    for (const photo of photos) if (photo.state === "ready" || photo.state === "failed") all = (await sendOne(issue, photo)) && all;
    return all;
  };
  return { photos, add, remove, send, sendOne };
}
