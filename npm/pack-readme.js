// npm always packs the root README.md, so the short one for npm takes its place while packing.
//
// Usage: node npm/pack-readme.js swap      puts npm/README.md in its place
//        node npm/pack-readme.js restore   puts it back
"use strict";
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const readme = path.join(root, "README.md");
const mainReadmeWhilePacking = path.join(root, ".ignore", "README.md");

if (process.argv[2] === "swap") {
    if (fs.existsSync(mainReadmeWhilePacking)) {
        console.error(`An earlier pack failed: move ${mainReadmeWhilePacking} back to ${readme} first.`);
        process.exit(1);
    }
    fs.mkdirSync(path.dirname(mainReadmeWhilePacking), { recursive: true });
    fs.copyFileSync(readme, mainReadmeWhilePacking);
    fs.copyFileSync(path.join(root, "npm", "README.md"), readme);
} else {
    fs.renameSync(mainReadmeWhilePacking, readme);
}
