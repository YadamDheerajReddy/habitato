"use client";

import { useRef, useState } from "react";
import { UserRound } from "lucide-react";
import { Field, FormError } from "@/components/form/field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { changePhoto, changeProfile } from "@/features/community/actions";
import { useSave } from "@/features/community/components/use-save";
import { LOCALES } from "@/lib/domain";
import { t } from "@/lib/i18n";
import { createClient } from "@/lib/supabase/browser";

const SIZE = 256;

/** Crops to a square and redraws it small. Redrawing also drops hidden details such as where it was taken. */
async function shrink(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  const make = (type: string) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.85));
  // iPhones cannot write WebP and answer with a PNG instead.
  const webp = await make("image/webp");
  const blob = webp?.type === "image/webp" ? webp : await make("image/jpeg");
  if (!blob) throw new Error("no image");
  return blob;
}

export function ProfileForm({ userId, name: savedName, locale: savedLocale, photo }: { userId: string; name: string; locale: string; photo?: string }) {
  const [name, setName] = useState(savedName);
  const [locale, setLocale] = useState(savedLocale);
  const profile = useSave();
  const picture = useSave();
  const picker = useRef<HTMLInputElement>(null);

  const upload = (file: File) =>
    picture.save(async () => {
      let blob: Blob;
      try {
        blob = await shrink(file);
      } catch {
        return { ok: false, code: "BAD_PHOTO" };
      }
      const path = `${userId}/${crypto.randomUUID()}.${blob.type === "image/webp" ? "webp" : "jpg"}`;
      const { error } = await createClient().storage.from("avatars").upload(path, blob, { contentType: blob.type });
      return error ? { ok: false, code: "FAILED" } : changePhoto({ path });
    });

  return (
    <div className="grid gap-6">
      <div className="flex items-center gap-4">
        <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-status-info-bg text-status-info">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived link; the optimiser would cache it
            <img src={photo} alt={t("me.photoAlt")} className="size-full object-cover" />
          ) : <UserRound aria-hidden="true" className="size-9" />}
        </span>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={picture.pending} onClick={() => picker.current?.click()}>{t(picture.pending ? "form.sending" : photo ? "me.changePhoto" : "me.addPhoto")}</Button>
          {photo && <Button variant="ghost" disabled={picture.pending} onClick={() => picture.save(() => changePhoto({ path: null }))}>{t("me.removePhoto")}</Button>}
          <input ref={picker} type="file" accept="image/*" hidden aria-label={t("me.addPhoto")} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ""; if (file) upload(file); }} />
        </div>
      </div>
      <FormError>{picture.problem}</FormError>
      <form className="grid gap-4" onSubmit={(event) => { event.preventDefault(); if (name.trim()) profile.save(() => changeProfile({ name, locale })); }}>
        <Field label={t("login.name")} hint={t("login.nameHint")} error={name.trim() ? undefined : t("login.nameError")}>
          {(control) => <Input {...control} value={name} maxLength={80} autoComplete="name" onChange={(event) => setName(event.target.value)} />}
        </Field>
        <Field label={t("me.language")} hint={t("me.languageHint")}>
          {(control) => (
            <NativeSelect {...control} value={locale} onChange={(event) => setLocale(event.target.value)}>
              {LOCALES.map((item) => <option key={item} value={item} lang={item}>{t(`language.${item}`)}</option>)}
            </NativeSelect>
          )}
        </Field>
        <FormError>{profile.problem}</FormError>
        <Button type="submit" className="justify-self-start" disabled={profile.pending}>{t(profile.pending ? "form.sending" : "form.save")}</Button>
      </form>
    </div>
  );
}
