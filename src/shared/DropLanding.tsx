import { useEffect, useRef, useState, type ReactNode } from "react";
import { filesFromDataTransfer, filesFromList } from "./collectFiles";

export function DropLanding(props: {
  shown: boolean;
  onFiles: (files: File[]) => void;
  onOpenFolder?: () => void;
}): ReactNode {
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const { shown, onFiles } = props;

  useEffect(() => {
    const onOver = (e: DragEvent) => e.preventDefault();
    const onDrop = (e: DragEvent) => {
      e.preventDefault();
      if (shown) return;
      const dt = e.dataTransfer;
      if (!dt) return;
      void filesFromDataTransfer(dt).then((files) => {
        if (files.length) onFiles(files);
      });
    };
    window.addEventListener("dragover", onOver);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragover", onOver);
      window.removeEventListener("drop", onDrop);
    };
  }, [shown, onFiles]);

  if (!shown) return null;

  return (
    <div id="drop">
      <div className="intro">
        <div className="logo">
          session<b>-viz</b> <span>· local replay</span>
        </div>
        <p>
          Replay a coding-agent session locally. Pi sessions become a ReAct state
          machine; Claude Code sessions become an agent tree plus turn list. No
          upload, no storage.
        </p>
      </div>
      <div
        className={"box" + (over ? " over" : "")}
        id="dropbox"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void filesFromDataTransfer(e.dataTransfer).then((files) => {
            if (files.length) onFiles(files);
          });
        }}
      >
        <b>drop a session jsonl or its folder</b>
        or click to browse · files stay local, nothing is uploaded
        <div className="hint">
          Claude sidecars live in <code>&lt;session&gt;/subagents/</code>
          {props.onOpenFolder ? (
            <>
              {" · "}
              <button
                type="button"
                className="link"
                onClick={(e) => {
                  e.stopPropagation();
                  props.onOpenFolder?.();
                }}
              >
                choose a folder
              </button>
            </>
          ) : null}
        </div>
      </div>
      <div className="paths">
        pi · ~/.pi/agent/sessions/&lt;cwd&gt;/&lt;timestamp&gt;.jsonl
        <br />
        claude · ~/.claude/projects/&lt;cwd&gt;/&lt;session-uuid&gt;.jsonl
        <br />
        sidecars · ~/.claude/projects/&lt;cwd&gt;/&lt;session-uuid&gt;/subagents/
      </div>
      <input
        ref={inputRef}
        type="file"
        accept=".jsonl,.json,.log"
        multiple
        hidden
        onChange={(e) => {
          const files = filesFromList(e.target.files);
          if (files.length) onFiles(files);
          e.target.value = "";
        }}
      />
    </div>
  );
}
