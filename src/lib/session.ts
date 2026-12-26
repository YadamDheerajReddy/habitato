import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import type { MemberRole } from "@/lib/domain";
import { insidePath, LAST_PLACE_COOKIE, loginPath } from "@/lib/paths";
import { reason } from "@/lib/result";
import { createClient } from "@/lib/supabase/server";

export const getUserId = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims.sub ?? null;
});

/** Sends anyone signed out to the sign-in page, and back here afterwards. */
export async function requireUser() {
  const id = await getUserId();
  if (!id) redirect(loginPath(insidePath((await headers()).get("x-path"))));
  return id;
}

/** Every community this person has asked for, joined or left. Active ones come first. */
export const myPlaces = cache(async () => {
  await requireUser();
  const supabase = await createClient();
  // Sent as a read, so a short failure is tried again instead of replacing a working page with an error.
  const { data, error } = await supabase.rpc("my_places", undefined, { get: true });
  if (error) throw new Error(`Could not read the list of communities (${reason(error)})`);
  return data;
});
export type MyPlace = Awaited<ReturnType<typeof myPlaces>>[number];

/**
 * Call this in every page under /c/[slug], not only in the layout. A layout is kept between
 * taps, so only the page notices that someone has just been moved out.
 */
export async function requireMember(slug: string, ...roles: MemberRole[]) {
  const place = (await myPlaces()).find((item) => item.slug === slug);
  if (!place) notFound();
  if (place.status !== "active") redirect(`/access/${slug}`);
  if (roles.length && !roles.includes(place.role)) notFound();
  return place;
}

export async function lastPlace() {
  const slug = (await cookies()).get(LAST_PLACE_COOKIE)?.value;
  const active = (await myPlaces()).filter((place) => place.status === "active");
  return active.find((place) => place.slug === slug) ?? active[0] ?? null;
}
