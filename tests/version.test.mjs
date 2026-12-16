import { readFileSync } from "node:fs"
import assert from "node:assert/strict"
import test from "node:test"

const read = name => readFileSync(new URL("../" + name, import.meta.url), "utf8")
test("Package, lockfile, latest changelog and translated guides agree", () => {
  const { version } = JSON.parse(read("package.json"))
  const lock = JSON.parse(read("package-lock.json"))
  assert.match(version, /^\d+\.\d+\.\d+$/)
  assert.equal(lock.version, version)
  assert.equal(lock.packages[""].version, version)
  const log = read("CHANGELOG.md")
  assert.equal(log.match(/^## \[([\d.]+)\]/m)?.[1], version)
  assert.ok(log.includes("/releases/tag/v" + version))
  for (const name of ["README.md", "README.ru.md", "README.zh-CN.md"]) {
    assert.ok(read(name).includes("[v" + version + " · "))
  }
})
