import ffmpeg from "fluent-ffmpeg";
import ffmpegInstaller from "@ffmpeg-installer/ffmpeg";
import fs from "fs"

ffmpeg.setFfmpegPath(ffmpegInstaller.path);

const createMasterPlaylist = () => {
  const masterPlaylistContent = `
#EXTM3U
#EXT-X-VERSION:6
#EXT-X-STREAM-INF:BANDWIDTH=1500000,RESOLUTION=1280x720
720p.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=300000,RESOLUTION=640x360
360p.m3u8
`.trim();
  fs.writeFileSync(`./vedio/master.m3u8`, masterPlaylistContent);
};
const startTime = Date.now();
for (const width of [360, 720]) {
ffmpeg('./vedio/part_0.mp4')
.outputOptions([
"-c:v libx264",
        "-preset veryfast",
        "-movflags +faststart",
        "-crf 18",
        "-c:a aac",
        "-b:a 128k",
        "-f hls",
        "-hls_time 10",
        "-hls_list_size 0",
])
.output(`./vedio/${width}p.m3u8`)
.videoFilter(`scale=${width}:-2:flags=lanczos`) // Scale width and maintain aspect ratio

.on('start',(cmd)=>{
  console.log("🎬 FFmpeg started at:", new Date().toLocaleTimeString());
  console.log("Command:", cmd);
})
.on('progress', () => {
console.log(`An HLS ${width}p segment has been generated successfully!`);
})
.on('end', () => {
if (width === 720) {
// Create the master manifest that includes the playlists details
 const endTime = Date.now();
 const duration = (((endTime - startTime) / 1000)).toFixed(2);
 console.log(`️Total time taken: ${duration} minutes`);
createMasterPlaylist();
}
console.log(`All HLS segments for ${width}p has been generated successfully!`);
})
.on('error', (err) => {
console.log(`Error: ${err.message}`);
})
.run();
}
