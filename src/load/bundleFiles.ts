import type { EmbeddedFile, SessionBundle } from "./types";

export type DroppedFile = {
  name: string;
  path: string;
  text: string;
  lastModified?: number;
};

const AGENT_JSONL = /^agent-(.+)\.jsonl$/i;
const AGENT_META = /^agent-(.+)\.meta\.json$/i;
const SIDECAR_JSONL = /(?:^|\/)subagents\/agent-([^/]+)\.jsonl$/i;
const SIDECAR_META = /(?:^|\/)subagents\/agent-([^/]+)\.meta\.json$/i;

function norm(path: string): string {
  return path.replaceAll("\\", "/");
}

function sessionStemFrom(path: string): string | undefined {
  const m = norm(path).match(/(?:^|\/)([^/]+)\/subagents\/agent-[^/]+\.(?:jsonl|meta\.json)$/i);
  return m?.[1];
}

function sidecarId(path: string, name: string): string | undefined {
  return SIDECAR_JSONL.exec(norm(path))?.[1] ?? AGENT_JSONL.exec(name)?.[1];
}

function metaId(path: string, name: string): string | undefined {
  return SIDECAR_META.exec(norm(path))?.[1] ?? AGENT_META.exec(name)?.[1];
}

function isParentJsonl(path: string, name: string): boolean {
  if (!/\.(jsonl|log)$/i.test(name)) return false;
  if (sidecarId(path, name)) return false;
  if (/\/subagents\//i.test(norm(path))) return false;
  return true;
}

export async function readDroppedFiles(files: Iterable<File>): Promise<DroppedFile[]> {
  const out: DroppedFile[] = [];
  for (const f of files) {
    if (!/\.(jsonl|json|log)$/i.test(f.name)) continue;
    const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
    out.push({
      name: f.name,
      path: rel && rel.length ? rel : f.name,
      text: await f.text(),
      lastModified: f.lastModified,
    });
  }
  return out;
}

export function bundleFromFiles(
  files: DroppedFile[],
  source: SessionBundle["source"] = "drop",
): SessionBundle {
  if (!files.length) return { name: "empty", files: [], source };

  const metas = new Map<string, Record<string, unknown>>();
  const sidecars: { file: DroppedFile; agentId: string }[] = [];
  const parents: DroppedFile[] = [];

  for (const f of files) {
    const mid = metaId(f.path, f.name);
    if (mid) {
      try {
        const parsed = JSON.parse(f.text) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          metas.set(mid, parsed as Record<string, unknown>);
        }
      } catch {
        /* ignore broken meta */
      }
      continue;
    }
    const sid = sidecarId(f.path, f.name);
    if (sid) {
      sidecars.push({ file: f, agentId: sid });
      continue;
    }
    if (isParentJsonl(f.path, f.name)) parents.push(f);
  }

  const score = (p: DroppedFile) => {
    const stem = p.name.replace(/\.(jsonl|log)$/i, "");
    return sidecars.filter((s) => {
      const st = sessionStemFrom(s.file.path);
      return !st || st === stem;
    }).length;
  };

  parents.sort((a, b) => {
    const ds = score(b) - score(a);
    if (ds) return ds;
    return (b.lastModified ?? 0) - (a.lastModified ?? 0);
  });

  const parent = parents[0];
  if (!parent) {
    const first = sidecars[0];
    if (!first) {
      const f = files[0];
      return { name: f.name, files: [{ role: "parent", name: f.name, text: f.text }], source };
    }
    return {
      name: first.file.name,
      files: sidecars.map(({ file, agentId }) => ({
        role: "sidecar" as const,
        name: file.name,
        text: file.text,
        agentId,
        meta: metas.get(agentId),
        path: file.path,
      })),
      source,
    };
  }

  const stem = parent.name.replace(/\.(jsonl|log)$/i, "");
  const embedded: EmbeddedFile[] = [
    { role: "parent", name: parent.name, text: parent.text, path: parent.path },
  ];
  for (const { file, agentId } of sidecars) {
    const st = sessionStemFrom(file.path);
    if (st && st !== stem) continue;
    embedded.push({
      role: "sidecar",
      name: file.name,
      text: file.text,
      agentId,
      meta: metas.get(agentId),
      path: file.path,
    });
  }
  return { name: parent.name, files: embedded, source };
}

export function parentStem(bundle: SessionBundle): string | undefined {
  const parent = bundle.files.find((f) => f.role === "parent");
  return parent?.name.replace(/\.(jsonl|log)$/i, "");
}

export function sidecarSessionStem(file: { path?: string; name: string }): string | undefined {
  return sessionStemFrom(file.path || file.name);
}

export function shouldMerge(current: SessionBundle, incoming: SessionBundle): boolean {
  const extra = incoming.files.filter((f) => f.role === "sidecar");
  if (!extra.length) return false;
  const curParent = current.files.find((f) => f.role === "parent");
  const inParent = incoming.files.find((f) => f.role === "parent");
  if (inParent && curParent && inParent.name !== curParent.name) return false;
  const stem = parentStem(current);
  if (stem) {
    const matching = extra.filter((f) => {
      const st = sidecarSessionStem(f);
      return !st || st === stem;
    });
    if (!matching.length) return false;
  }
  return true;
}

export function mergeBundles(base: SessionBundle, extra: SessionBundle): SessionBundle {
  const files = [...base.files];
  const index = new Map<string, number>();
  files.forEach((f, i) => index.set(f.agentId || `${f.role}:${f.name}`, i));
  const stem = parentStem(base);
  for (const f of extra.files) {
    if (f.role === "parent") continue;
    const st = sidecarSessionStem(f);
    if (stem && st && st !== stem) continue;
    const key = f.agentId || `${f.role}:${f.name}`;
    const at = index.get(key);
    if (at === undefined) {
      index.set(key, files.length);
      files.push(f);
    } else {
      files[at] = f;
    }
  }
  return { ...base, files };
}
