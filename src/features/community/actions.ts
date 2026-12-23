"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { act, changed, done } from "@/lib/action";
import { failure, type Result } from "@/lib/result";
import {
  addBlockSchema, addPlaceSchema, categorySchema, changePlaceSchema, contactsSchema, deadlinesSchema, movePlaceSchema, photoSchema,
  placeSchema, profileSchema, setupSchema,
} from "./schema";

function afterwards<T>(result: Result<T>) {
  refresh();
  return result;
}

export async function setUpCommunity(input: unknown): Promise<Result<{ id: string; slug: string }>> {
  return act(setupSchema, input, async (value, supabase) => {
    const { data, error } = await supabase.rpc("set_up_community", {
      p_name: value.name, p_slug: value.slug, p_type: value.type, p_prefix: value.prefix, p_blocks: value.blocks,
    });
    if (error) return failure(error);
    return { ok: true, data: z.object({ id: z.uuid(), slug: z.string() }).parse(data) };
  });
}

// Places, categories, deadlines and contacts are written directly. Row security allows only an admin.

export async function addBlock(input: unknown): Promise<Result> {
  return act(addBlockSchema, input, async ({ community, block }, supabase) =>
    afterwards(done(await supabase.rpc("add_blocks", { p_community: community, p_blocks: [block] }))));
}

export async function addPlace(input: unknown): Promise<Result> {
  return act(addPlaceSchema, input, async ({ community, parent, kind, name, isGate }, supabase) =>
    afterwards(changed(await supabase.from("locations")
      .insert({ community_id: community, parent_id: parent, kind, name, is_gate: isGate, sort_order: 1000 }).select("id"))));
}

export async function changePlace(input: unknown): Promise<Result> {
  return act(changePlaceSchema, input, async ({ place, name, isGate }, supabase) =>
    afterwards(changed(await supabase.from("locations").update({ name, is_gate: isGate }).eq("id", place).select("id"))));
}

export async function removePlace(input: unknown): Promise<Result> {
  return act(placeSchema, input, async ({ place }, supabase) => afterwards(done(await supabase.rpc("remove_place", { p_location: place }))));
}

export async function movePlace(input: unknown): Promise<Result> {
  return act(movePlaceSchema, input, async ({ place, by }, supabase) => {
    const { data: me } = await supabase.from("locations").select("community_id, parent_id").eq("id", place).maybeSingle();
    if (!me) return { ok: false, code: "NOT_FOUND" };
    let siblings = supabase.from("locations").select("id, sort_order").eq("community_id", me.community_id);
    siblings = me.parent_id ? siblings.eq("parent_id", me.parent_id) : siblings.is("parent_id", null);
    const { data, error } = await siblings.order("sort_order").order("name");
    if (error) return failure(error);
    const from = data.findIndex((item) => item.id === place);
    const to = from + by;
    if (to < 0 || to >= data.length) return { ok: true, data: null };
    const order = [...data];
    order.splice(to, 0, ...order.splice(from, 1));
    for (const [index, item] of order.entries()) {
      if (item.sort_order === index) continue;
      const result = changed(await supabase.from("locations").update({ sort_order: index }).eq("id", item.id).select("id"));
      if (!result.ok) return afterwards(result);
    }
    return afterwards({ ok: true, data: null });
  });
}

export async function changeCategory(input: unknown): Promise<Result> {
  return act(categorySchema, input, async (value, supabase) =>
    afterwards(changed(await supabase.from("categories")
      .update({ name: value.name, icon: value.icon, default_priority: value.priority, default_assignee_id: value.assignee, is_active: value.active })
      .eq("id", value.category).select("id"))));
}

export async function changeDeadlines(input: unknown): Promise<Result> {
  return act(deadlinesSchema, input, async ({ community, rows }, supabase) => {
    for (const row of rows) {
      const result = changed(await supabase.from("sla_policies").update({ ack_minutes: row.reply, resolve_minutes: row.fix })
        .eq("community_id", community).eq("priority", row.priority).select("priority"));
      if (!result.ok) return afterwards(result);
    }
    return afterwards({ ok: true, data: null });
  });
}

export async function changeContacts(input: unknown): Promise<Result> {
  return act(contactsSchema, input, async ({ community, contacts }, supabase) =>
    afterwards(changed(await supabase.from("communities").update({ safe_contacts: contacts }).eq("id", community).select("id"))));
}

export async function changeProfile(input: unknown): Promise<Result> {
  return act(profileSchema, input, async ({ name, locale }, supabase, userId) =>
    afterwards(changed(await supabase.from("profiles").update({ full_name: name, locale }).eq("id", userId).select("id"))));
}

/** The browser has already stored the photo under the person's own folder. This points the profile at it. */
export async function changePhoto(input: unknown): Promise<Result> {
  return act(photoSchema, input, async ({ path }, supabase, userId) => {
    const { data: before } = await supabase.from("profiles").select("avatar_path").eq("id", userId).maybeSingle();
    const result = changed(await supabase.from("profiles").update({ avatar_path: path }).eq("id", userId).select("id"));
    if (result.ok && before?.avatar_path && before.avatar_path !== path) await supabase.storage.from("avatars").remove([before.avatar_path]);
    return afterwards(result);
  });
}
