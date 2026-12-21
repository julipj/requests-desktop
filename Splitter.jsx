import React from "react";

// Store only layout preferences, never request or workspace content.
export function Splitter({ sidebar = false }) {
  const ref = React.useRef(null);
  React.useLayoutEffect(() => {
    const el = ref.current,
      host = el.parentElement,
      panel = el.previousElementSibling;
    let axis, key, start, size, min, max, total, drag;
    const clamp = (v) => Math.min(max, Math.max(min, v));
    function apply(v, remember) {
      const n = clamp(Math.round(v));
      panel.style[axis] = n + "px";
      el.setAttribute("aria-valuenow", n);
      el.setAttribute("aria-valuetext", n + " pixels");
      if (remember) localStorage.setItem(key, String(sidebar ? n : n / total));
    }
    function layout() {
      axis =
        getComputedStyle(host).flexDirection === "row" ? "width" : "height";
      const horizontal = axis === "width";
      key = "relay.layout." + (sidebar ? "tree" : axis);
      total = host.getBoundingClientRect()[axis];
      if (!total) return;
      const previous = Number(localStorage.getItem(key));
      min = sidebar
        ? 206
        : horizontal
          ? 350
          : Math.min(216, Math.floor(total * 0.55));
      max = Math.max(
        min,
        sidebar
          ? Math.min(500, Math.round(total * 0.39))
          : total - (horizontal ? 330 : 142),
      );
      el.dataset.axis = axis;
      el.setAttribute(
        "aria-orientation",
        horizontal ? "vertical" : "horizontal",
      );
      el.setAttribute("aria-valuemin", min);
      el.setAttribute("aria-valuemax", max);
      panel.style[horizontal ? "height" : "width"] = "";
      apply(
        sidebar
          ? previous || Math.min(262, total * 0.225)
          : (previous || 0.51) * total,
      );
    }
    function point(e) {
      return axis === "width" ? e.clientX : e.clientY;
    }
    function down(e) {
      if (e.button !== 0) return;
      el.setPointerCapture(e.pointerId);
      drag = e.pointerId;
      start = point(e);
      size = panel.getBoundingClientRect()[axis];
      el.classList.add("dragging");
    }
    function move(e) {
      if (drag === e.pointerId) apply(size + point(e) - start, true);
    }
    function end() {
      drag = null;
      el.classList.remove("dragging");
    }
    function reset() {
      localStorage.removeItem(key);
      layout();
    }
    function keyboard(e) {
      const [back, next] =
        axis === "width"
          ? ["ArrowLeft", "ArrowRight"]
          : ["ArrowUp", "ArrowDown"];
      if (![back, next, "Home", "End", "Enter"].includes(e.key)) return;
      e.preventDefault();
      if (e.key === "Enter") return reset();
      apply(
        e.key === "Home"
          ? min
          : e.key === "End"
            ? max
            : panel.getBoundingClientRect()[axis] +
              (e.key === back ? -1 : 1) * (e.shiftKey ? 40 : 10),
        true,
      );
    }
    const observer = new ResizeObserver(layout);
    observer.observe(host);
    layout();
    const events = {
      pointerdown: down,
      pointermove: move,
      lostpointercapture: end,
      dblclick: reset,
      keydown: keyboard,
    };
    for (const [k, f] of Object.entries(events)) el.addEventListener(k, f);
    return () => {
      observer.disconnect();
      for (const [k, f] of Object.entries(events)) el.removeEventListener(k, f);
      panel.style.width = "";
      panel.style.height = "";
    };
  }, []);
  return (
    <div
      ref={ref}
      className="splitHandle"
      role="separator"
      aria-label={sidebar ? "Resize sidebar" : "Resize response"}
      tabIndex={0}
      title="Drag or use arrow keys to resize · Double-click to reset"
    />
  );
}
