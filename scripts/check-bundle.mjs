// Fails when the committed bundle in extension/ does not match a fresh build of src/.
// package.json "main" loads extension/index.js, so a stale bundle runs old code.
import { execFileSync } from "node:child_process";
execFileSync(process.execPath, ["scripts/build.mjs"], { stdio: "inherit" });
const drift = execFileSync("git", ["status", "--porcelain", "--", "extension"], { encoding: "utf8" });
if (drift) {
  console.error(
    `extension/ is out of date with src/:\n${drift}` +
      "The committed bundle is what VS Code loads. Run `npm run build` and commit extension/.",
  );
  process.exit(1);
}
console.log("extension/ matches src/.");
