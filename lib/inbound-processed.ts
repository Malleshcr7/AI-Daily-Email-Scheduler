import fs from "fs";
import path from "path";

const FILE = path.join(process.cwd(), ".inbound-processed.json");
const LEGACY_FILE = path.join(process.cwd(), ".arise-processed.json");

export function loadProcessedInboundIds(): Set<string> {
  try {
    const raw = fs.readFileSync(FILE, "utf8");
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    try {
      const legacy = fs.readFileSync(LEGACY_FILE, "utf8");
      const ids = JSON.parse(legacy) as string[];
      fs.writeFileSync(FILE, legacy);
      return new Set(ids);
    } catch {
      return new Set();
    }
  }
}

export function markInboundProcessed(id: string): void {
  const set = loadProcessedInboundIds();
  set.add(id);
  const list = Array.from(set).slice(-500);
  fs.writeFileSync(FILE, JSON.stringify(list));
}
