import type { DesignGroup, Handheld, Production, PropAsset, Space, Version } from "./model.ts";
import { normalizeHandheld } from "./pose-contacts.js";
import { keyObjectParts, keyObjectRoots } from "./prompts.js";

const normalize = (value: string) => value.normalize("NFKC").toLowerCase().trim();
const ignored = new Set(["a", "an", "the", "of", "on", "in", "and", "with", "for", "left", "right", "front", "rear", "back", "side", "block", "object", "part", "reference", "stand", "seat", "design", "large", "small", "tall", "short", "royal", "stone", "wooden", "wood", "carved", "brass", "bronze", "red", "gold", "blue", "black", "white", "brown"]);
const words = (value: string) => new Set(normalize(value).match(/[\p{L}\p{M}\p{N}]+/gu)?.filter(word => word.length >= 3 && !ignored.has(word)) ?? []);
const designName = (name: string) => name.replace(/\b(left|right)\b/gi, "").replace(/\s+/g, " ").trim();

function stableId(prefix: string, value: string) {
  let hash = 2166136261;
  for (const character of value) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  return prefix + (hash >>> 0).toString(36);
}

export function mergePropAssets(previous: PropAsset[], extracted: (Omit<PropAsset, "handheld"> & { existingId?: string; handheld?: unknown })[], inUse = new Set<string>()) {
  const prior = previous.filter(prop => prop.source !== "location");
  const merged = extracted.map(prop => {
    const matches = prior.filter(item => normalize(item.name) === normalize(prop.name));
    const existing = prior.find(item => item.id && item.id === prop.existingId) ?? (matches.length === 1 ? matches[0] : matches.find(item => item.description === prop.description));
    // Values saved before the source was recorded may be the operator's, so they are kept.
    const manual = existing?.handheldSource === "manual" || Boolean(existing?.handheld && !existing.handheldSource);
    const keep = manual || Boolean(existing?.handheld && inUse.has(existing.id!));
    const handheld: Handheld | undefined = keep ? existing!.handheld : normalizeHandheld(prop.handheld) ?? existing?.handheld;
    const handheldSource = manual ? "manual" as const : handheld ? "ai" as const : undefined;
    return { ...(handheld ? { handheld } : {}), ...(handheldSource ? { handheldSource } : {}), ...(existing?.reference ? { reference: existing.reference } : {}), name: prop.name, description: prop.description, id: existing?.id ?? stableId("prop-", normalize(prop.name) + "\n" + prop.description) };
  });
  const retained = prior.filter(prop => prop.id && (prop.reference || inUse.has(prop.id)) && !merged.some(item => item.id === prop.id));
  return [...new Map<string | undefined, PropAsset>([...merged, ...retained].map(prop => [prop.id, prop])).values()];
}

/** The single image in use for this prop across the locations, if they agree on one. */
export function approvedLocationReference(production: Production, propId: string) {
  const assets = production.locations.flatMap(location => location.versions.flatMap(version => version.keyObjects?.[propId] ?? [])).filter(asset => asset.approved && asset.image.path);
  return new Set(assets.map(asset => asset.image.path)).size === 1 ? assets[0] : undefined;
}

export function validatedDesignGroups(space: Space, raw: unknown) {
  const roots = new Set(keyObjectRoots(space).map(part => part.id));
  const groups: DesignGroup[] = [];
  const warnings: string[] = [];
  const used = new Set<string>();
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const rootIds = Array.isArray(item?.rootIds) ? [...new Set<string>(item.rootIds)] : [];
      if (typeof item?.name !== "string" || !item.name.trim() || typeof item.description !== "string" ||
        !rootIds.length || rootIds.some(id => !roots.has(id) || used.has(id))) {
        warnings.push("Unresolved key object design group: " + (item?.name ?? "unknown") + ".");
        continue;
      }
      groups.push({ name: item.name, description: item.description, rootIds, aliases: Array.isArray(item.aliases) ? item.aliases.filter((alias: unknown) => typeof alias === "string").slice(0, 6) : [] });
      rootIds.forEach(id => used.add(id));
    }
  }
  return { groups, warnings };
}

