const { execFileSync } = require("node:child_process");
const git = (...args) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const forbidden =
  /(?:^|\/)(?:\.env(?!\.example$)(?:\..*)?|\.npmrc|(?:node_modules|\.smoke|release|dist|certs|backups|captures|exports|secrets|local-data)\/.*)$|\.(?:pem|pfx|p12|p8|cer|key|crt|jks|keystore|har|db(?:-.*)?|sqlite\d*|relay|relaybackup|partial|exe|msi|postman_[^.]+\.json)$/i;
const literal =
  /-----BEGIN (?:[\w ]+ )?PRIVATE KEY-----|(?:gh[pousr]_|github_pat_)[a-zA-Z0-9_]{35,}|AKIA[A-Z0-9]{16}|(?:WIN_CSC_KEY_PASSWORD|CSC_KEY_PASSWORD)\s*=\s*['"][^'"]{4,}['"]/;
const entries = git("ls-files", "--stage", "-z").split("\0").filter(Boolean);
const names = new Set(
  git("log", "--all", "--name-only", "--format=", "-z")
    .split("\0")
    .filter(Boolean),
);
const blobs = new Map();
for (const entry of entries) {
  const i = entry.indexOf("\t"),
    [mode, id, stage] = entry.slice(0, i).split(" "),
    file = entry.slice(i + 1);
  if (!["100644", "100755"].includes(mode) || stage !== "0")
    throw Error("Review index entry " + file);
  names.add(file);
  blobs.set(id, file);
}
for (const line of git("rev-list", "--all", "--objects").split("\n")) {
  const i = line.indexOf(" ");
  if (i > 0) blobs.set(line.slice(0, i), line.slice(i + 1));
}
const problems = [...names].filter((f) => forbidden.test(f));
problems.push(
  ...git("ls-files", "--cached", "--ignored", "--exclude-from=.gitignore", "-z")
    .split("\0")
    .filter(Boolean),
);
const ids = [...blobs.keys()];
for (let i = 0; i < ids.length; i += 40) {
  const data = execFileSync("git", ["cat-file", "--batch"], {
    input: ids.slice(i, i + 40).join("\n") + "\n",
    maxBuffer: 64 * 1024 * 1024,
  });
  let pos = 0;
  while (pos < data.length) {
    const end = data.indexOf(10, pos);
    if (end < 0) throw Error("Cannot read git objects");
    const [id, type, size] = data.toString("utf8", pos, end).split(" ");
    if (!Number.isSafeInteger(+size)) throw Error("Missing git object");
    pos = end + 1;
    if (
      type === "blob" &&
      literal.test(data.toString("utf8", pos, pos + Number(size)))
    )
      problems.push(blobs.get(id));
    pos += Number(size) + 1;
  }
}
if (
  git("log", "--all", "--format=%ae%n%ce")
    .split("\n")
    .some((x) => x && !x.endsWith("@users.noreply.github.com"))
)
  console.warn(
    "Git author or committer addresses are visible in history. Review before publishing.",
  );
if (problems.length) {
  console.error("Review sensitive paths or credentials in", [
    ...new Set(problems),
  ]);
  process.exitCode = 1;
} else
  console.log(
    entries.length +
      " indexed files checked. Historical filenames and file contents checked. No blocked patterns.",
  );
