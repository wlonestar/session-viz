const SKIP_DIRS = new Set(["node_modules", ".git", ".venv", "dist", "__pycache__"]);

type Entry = FileSystemEntry & {
  file?: (ok: (f: File) => void, err?: (e: Error) => void) => void;
  createReader?: () => FileSystemDirectoryReader;
};

function withPath(file: File, path: string): File {
  const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
  if (rel) return file;
  try {
    Object.defineProperty(file, "webkitRelativePath", { value: path });
  } catch {
    /* some browsers freeze File */
  }
  return file;
}

async function walkEntry(entry: Entry, prefix: string, out: File[]): Promise<void> {
  if (!entry) return;
  if (entry.isFile) {
    const file = await new Promise<File>((resolve, reject) => {
      if (!entry.file) return reject(new Error("not a file"));
      entry.file(resolve, reject);
    });
    out.push(withPath(file, prefix + file.name));
    return;
  }
  if (!entry.isDirectory || SKIP_DIRS.has(entry.name) || !entry.createReader) return;
  const reader = entry.createReader();
  const nextPrefix = prefix + entry.name + "/";
  const readBatch = async (): Promise<void> => {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => {
      reader.readEntries(resolve, reject);
    });
    if (!batch.length) return;
    await Promise.all(batch.map((e) => walkEntry(e as Entry, nextPrefix, out)));
    await readBatch();
  };
  await readBatch();
}

export async function filesFromDataTransfer(dt: DataTransfer): Promise<File[]> {
  const items = dt.items ? Array.from(dt.items) : [];
  const out: File[] = [];
  const jobs: Promise<void>[] = [];
  for (const item of items) {
    const entry = item.webkitGetAsEntry?.() as Entry | null;
    if (entry) jobs.push(walkEntry(entry, "", out));
  }
  if (jobs.length) {
    await Promise.all(jobs);
    if (out.length) return out;
  }
  return Array.from(dt.files);
}

export function filesFromList(list: FileList | null | undefined): File[] {
  return list ? Array.from(list) : [];
}
