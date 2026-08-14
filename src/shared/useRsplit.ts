import { useEffect, type RefObject } from "react";

/** Draggable split between two flex children. Fraction 0.15–0.85 of the pane height. */
export function useRsplit(
  splitRef: RefObject<HTMLElement | null>,
  paneRef: RefObject<HTMLElement | null>,
  topRef: RefObject<HTMLElement | null>,
  botRef: RefObject<HTMLElement | null>,
): void {
  useEffect(() => {
    const rsplit = splitRef.current;
    const pane = paneRef.current;
    const top = topRef.current;
    const bot = botRef.current;
    if (!rsplit || !pane || !top || !bot) return;

    const onDown = (e: PointerEvent) => {
      e.preventDefault();
      rsplit.setPointerCapture(e.pointerId);
      rsplit.classList.add("on");
      document.body.style.userSelect = "none";
      const move = (ev: PointerEvent) => {
        const r = pane.getBoundingClientRect();
        const f = Math.min(0.85, Math.max(0.15, (ev.clientY - r.top) / r.height));
        top.style.flexGrow = String(f * 100);
        bot.style.flexGrow = String((1 - f) * 100);
      };
      const up = () => {
        rsplit.classList.remove("on");
        document.body.style.userSelect = "";
        rsplit.removeEventListener("pointermove", move);
        rsplit.removeEventListener("pointerup", up);
      };
      rsplit.addEventListener("pointermove", move);
      rsplit.addEventListener("pointerup", up);
    };

    rsplit.addEventListener("pointerdown", onDown);
    return () => rsplit.removeEventListener("pointerdown", onDown);
  }, [splitRef, paneRef, topRef, botRef]);
}
