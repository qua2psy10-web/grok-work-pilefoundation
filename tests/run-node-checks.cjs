const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.join(__dirname, "..");
const files = [
  "js/namespace.js",
  "js/format.js",
];

const context = { window: {}, console };
context.window = context;
vm.createContext(context);

for (const f of files) {
  const code = fs.readFileSync(path.join(root, f), "utf8");
  vm.runInContext(code, context, { filename: f });
}

const PF = context.window.PileFoundation;
let failed = 0;

function assert(name, cond, detail) {
  if (cond) {
    console.log("PASS —", name, detail || "");
  } else {
    console.error("FAIL —", name, detail || "");
    failed += 1;
  }
}

function approx(a, b, tol) {
  return Math.abs(a - b) <= (tol ?? 1e-6);
}

if (!PF) {
  console.error("FAIL — PileFoundation missing");
  process.exit(1);
}

assert("namespace exists", typeof PF === "object");
assert("format.num 12.345 → 12.35", PF.format.num(12.345, 2) === "12.35" || PF.format.num(12.345, 2).includes("12.35"));
assert("format.okNg true", PF.format.okNg(true) === "OK");
assert("format.okNg false", PF.format.okNg(false) === "NG");
assert("format.num NaN", PF.format.num(NaN) === "—");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("All checks passed");
