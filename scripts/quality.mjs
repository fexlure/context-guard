// Fixed diagnostic fixtures, no project access or model calls.
import { readFileSync } from "node:fs"
import { execFileSync } from "node:child_process"
const samples = [
  ["pytest", "4 passed", 0, "REPORTED PASS"],
  ["pytest", "3 passed, 1 skipped", 0, "SKIP/PARTIAL"],
  ["npm test", "1 failed", 0, "FAIL"],
  ["node --test", "# pass 2\n# fail 0", 1, "FAIL"],
  ["cargo test | tail", "8 passed", 0, "UNVERIFIED"],
  ["go test ./...", "? server [no test files]", 0, "NO TESTS"],
  [
    "go test -v ./...",
    "--- PASS: A (0s)\n? api [no test files]",
    0,
    "SKIP/PARTIAL",
  ],
  ["pytest", "no tests ran", 5, "NO TESTS"],
  ["node e2e-test.mjs", "2 passed", 0, "script UNVERIFIED"],
  ["npx playwright test", "2 passed (1s)", 0, "playwright REPORTED PASS"],
  ["npx playwright test --list", "2 passed", 0, "UNVERIFIED"],
  ["tsc --noEmit", "", 0, "BUILD OK"],
]
const path = "plugins/concise-compaction.js"
for (const tag of ["v1.0.0", "v2.0.2", "working-tree"]) {
  const code = (
    tag === "working-tree"
      ? readFileSync(path, "utf8")
      : execFileSync("git", ["show", tag + ":" + path], { encoding: "utf8" })
  ).replace(
    'import { Plugin } from "@opencode/plugin"',
    "const Plugin={define:x=>x}",
  )
  const { testEvidence } = await import(
    "data:text/javascript;base64," + Buffer.from(code).toString("base64")
  )
  const failed = samples.filter(
    ([cmd, text, exit, status]) =>
      !testEvidence(cmd, text, exit)?.includes(status),
  )
  console.log(
    tag,
    samples.length - failed.length,
    "/",
    samples.length,
    "unmatched:",
    failed.map((x) => x[0]),
  )
  if (tag === "working-tree" && failed.length) process.exitCode = 1
}
