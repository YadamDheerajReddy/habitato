// Builds the whole database in memory and runs the pgTAP tests, without Docker.
// It stands in for the parts of Supabase the rules lean on. GitHub Actions runs the
// same files on a real Supabase, and that result is the one that counts.
//   npm run test:db:quick            every test
//   npm run test:db:quick -- 010     only files whose name contains 010
import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";
import { pgtap } from "@electric-sql/pglite-pgtap";
import { vector } from "@electric-sql/pglite-pgvector";

const filters = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
// --break="find=>replace" damages one rule on purpose, to prove that a test notices.
const damage = process.argv.find((arg) => arg.startsWith("--break="))?.slice(8).split("=>");
let damaged = false;
const seedToo = !process.argv.includes("--no-seed");

const standIn = `
  create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
  create role authenticator login noinherit; grant anon, authenticated, service_role to authenticator, postgres;
  create schema extensions; create schema auth; create schema storage; create schema cron; create schema vault; create schema net;
  grant usage on schema public, extensions, auth, storage to anon, authenticated, service_role;
  create table auth.users (instance_id uuid, id uuid primary key, aud text, role text, email text unique,
    encrypted_password text, email_confirmed_at timestamptz, raw_app_meta_data jsonb, raw_user_meta_data jsonb,
    created_at timestamptz, updated_at timestamptz, confirmation_token text, recovery_token text,
    email_change_token_new text, email_change text);
  create table auth.identities (id uuid primary key default gen_random_uuid(), provider_id text, user_id uuid references auth.users on delete cascade,
    identity_data jsonb, provider text, last_sign_in_at timestamptz, created_at timestamptz, updated_at timestamptz);
  create function auth.uid() returns uuid language sql stable as $$
    select nullif(coalesce(nullif(current_setting('request.jwt.claim.sub', true), ''),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  grant all on storage.objects to anon, authenticated;
  create publication supabase_realtime;
  create table cron.job (jobname text primary key, schedule text, command text);
  create function cron.schedule(n text, s text, c text) returns bigint language sql as $$
    insert into cron.job values (n, s, c) on conflict (jobname) do update set schedule = s, command = c returning 1::bigint $$;
  create table vault.secrets (id uuid primary key default gen_random_uuid(), name text unique, secret text);
  create view vault.decrypted_secrets as select id, name, secret as decrypted_secret from vault.secrets;
  create function vault.create_secret(new_secret text, new_name text) returns uuid language sql as $$
    insert into vault.secrets (secret, name) values (new_secret, new_name) returning id $$;
  create table net.http_request_queue (id bigserial, url text, headers jsonb, body jsonb);
  create function net.http_post(url text, body jsonb default '{}', params jsonb default '{}', headers jsonb default '{}', timeout_milliseconds integer default 5000) returns bigint language sql as $$
    insert into net.http_request_queue (url, headers, body) values (url, headers, body) returning id $$;
`;

const started = Date.now();
const db = await PGlite.create({ extensions: { pg_trgm, pgtap, vector } });
const read = (path) => readFileSync(path, "utf8");
async function run(label, sql) {
  try {
    return await db.exec(sql);
  } catch (error) {
    const line = error.position ? sql.slice(0, Number(error.position)).split("\n").length : "?";
    console.error(`FAILED ${label}, near line ${line}: ${error.message}`);
    for (const key of ["detail", "hint", "where"]) if (error[key]) console.error(`  ${key}: ${error[key]}`);
    process.exit(1);
  }
}

await run("stand-in", standIn);
for (const file of readdirSync("supabase/migrations").sort()) {
  const sql = read(`supabase/migrations/${file}`).replace(/^create extension if not exists pg_(cron|net).*$/gm, "");
  damaged ||= Boolean(damage && sql.includes(damage[0]));
  await run(file, damage ? sql.replace(damage[0], () => damage[1]) : sql);
}
if (damage && !damaged) throw new Error("--break found nothing to replace");
if (seedToo) await run("seed.sql", read("supabase/seed.sql"));
console.log(`Database built in ${((Date.now() - started) / 1000).toFixed(1)} s`);

let passed = 0;
const failures = [];
const folder = "supabase/tests/database";
for (const file of readdirSync(folder).sort()) {
  const setup = file.startsWith("000");
  if (!setup && filters.length && !filters.some((filter) => file.includes(filter))) continue;
  let planned = 0;
  let seen = 0;
  try {
    for (const result of await db.exec(read(`${folder}/${file}`))) {
      for (const row of result.rows) {
        for (const line of String(Object.values(row)[0] ?? "").split("\n")) {
          if (/^1\.\.\d+/.test(line)) planned = Number(line.slice(3));
          else if (/^ok /.test(line)) { passed++; seen++; }
          else if (/^not ok /.test(line)) { failures.push(`${file}: ${line}`); seen++; }
          else if (line.startsWith("#") && failures.length) failures.push(`    ${line}`);
        }
      }
    }
    if (planned !== seen) failures.push(`${file}: planned ${planned} checks but ran ${seen}`);
  } catch (error) {
    failures.push(`${file}: stopped: ${error.message}${error.where ? `\n    ${error.where.split("\n").slice(0, 5).join("\n    ")}` : ""}`);
    await db.exec("rollback").catch(() => {});
  }
}
if (seedToo && (!filters.length || filters.includes("ledger"))) {
  // The browser's own check, on the exact text the database gives it, for every sample issue.
  const { checkChain } = await import("../src/features/ledger/chain.ts");
  const { rows } = await db.query("select issue_id, seq, private.event_payload(e) as payload, hash from public.issue_events e order by issue_id, seq");
  const issues = [...Map.groupBy(rows, (row) => row.issue_id).values()];
  const wrong = (await Promise.all(issues.map(checkChain))).filter((result) => result.firstBroken !== null).length;
  if (wrong || issues.length < 100) failures.push(`browser check: ${wrong} of ${issues.length} sample histories did not verify`);
  else passed++;
  const long = issues.find((entries) => entries.length >= 3);
  const changed = await checkChain(long.with(1, { ...long[1], payload: `${long[1].payload} ` }));
  if (changed.firstBroken === 2) passed++;
  else failures.push("browser check: a changed entry was not named");
}
console.log(`${passed} checks passed, ${failures.filter((line) => !line.startsWith("    ")).length} problems, ${((Date.now() - started) / 1000).toFixed(1)} s`);
if (failures.length) { console.log(failures.join("\n")); process.exit(1); }
