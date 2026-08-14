import { useCallback, useEffect, useRef, useState } from "react";
import { readEmbed } from "./embed";
import { loadSession, type LoadedSession } from "./load/loadSession";
import {
  bundleFromFiles,
  mergeBundles,
  readDroppedFiles,
  shouldMerge,
} from "./load/bundleFiles";
import type { SessionBundle } from "./load/types";
import { filesFromList } from "./shared/collectFiles";
import { DropLanding } from "./shared/DropLanding";
import { PiView } from "./pi/PiView";
import { ClaudeView } from "./claude/ClaudeView";

export function App() {
  const [loaded, setLoaded] = useState<LoadedSession | null>(null);
  const bundleRef = useRef<SessionBundle | null>(null);
  const openRef = useRef<HTMLInputElement>(null);
  const dirRef = useRef<HTMLInputElement>(null);

  const apply = useCallback((incoming: SessionBundle) => {
    const current = bundleRef.current;
    let next = incoming;
    if (current && shouldMerge(current, incoming)) next = mergeBundles(current, incoming);
    else if (current && shouldMerge(incoming, current)) next = mergeBundles(incoming, current);
    bundleRef.current = next;
    setLoaded(loadSession(next));
  }, []);

  const onFiles = useCallback(
    (files: File[]) => {
      void readDroppedFiles(files).then((dropped) => {
        if (!dropped.length) return;
        apply(bundleFromFiles(dropped, "drop"));
      });
    },
    [apply],
  );

  useEffect(() => {
    const embed = readEmbed();
    if (embed && embed.files?.length) {
      const bundle: SessionBundle = { name: embed.name, files: embed.files, source: "embed" };
      bundleRef.current = bundle;
      setLoaded(loadSession(bundle));
    }
  }, []);

  useEffect(() => {
    const el = dirRef.current;
    if (!el) return;
    el.setAttribute("webkitdirectory", "");
    el.setAttribute("directory", "");
  }, []);

  const onPick = (list: FileList | null | undefined) => {
    const files = filesFromList(list);
    if (files.length) onFiles(files);
  };

  return (
    <>
      <input
        ref={openRef}
        type="file"
        accept=".jsonl,.json,.log"
        multiple
        hidden
        onChange={(e) => {
          onPick(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={dirRef}
        type="file"
        multiple
        hidden
        onChange={(e) => {
          onPick(e.target.files);
          e.target.value = "";
        }}
      />
      <DropLanding shown={!loaded} onFiles={onFiles} onOpenFolder={() => dirRef.current?.click()} />
      {loaded?.format === "pi" ? (
        <PiView
          session={loaded.pi}
          onOpen={() => openRef.current?.click()}
          onOpenFolder={() => dirRef.current?.click()}
        />
      ) : null}
      {loaded?.format === "claude" ? (
        <ClaudeView
          session={loaded.claude}
          onOpen={() => openRef.current?.click()}
          onOpenFolder={() => dirRef.current?.click()}
        />
      ) : null}
    </>
  );
}
