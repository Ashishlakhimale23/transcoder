import Redis from "ioredis";
import fs from "fs/promises";
import path from "path";
import { glob } from "glob";

const redis = new Redis("redis://localhost:6379");

async function main() {
  const startTime = Date.now();

  // 1️⃣ Find all chunks
  const chunks = await glob("../../chunks/*.mp4");
  console.log(`Found ${chunks.length} chunks`);

  // 2️⃣ Enqueue jobs
  for (const chunk of chunks) {
    console.log("Adding job:", chunk);
    await redis.rpush("jobs", chunk);
  }

  console.log("Jobs enqueued. Start workers using: node worker.js");

  // 3️⃣ Wait for completion (poll Redis)
  await waitForCompletion(chunks.length);

  const durationMinutes = (Date.now() - startTime) / 60000;
  console.log(`Total time: ${durationMinutes.toFixed(2)} minutes`);

  // 4️⃣ Merge playlists
  await mergePlaylists("output");

  console.log("Final master playlist ready: output/master.m3u8");

  redis.quit();
}

async function waitForCompletion(expectedCount) {
  while (true) {
    const n = await redis.llen("jobs_done");
    if (n >= expectedCount) {
      console.log(" All chunks processed, merging playlists...");
      break;
    }
    process.stdout.write(` Processed ${n}/${expectedCount} chunks...\r`);
    await new Promise((r) => setTimeout(r, 5000));
  }
}

async function mergePlaylists(outputDir) {
  const masterPath = path.join(outputDir, "master.m3u8");
  const files = await glob(path.join(outputDir, "chunk_*/playlist.m3u8"));

  let merged = "";

  for (const file of files) {
    const content = await fs.readFile(file, "utf-8");
    const lines = content.split("\n");
    for (const line of lines) {
      if (line.startsWith("#")) continue; // skip headers
      if (line.trim().length > 0) merged += line + "\n";
    }
  }

  merged += "#EXT-X-ENDLIST\n";
  await fs.writeFile(masterPath, merged);

  console.log(` Master playlist created: ${masterPath}`);
}

// Run
main().catch((err) => {
  console.error(" Error:", err);
  process.exit(1);
});
