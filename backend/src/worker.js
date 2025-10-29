import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import Redis from "ioredis";
import fs from "fs";
import path from "path";

// ✅ Connect to Redis
const redis = new Redis("redis://localhost:6379");

console.log("Worker started...");
ffmpeg.setFfmpegPath(ffmpegInstaller.path);
async function startWorker() {
  while (true) {
    const chunk = await redis.lpop("jobs");
    if (!chunk) {
      console.log("No jobs left. Exiting.");
      break;
    }

    console.log("Processing:", chunk);
    await processChunk(chunk);
    await redis.rpush("jobs_done", chunk);
  }
}

async function processChunk(chunkPath) {
  const base = path.basename(chunkPath);
  const name = base.replace(path.extname(base), "");
  const outDir = path.join("output", `chunk_${name}`);

  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  return new Promise((resolve, reject) => {
    for (const width of [360, 720]) {
      ffmpeg(chunkPath)
        .outputOptions([
          "-c:v libx264",
          "-preset veryfast",
          "-movflags +faststart",
          "-crf 18",
          "-c:a aac",
          "-f hls",
          "-hls_time 10",
          "-hls_list_size 0",
        ])
        .output(`./${outDir}/${width}p.m3u8`)
        .videoFilter(`scale=${width}:-2:flags=lanczos`) // Scale width and maintain aspect ratio

        .on("start", (cmd) => console.log("▶️ Running FFmpeg:", cmd))
        .on("progress", (progress) => {
          process.stdout.write(
            `\r⏳ Processing ${name} — ${progress.percent?.toFixed(2)}%`
          );
        })
        .on("end", () => {
          console.log(`\n✅ Finished ${name}`);
          resolve();
        })
        .on("error", (err) => {
          console.error(`❌ FFmpeg failed for ${chunkPath}:`, err.message);
          reject(err);
        })
        .run();
    }
  });
}

// Start worker
startWorker().catch(console.error);
