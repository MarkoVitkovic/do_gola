import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const out = process.argv[2]!;
async function all(table: string, cols: string) {
  const rows: any[] = [];
  for (let from = 0; ; from += 1000) {
    const r = await db.from(table).select(cols).range(from, from + 999);
    if (r.error) { console.log("ERR", r.error.code); process.exit(1); }
    rows.push(...r.data!);
    if (r.data!.length < 1000) break;
  }
  return rows;
}
const cats = await all("categories", "id, prompt");
const ans = await all("category_answers", "category_id, label");
writeFileSync(out, JSON.stringify({ cats, ans }));
console.log(`categories=${cats.length} answers=${ans.length}`);
