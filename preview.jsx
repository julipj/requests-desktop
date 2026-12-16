import React, { useEffect, useRef, useState } from "react";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
function Pdf({ binary }) {
  const ref = useRef(null),
    [doc, set] = useState(null),
    [page, go] = useState(1),
    [issue, fail] = useState("");
  useEffect(() => {
    let task,
      off = false;
    import("pdfjs-dist/build/pdf.mjs")
      .then(async (lib) => {
        if (off) return;
        lib.GlobalWorkerOptions.workerSrc = worker;
        task = lib.getDocument({
          data: Uint8Array.fromBase64(binary),
          isEvalSupported: false,
          enableXfa: false,
        });
        const pdf = await task.promise;
        if (!off) set(pdf);
      })
      .catch((e) => {
        if (!off) fail(e.message);
      });
    return () => {
      off = true;
      task?.destroy();
    };
  }, [binary]);
  useEffect(() => {
    if (!doc) return;
    let off = false,
      render;
    doc
      .getPage(page)
      .then((p) => {
        if (off) return;
        const natural = p.getViewport({ scale: 1 }),
          viewport = p.getViewport({
            scale: Math.min(
              1.4,
              2400 / Math.max(natural.width, natural.height),
            ),
          });
        const canvas = ref.current;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        render = p.render({ canvas, viewport });
        return render.promise;
      })
      .catch((e) => {
        if (!off) fail(e.message);
      });
    return () => {
      off = true;
      render?.cancel();
    };
  }, [page, doc]);
  return (
    <div>
      {issue ? (
        <p>{issue}</p>
      ) : doc ? (
        <div className="bar">
          <button disabled={page <= 1} onClick={() => go(page - 1)}>
            Previous
          </button>
          {page} / {doc.numPages}
          <button disabled={page >= doc.numPages} onClick={() => go(page + 1)}>
            Next
          </button>
        </div>
      ) : (
        <p>Loading document…</p>
      )}
      <canvas style={{ maxWidth: "100%" }} ref={ref} />
    </div>
  );
}
export function Preview({ type, text, binary }) {
  if (type === "text/html")
    return (
      <iframe
        title="HTML preview"
        sandbox=""
        referrerPolicy="no-referrer"
        style={{
          width: "100%",
          height: "100%",
          minHeight: 240,
          background: "white",
          border: 0,
        }}
        srcDoc={
          `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>a{pointer-events:none}</style>` +
          text.replace(/<meta\b[^>]*>/gi, "")
        }
      />
    );
  if (type === "application/pdf") return <Pdf binary={binary} />;
  const src = "data:" + type + ";base64," + binary;
  if (type.startsWith("audio/")) return <audio controls src={src} />;
  if (type.startsWith("video/"))
    return <video controls style={{ maxWidth: "100%" }} src={src} />;
  return <img alt="Response preview" src={src} />;
}
