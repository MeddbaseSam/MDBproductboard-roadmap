/**
 * verify-v2.mjs
 *
 * Verifies that the ProductBoard v2 API provides all the data this app needs.
 * Run with:
 *   $env:PRODUCTBOARD_API_TOKEN="your-token"; node roadmap/scripts/verify-v2.mjs
 *
 * Checks:
 *   1. Features — shape, type, parent, status, archived
 *   2. Releases — shape, startDate, archived
 *   3. Components — shape, name
 *   4. Objectives — shape, name
 *   5. Objective → feature relationships
 *   6. Custom field definitions
 *   7. Custom field values
 *   8. Feature → release assignment (field or relationship?)
 *   9. Component assignment on features (parent chain or field?)
 */

const TOKEN = process.env.PRODUCTBOARD_API_TOKEN;
if (!TOKEN) {
  console.error("ERROR: Set PRODUCTBOARD_API_TOKEN env var before running.");
  process.exit(1);
}

const BASE = "https://api.productboard.com";

async function get(path) {
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "X-Version": "2",
      Accept: "application/json",
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`${res.status} ${res.statusText} — ${path}\n${body}`);
  }
  return res.json();
}

function print(label, obj) {
  console.log(`\n${"=".repeat(70)}`);
  console.log(`  ${label}`);
  console.log("=".repeat(70));
  console.log(JSON.stringify(obj, null, 2));
}

function summarise(label, items, pickFn) {
  console.log(`\n${"─".repeat(70)}`);
  console.log(`  ${label} — ${items.length} items (showing first 3)`);
  console.log("─".repeat(70));
  items.slice(0, 3).forEach((item, i) => {
    console.log(`\n  [${i}] ${JSON.stringify(pickFn(item), null, 4).replace(/\n/g, "\n  ")}`);
  });
}

async function fetchFirstPage(path) {
  const data = await get(path);
  return data.data ?? [];
}

// ─── Main ─────────────────────────────────────────────────────────────────────

console.log("ProductBoard API v2 — verification script");
console.log(`Hitting: ${BASE}`);

// 1. Features
const features = await fetchFirstPage("/v2/entities?type[]=feature&type[]=subfeature&pageCursor=");
summarise("FEATURES", features, (f) => ({
  id: f.id,
  type: f.type,
  name: f.name,
  status: f.status,
  archived: f.archived,
  parent: f.parent,
  fields: f.fields ? Object.keys(f.fields) : "(no fields key)",
  release: f.release ?? f.releases ?? f.releaseId ?? "(no release field)",
}));

// First feature detail — check all keys
if (features[0]) {
  print("FEATURE[0] — full object (all top-level keys)", Object.keys(features[0]));
  print("FEATURE[0] — full object", features[0]);
}

// 2. Releases
const releases = await fetchFirstPage("/v2/entities?type[]=release");
summarise("RELEASES", releases, (r) => ({
  id: r.id,
  type: r.type,
  name: r.name,
  startDate: r.startDate,
  endDate: r.endDate,
  archived: r.archived,
}));

// 3. Components
const components = await fetchFirstPage("/v2/entities?type[]=component");
summarise("COMPONENTS", components, (c) => ({
  id: c.id,
  type: c.type,
  name: c.name,
}));

// 4. Objectives
const objectives = await fetchFirstPage("/v2/entities?type[]=objective");
summarise("OBJECTIVES", objectives, (o) => ({
  id: o.id,
  type: o.type,
  name: o.name,
}));

// 5. Objective relationships (features linked to first objective)
if (objectives[0]) {
  try {
    const objRels = await fetchFirstPage(`/v2/entities/${objectives[0].id}/relationships`);
    summarise(`OBJECTIVE[0] RELATIONSHIPS (id: ${objectives[0].id})`, objRels, (r) => r);
  } catch (e) {
    console.log(`\nObjective relationships error: ${e.message}`);
  }
}

// 6. Custom field definitions
try {
  const cfDefs = await fetchFirstPage("/v2/entities/configurations?type[]=feature");
  print("ENTITY CONFIGURATIONS (feature) — first item", cfDefs[0] ?? "(empty)");
} catch (e) {
  console.log(`\nEntity configurations error: ${e.message}`);
  // Try legacy-style custom fields endpoint under v2
  try {
    const cf = await fetchFirstPage("/hierarchy-entities/custom-fields?type=dropdown");
    summarise("CUSTOM FIELDS (v1-path under v2 header)", cf, (f) => ({ id: f.id, name: f.name, type: f.type }));
  } catch (e2) {
    console.log(`  Also tried v1 path under v2 header: ${e2.message}`);
  }
}

// 7. Custom field values
try {
  const cfVals = await fetchFirstPage("/v2/entities/field-values");
  summarise("FIELD VALUES (first page)", cfVals, (v) => ({
    id: v.id,
    entityId: v.entityId ?? v.entity?.id,
    fieldId: v.fieldId ?? v.field?.id,
    fieldName: v.fieldName ?? v.field?.name,
    value: v.value,
  }));
} catch (e) {
  console.log(`\nField values error: ${e.message}`);
}

// 8. Feature → release: check relationships for first feature
if (features[0]) {
  try {
    const rels = await fetchFirstPage(`/v2/entities/${features[0].id}/relationships`);
    summarise(`FEATURE[0] RELATIONSHIPS (id: ${features[0].id})`, rels, (r) => r);
  } catch (e) {
    console.log(`\nFeature relationships error: ${e.message}`);
  }
}

console.log("\n\nDone. Review the output above to confirm all data is accessible via v2.");
