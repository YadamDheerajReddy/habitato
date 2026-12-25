// Document 04, section 9: tests 14 and 25, which need two people acting at the same moment.
// Runs only on a throwaway local database that has the sample data, because it leaves changes behind.
import { Client } from "pg";

const url = new URL(process.env.DB_URL ?? "postgresql://postgres:postgres@127.0.0.1:54322/postgres");
if (!["127.0.0.1", "localhost"].includes(url.hostname)) throw new Error("This test only runs on a local database.");

const connect = async () => {
  const client = new Client({ connectionString: url.href });
  await client.connect();
  return client;
};
const [watcher, one, two] = await Promise.all([connect(), connect(), connect()]);
const ask = async (sql, values) => (await watcher.query(sql, values)).rows[0];
const person = async (key) => (await ask("select id from auth.users where email = $1", [`${key}@demo.habitato.invalid`])).id;

const signIn = async (client, id) => {
  await client.query("begin");
  await client.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: id, role: "authenticated" })]);
  await client.query("set local role authenticated");
};

let failed = 0;
const check = (ok, name) => {
  console.log(`${ok ? "ok" : "not ok"} - ${name}`);
  if (!ok) failed++;
};

/** The first call finishes but does not commit. The second must be seen waiting for it, then both commit. */
async function together(first, second) {
  await signIn(one, first.who);
  await signIn(two, second.who);
  const pid = (await two.query("select pg_backend_pid() as pid")).rows[0].pid;
  const a = await one.query(first.sql, first.values);
  const waiting = two.query(second.sql, second.values);
  waiting.catch(() => {});
  let waited = false;
  for (let tries = 0; tries < 100 && !waited; tries++) {
    waited = (await ask("select cardinality(pg_blocking_pids($1)) > 0 as waited", [pid])).waited;
    if (!waited) await new Promise((resolve) => setTimeout(resolve, 20));
  }
  await one.query("commit");
  const b = await waiting;
  await two.query("commit");
  return { waited, a: a.rows[0].answer, b: b.rows[0].answer };
}

try {
  const [admin, manager, plumber, electrician, tenant, guard, guard2] = await Promise.all(
    ["sky.admin", "sky.manager", "sky.plumber", "sky.electrician", "sky.resident", "sky.guard", "sky.guard2"].map(person));
  const sky = (await ask("select id from public.communities where slug = 'skyline-meadows'")).id;

  const issue = (await ask("select id from public.issues where community_id = $1 and status = 'submitted' limit 1", [sky])).id;
  const assign = "select public.assign_issue($1, $2) as answer";
  const jobs = await together({ who: admin, sql: assign, values: [issue, plumber] }, { who: manager, sql: assign, values: [issue, electrician] });
  const after = await ask(
    `select i.assignee_id, (select array_agg(seq order by seq) from public.issue_events where issue_id = i.id) as seqs,
       (select data ->> 'assignee' from public.issue_events where issue_id = i.id order by seq desc limit 1) as last
     from public.issues i where id = $1`, [issue]);
  check(jobs.waited, "14. the second manager waits for the first");
  check(after.assignee_id === electrician && after.last === electrician, "14. one assignee is left, and the history agrees");
  check(after.seqs.length === 3 && after.seqs.every((seq, n) => seq === n + 1), "14. ledger numbers have no gaps");

  await signIn(one, tenant);
  const made = (await one.query(`select public.create_issue(p_community => $1, p_title => 'Race report', p_description => '', p_client_id => gen_random_uuid(),
      p_category => (select id from public.categories where community_id = $1 and default_assignee_id is null and not is_sensitive limit 1),
      p_location => (select id from public.locations where community_id = $1 and kind = 'block' limit 1)) ->> 'id' as id`, [sky])).rows[0].id;
  await one.query("commit");
  const fresh = await ask("select id, jsonb_build_object('status', status, 'assignee_id', assignee_id, 'priority', priority) as seen from public.issues where id = $1", [made]);
  const careful = "select public.assign_issue($1, $2, $3) as answer";
  let refused;
  await together({ who: admin, sql: careful, values: [fresh.id, plumber, fresh.seen] }, { who: manager, sql: careful, values: [fresh.id, electrician, fresh.seen] }).catch((error) => { refused = error.message; });
  await two.query("rollback");
  check(refused === "ILLEGAL_TRANSITION", "two managers saw the same version: the second is refused");
  check((await ask("select assignee_id from public.issues where id = $1", [fresh.id])).assignee_id === plumber, "and the first choice stands");

  await signIn(one, tenant);
  const pass = (await one.query("select public.create_guest_pass($1, 'Race guest', now(), now() + interval '1 hour') ->> 'id' as id", [sky])).rows[0].id;
  await one.query("commit");
  const gate = (await ask("select id from public.locations where community_id = $1 and is_gate limit 1", [sky])).id;
  const admit = "select public.admit_guest($1, $2) as answer";
  const entry = await together({ who: guard, sql: admit, values: [pass, gate] }, { who: guard2, sql: admit, values: [pass, gate] });
  const log = await ask("select count(*)::int as entries, (select entries_used from public.guest_passes where id = $1) as used from public.gate_entries where pass_id = $1", [pass]);
  check(entry.waited, "25. the second guard waits for the first");
  check(entry.a.admitted === true && entry.b.admitted === false && entry.b.state === "used", "25. the first guest is let in and the second is refused");
  check(log.entries === 1 && log.used === 1, "25. exactly one entry is recorded");
} finally {
  await Promise.all([watcher, one, two].map((client) => client.end()));
}
process.exit(failed ? 1 : 0);
