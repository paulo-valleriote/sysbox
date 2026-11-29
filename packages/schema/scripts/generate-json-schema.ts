import { writeFileSync } from "node:fs";
import { scenarioJsonSchema } from "../src/index";

const target = new URL("../scenario.schema.json", import.meta.url);
writeFileSync(target, JSON.stringify(scenarioJsonSchema(), null, 2) + "\n");
console.log(`wrote ${target.pathname}`);