type Candidate = DesignGroup & { important: boolean };
export function objectDesignGroups(version: Version): Candidate[] {
  const roots = keyObjectRoots(version.space);
  const explicit = validatedDesignGroups(version.space, version.designGroups).groups;
  const groups: Candidate[] = explicit.map(group => ({ ...group, important: true }));
  const assigned = new Set(explicit.flatMap(group => group.rootIds));
  const byDesign = new Map<string, Candidate>();
  const detailWords = words((version.space.unsupportedDetails ?? []).join(" "));
  for (const part of roots) {
    if (assigned.has(part.id)) continue;
    const name = designName(part.name);
    const assembly = keyObjectParts(version.space, part.id);
    const signature = JSON.stringify(assembly.map(item => [designName(item.name).toLowerCase(), item.kind, item.shape, item.dimensions, item.color, item.materialIndex]).sort());
    const key = signature;
    const group: Candidate = byDesign.get(key) ?? { name, description: assembly.map(item => [item.name, item.note].filter(Boolean).join(" — ")).join("; "), rootIds: [], important: false };
    group.rootIds.push(part.id);
    byDesign.set(key, group);
  }
  for (const group of byDesign.values()) {
    group.important = group.rootIds.length > 1 && [...words(group.name)].some(word => detailWords.has(word));
    groups.push(group);
  }
  return groups.flatMap<Candidate>(group => {
    const legacy = group.rootIds.filter(id => version.keyObjects?.[id]?.image.path);
    const paths = new Set(legacy.map(id => version.keyObjects![id].image.path));
    if (paths.size <= 1) return [{ ...group, important: group.important || legacy.length > 0 }];
    return group.rootIds.map(id => {
      const part = roots.find(item => item.id === id)!;
      return { name: part.name, description: part.name, rootIds: [id], important: true };
    });
  });
}

function matchScore(prop: PropAsset, group: DesignGroup) {
  if ([group.name, ...(group.aliases ?? [])].some(name => normalize(prop.name) === normalize(name))) return 100;
  const name = words(prop.name);
  const description = words(prop.description);
  const matches = [...words([group.name, ...(group.aliases ?? [])].join(" "))];
  return matches.reduce((score, word) => score + (name.has(word) ? 5 : description.has(word) ? 1 : 0), 0);
}

export function associateProps(production: Production): Production {
  const props = production.props.filter(prop => prop.source !== "location").map(prop => ({
    ...prop, id: prop.id ?? stableId("prop-", normalize(prop.name) + "\n" + prop.description), associationWarning: undefined as string | undefined,
  }));
  const visual = new Map<string, PropAsset>();
  const records = production.locations.flatMap(location => location.versions.map(version => ({
    locationId: location.id, version, groups: objectDesignGroups(version), associations: {} as Record<string, string[]>, images: { ...version.keyObjects },
  })));
  const claimed = new Map<typeof records[number], Set<string>>();
  for (const record of records) claimed.set(record, new Set());

  const proposals = props.map(prop => {
    const matches = records.flatMap(record => {
      const saved = record.version.propAssociations?.[prop.id];
      const roots = new Set(keyObjectRoots(record.version.space).map(part => part.id));
      if (saved?.length && saved.every(id => roots.has(id))) return [{ record, rootIds: saved, score: 1000 }];
      const ranked = record.groups.map(group => ({ rootIds: group.rootIds, score: matchScore(prop, group) })).filter(item => item.score > 0);
      const maximum = Math.max(0, ...ranked.map(item => item.score));
      return ranked.filter(item => item.score === maximum).map(item => ({ record, ...item }));
    });
    const locationIds = new Set(matches.map(item => item.record.locationId));
    const unique = locationIds.size === 1 && matches.every(item => matches.filter(other => other.record === item.record).length === 1);
    return { prop, matches, unique };
  });
  for (const { prop, matches, unique } of proposals) {
    const conflict = proposals.some(other => other.prop !== prop && other.unique && other.matches.some(candidate =>
      matches.some(match => match.record === candidate.record && match.rootIds.some(id => candidate.rootIds.includes(id)))));
    if (!unique || conflict) {
      prop.associationWarning = matches.length ? "Multiple possible 3D objects; association needs review." : "No confirmed object in an approved location.";
      continue;
    }
    for (const { record, rootIds } of matches) {
      record.associations[prop.id] = [...rootIds];
      rootIds.forEach(id => claimed.get(record)!.add(id));
    }
  }

  for (const record of records) {
    for (const group of record.groups) {
      if (!group.important || group.rootIds.some(id => claimed.get(record)!.has(id))) continue;
      const id = stableId("visual-", record.locationId + "\n" + [...group.rootIds].sort().join("|"));
      if (!visual.has(id)) visual.set(id, { id, name: group.name, description: group.description, source: "location" });
      record.associations[id] = [...group.rootIds];
      group.rootIds.forEach(root => claimed.get(record)!.add(root));
    }
    for (const [id, roots] of Object.entries(record.associations)) {
      if (record.images[id]) continue;
      const prior = roots.map(root => record.images[root]).filter(Boolean);
      if (prior.length && new Set(prior.map(asset => asset.image.path)).size === 1) {
        record.images[id] = { image: prior[0].image, approved: prior.every(asset => asset.approved) };
      }
    }
  }
  return { ...production, props: [...props, ...visual.values()], locations: production.locations.map(location => ({
    ...location, versions: location.versions.map(version => {
      const record = records.find(item => item.locationId === location.id && item.version === version)!;
      return { ...version, propAssociations: record.associations, keyObjects: record.images };
    }),
  })) };
}
