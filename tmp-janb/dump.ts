import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
async function all(table: string, cols: string) {
  const out: any[] = []; let from = 0;
  for (;;) { const r = await db.from(table).select(cols).range(from, from + 999); if (r.error) throw new Error(r.error.message); out.push(...(r.data ?? [])); if ((r.data ?? []).length < 1000) break; from += 1000; }
  return out;
}
const cats = await all("categories", "id, prompt");
const ans = await all("category_answers", "category_id, label");
writeFileSync(process.argv[2]!, JSON.stringify({ cats, ans }));
console.log(cats.length, ans.length);
