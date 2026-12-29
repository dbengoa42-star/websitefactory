/** Proceso independiente para servidores propios: `npm run worker`. */
import "dotenv/config";
process.env.AWF_WORKER = "1";

const { tick } = await import("./server/jobs/tick");
let stop = false;
for (const s of ["SIGINT", "SIGTERM"] as const) process.on(s, () => { stop = true; });
console.log("Worker en marcha");
while (!stop) {
  await tick(300_000).catch((e) => console.error("tick", e));
  if (!stop) await new Promise((r) => setTimeout(r, 5000));
}
process.exit(0);
