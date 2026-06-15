// Paste this entire block into your browser console while on the deployed app.
// It uses the existing /api/productboard proxy with X-Version: 2 (via &xv=2).

(async () => {
  async function pb(path) {
    const res = await fetch(`/api/productboard?xv=2&path=${encodeURIComponent(path)}`);
    if (!res.ok) throw new Error(`${res.status} — ${path}: ${await res.text()}`);
    return res.json();
  }

  async function firstPage(path) {
    const r = await pb(path);
    return r.data ?? [];
  }

  const sep = (label) => console.log(`\n${"─".repeat(60)}\n  ${label}\n${"─".repeat(60)}`);

  // 1. Features
  sep("FEATURES — first 2 items (full shape)");
  const features = await firstPage("/v2/entities?type[]=feature&type[]=subfeature");
  console.log("Total on first page:", features.length);
  console.log("Keys on first feature:", features[0] ? Object.keys(features[0]) : "none");
  console.table(features.slice(0, 2).map(f => ({
    id: f.id,
    type: f.type,
    name: f.name,
    "status.name": f.status?.name,
    archived: f.archived,
    "parent keys": f.parent ? Object.keys(f.parent).join(", ") : "none",
    release: f.release ?? f.releaseId ?? f.releases ?? "(none)",
  })));
  if (features[0]) console.log("FEATURE[0] full:", features[0]);

  // 2. Releases
  sep("RELEASES — first 2 items");
  const releases = await firstPage("/v2/entities?type[]=release");
  console.table(releases.slice(0, 2).map(r => ({
    id: r.id, name: r.name, startDate: r.startDate, archived: r.archived,
  })));

  // 3. Components
  sep("COMPONENTS — first 3 items");
  const components = await firstPage("/v2/entities?type[]=component");
  console.table(components.slice(0, 3).map(c => ({ id: c.id, name: c.name })));

  // 4. Objectives
  sep("OBJECTIVES — first 3 items");
  const objectives = await firstPage("/v2/entities?type[]=objective");
  console.table(objectives.slice(0, 3).map(o => ({ id: o.id, name: o.name })));

  // 5. Objective relationships (how are linked features returned?)
  if (objectives[0]) {
    sep(`OBJECTIVE[0] RELATIONSHIPS  (id: ${objectives[0].id})`);
    try {
      const rels = await firstPage(`/v2/entities/${objectives[0].id}/relationships`);
      console.log("Count:", rels.length);
      if (rels[0]) console.log("First relationship:", rels[0]);
    } catch (e) { console.warn("relationships error:", e.message); }
  }

  // 6. Custom field definitions — try v2 configurations endpoint
  sep("ENTITY CONFIGURATIONS (custom field definitions)");
  try {
    const configs = await firstPage("/v2/entities/configurations?type[]=feature");
    console.log("Config count:", configs.length);
    if (configs[0]) console.log("First config:", configs[0]);
  } catch (e) {
    console.warn("v2 configurations failed:", e.message);
    // Fall back: try old v1 path with v2 header to see if it still works
    try {
      const cf = await firstPage("/hierarchy-entities/custom-fields?type=dropdown");
      console.log("v1 path still works under v2 header — first field:", cf[0]);
    } catch (e2) { console.warn("v1 path also failed:", e2.message); }
  }

  // 7. Custom field values
  sep("CUSTOM FIELD VALUES — /v2/entities/field-values");
  try {
    const vals = await firstPage("/v2/entities/field-values");
    console.log("Count on first page:", vals.length);
    if (vals[0]) {
      console.log("First value (full):", vals[0]);
      console.log("Keys:", Object.keys(vals[0]));
    }
  } catch (e) { console.warn("field-values error:", e.message); }

  // 8. Feature[0] relationships — does release show up here?
  if (features[0]) {
    sep(`FEATURE[0] RELATIONSHIPS  (id: ${features[0].id})`);
    try {
      const rels = await firstPage(`/v2/entities/${features[0].id}/relationships`);
      console.log("Count:", rels.length);
      rels.slice(0, 3).forEach((r, i) => console.log(`  [${i}]`, r));
    } catch (e) { console.warn("feature relationships error:", e.message); }
  }

  console.log("\n\nDone. Expand the objects above to see the full v2 response shapes.");
})();
