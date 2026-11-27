import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";

const source = join(process.cwd(), "node_modules", "sql.js", "dist", "sql-wasm.wasm");
const target = join(process.cwd(), "public", "sql-wasm.wasm");

if (!existsSync(source)) {
  console.warn("sql-wasm.wasm introuvable : la copie est ignorée.");
  process.exit(0);
}

mkdirSync(dirname(target), { recursive: true });
copyFileSync(source, target);
console.log("SQLite WASM copié dans public/");
