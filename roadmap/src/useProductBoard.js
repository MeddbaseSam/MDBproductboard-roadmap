/**
 * useProductBoard.js
 *
 * Uses ProductBoard API v2.
 *
 * All feature data is returned in a single paginated call with fields[]=all:
 *  - fields.name, fields.status, fields.archived, fields.teams (inline)
 *  - fields.<uuid>  for custom fields (CVP, Client Facing)
 *  - relationships.data[] for release and objective links
 *
 * No separate calls needed for component maps, release assignments, or
 * per-objective feature links — all inline on the entity.
 */

import { useState, useCallback } from "react";

// Custom field IDs — from GET /v2/entities/configurations/feature
const CVP_FIELD_ID = "dded54f3-1f7e-4441-a53a-5f8fe5aed578";
const CLIENT_FACING_FIELD_ID = "cc1a2c76-c9ef-44d0-9a01-5fe2b92b9263";

// ─── Generic fetch via proxy ──────────────────────────────────────────────────

async function pbFetch(path) {
  const url = `/api/productboard?path=${encodeURIComponent(path)}`;
  const res = await fetch(url);
  if (!res.ok) {
    let msg = `ProductBoard API error ${res.status}`;
    try {
      const body = await res.json();
      const detail = body.errors?.[0]?.detail || body.error || body.message;
      if (detail) msg += `: ${detail}`;
    } catch (_) {}
    throw new Error(msg);
  }
  return res.json();
}

// ─── Paginated fetch ──────────────────────────────────────────────────────────

async function fetchAllPages(firstPath, onProgress, label) {
  const items = [];
  let nextPath = firstPath;
  let page = 1;

  while (nextPath) {
    if (onProgress) onProgress(`Fetching ${label} (page ${page})...`);
    const response = await pbFetch(nextPath);
    items.push(...(response.data ?? []));

    const next = response.links?.next;
    if (next) {
      try {
        const parsed = new URL(next);
        nextPath = parsed.pathname + parsed.search;
      } catch (_) { nextPath = null; }
    } else {
      nextPath = null;
    }
    page++;
  }

  return items;
}

// ─── Main load ────────────────────────────────────────────────────────────────

async function loadAll(onProgress) {
  onProgress("Loading releases, features, and objectives...");

  const [rawReleases, rawFeatures, rawObjectives] = await Promise.all([
    fetchAllPages("/v2/entities?type[]=release", null, "releases"),
    fetchAllPages("/v2/entities?type[]=feature&type[]=subfeature&fields[]=all", onProgress, "features"),
    fetchAllPages("/v2/entities?type[]=objective", null, "objectives"),
  ]);

  // Build objective id → name map for enriching features
  const objectiveNameMap = {};
  for (const obj of rawObjectives) {
    if (obj.fields?.name) objectiveNameMap[obj.id] = obj.fields.name;
  }

  // Objectives list for the filter UI
  const objectives = rawObjectives
    .map(obj => ({ id: obj.id, name: obj.fields?.name ?? "" }))
    .filter(obj => obj.name);

  // Enrich features — normalise v2 shape to the flat shape App.jsx expects
  const features = rawFeatures.map(f => {
    const rels = f.relationships?.data ?? [];

    // Release: first link→release relationship
    const releaseRel = rels.find(r => r.type === "link" && r.target?.type === "release");

    // Objectives: all link→objective relationships, resolved to names
    const _objectives = rels
      .filter(r => r.type === "link" && r.target?.type === "objective")
      .map(r => objectiveNameMap[r.target.id])
      .filter(Boolean);

    // CVP: HTML string — strip tags
    let _cvp = f.fields?.[CVP_FIELD_ID] ?? null;
    if (_cvp) {
      _cvp = _cvp.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || null;
    }

    return {
      id: f.id,
      name: f.fields?.name ?? "",
      status: f.fields?.status ?? null,        // { id, name } — same shape as v1
      archived: f.fields?.archived ?? false,
      links: f.links ?? {},                     // { html, self }
      _releaseId: releaseRel?.target?.id ?? null,
      _team: f.fields?.teams?.[0]?.name ?? null,
      _cvp,
      _clientFacing: f.fields?.[CLIENT_FACING_FIELD_ID]?.name ?? null,
      _objectives,
    };
  });

  // Normalise and sort releases
  const releases = rawReleases
    .map(r => ({
      id: r.id,
      name: r.fields?.name ?? "",
      // v2 date may be under timeframe or directly on fields
      startDate: r.fields?.timeframe?.startDate ?? r.fields?.startDate ?? null,
      archived: r.fields?.archived ?? false,
    }))
    .sort((a, b) => {
      const da = a.startDate && a.startDate !== "none" ? new Date(a.startDate) : Infinity;
      const db = b.startDate && b.startDate !== "none" ? new Date(b.startDate) : Infinity;
      return da - db;
    });

  console.log(`Loaded ${features.length} features, ${releases.length} releases, ${objectives.length} objectives`);
  return { releases, features, objectives };
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useProductBoard() {
  const [state, setState] = useState({
    status: "idle",
    releases: [],
    features: [],
    objectives: [],
    error: null,
    progress: "",
  });

  const load = useCallback(async () => {
    setState({ status: "loading", releases: [], features: [], objectives: [], error: null, progress: "Connecting..." });
    try {
      const { releases, features, objectives } = await loadAll((msg) =>
        setState((s) => ({ ...s, progress: msg }))
      );
      setState({ status: "success", releases, features, objectives, error: null, progress: "" });
    } catch (err) {
      setState({ status: "error", releases: [], features: [], objectives: [], error: err.message, progress: "" });
    }
  }, []);

  const reset = useCallback(() => {
    setState({ status: "idle", releases: [], features: [], objectives: [], error: null, progress: "" });
  }, []);

  return { ...state, load, reset };
}
