// Temporary: does a reader that polls the cache file make the worker's rename fail?
const fs = require("node:fs"), os = require("node:os"), path = require("node:path");
const { Worker } = require("node:worker_threads");
const dir = fs.mkdtempSync(path.join(os.tmpdir(), "diag-"));
const cache = path.join(dir, "cache.json");
const renamer = `
const fs=require("node:fs"),{workerData,parentPort}=require("node:worker_threads");
const codes={};
for(let i=0;i<workerData.times;i++){const t=workerData.cache+".t";fs.writeFileSync(t,"{}");
try{fs.renameSync(t,workerData.cache)}catch(e){codes[e.code]=(codes[e.code]||0)+1}}
parentPort.postMessage(codes);`;
function trial(name, read) {
    return new Promise((done) => {
        fs.writeFileSync(cache, "{}");
        let running = true;
        const w = new Worker(renamer, { eval: true, workerData: { cache, times: 5000 } });
        w.on("message", (codes) => { running = false; console.log(name, "failed renames of 5000:", JSON.stringify(codes)); done(); });
        (function poll() { if (!running) return; for (let i = 0; i < 100; i++) read(); setImmediate(poll); })();
    });
}
(async () => {
    await trial("no reader", () => {});
    await trial("statSync", () => { try { fs.statSync(cache); } catch {} });
    await trial("existsSync", () => fs.existsSync(cache));
    await trial("readFileSync", () => { try { fs.readFileSync(cache); } catch {} });
})();
