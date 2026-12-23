type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
const SIZE = 1000;

/** Supabase answers with at most 1,000 rows. This asks again until it has them all. */
export async function fetchAll<T>(page: (from: number, to: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + SIZE - 1);
    if (error || !data) throw new Error("Could not read a list from the database");
    rows.push(...data);
    if (data.length < SIZE) return rows;
  }
}
