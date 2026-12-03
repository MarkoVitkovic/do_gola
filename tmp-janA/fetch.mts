import { createClient } from "@supabase/supabase-js";
import { writeFileSync } from "node:fs";
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const cats: unknown[] = [];
for (let from = 0; ; from += 1000) {
  const r = await db.from("categories").select("id, prompt").range(from, from + 999);
  if (r.error) throw new Error(r.error.code ?? "err");
  cats.push(...r.data); if (r.data.length < 1000) break;
}
const ans: unknown[] = [];
for (let from = 0; ; from += 1000) {
  const r = await db.from("category_answers").select("category_id, label").range(from, from + 999);
  if (r.error) throw new Error(r.error.code ?? "err");
  ans.push(...r.data); if (r.data.length < 1000) break;
}
writeFileSync(process.argv[2]!, JSON.stringify({ cats, ans }));
console.log(cats.length, ans.length);
