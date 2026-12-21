// Detection is a presentation hint. Never reserialize the user's payload.
export function detectRaw(text = "") {
  const start = text.trimStart();
  if (
    !start ||
    /^[{[]/.test(start) ||
    /^(".*"|true|false|null|-?\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*$/is.test(start)
  )
    return "json";
  if (/^<(?:!doctype\s+html|html\b|body\b|div\b|head\b)/i.test(start))
    return "html";
  if (/^<\??[a-z]/i.test(start)) return "xml";
  return "text";
}
export function rawOptions(body, language = "auto") {
  const auto = language === "auto";
  const raw = {
    ...body.options?.raw,
    language: auto ? detectRaw(body.raw) : language,
  };
  if (auto) raw.relayAuto = true;
  else delete raw.relayAuto;
  return { ...body.options, raw };
}
