import { readFileSync, readdirSync } from "fs";

const TOKEN = process.env.SUPABASE_ACCESS_TOKEN;
const REF = "bdcqylxhoutwadugxuvc";
const URL = `https://api.supabase.com/v1/projects/${REF}/database/query`;

async function runSQL(label, sql) {
  const res = await fetch(URL, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query: sql }),
  });
  const text = await res.text();
  if (res.ok) {
    console.log(`✅ ${label}`);
    return true;
  } else {
    console.log(`❌ ${label} -> HTTP ${res.status}: ${text.slice(0, 300)}`);
    return false;
  }
}

const files = [];
files.push(["schema.sql", "supabase/schema.sql"]);
const migDir = "supabase/migrations";
for (const f of readdirSync(migDir).filter((f) => f.endsWith(".sql")).sort()) {
  files.push([`migrations/${f}`, `${migDir}/${f}`]);
}

let ok = 0, fail = 0;
for (const [label, path] of files) {
  const sql = readFileSync(path, "utf8");
  const success = await runSQL(label, sql);
  success ? ok++ : fail++;
}
console.log(`\n=== ${ok} applied, ${fail} failed ===`);
