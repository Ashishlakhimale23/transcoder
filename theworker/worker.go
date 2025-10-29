package main

import (
	"context"
	"fmt"
	"log"
	"os"
	"os/exec"
	"path/filepath"
	"sync"

	"github.com/redis/go-redis/v9"
)

var rdb = redis.NewClient(&redis.Options{
	Addr: "localhost:6379",
})

func main() {
	ctx := context.Background()
	fmt.Println("Worker started...")
	wg := &sync.WaitGroup{}

	resoultions := []string{
		"360",
		"720",
	}

	for {

		chunk, err := rdb.LPop(ctx, "jobs").Result()
		if err == redis.Nil {
			fmt.Println("No jobs left. Exiting.")
			return
		} else if err != nil {
			log.Fatal(err)
		}

		for _, width := range resoultions {
			wg.Add(1)
			go processChunk(chunk, width,wg)
		}

		wg.Wait()
		rdb.RPush(ctx, "jobs_done", chunk)
	}
}

func processChunk(chunkPath string, width string,wg *sync.WaitGroup) {
	base := filepath.Base(chunkPath)
	name := base[:len(base)-len(filepath.Ext(base))]
	outDir := filepath.Join("output", "chunk_"+name)
	os.MkdirAll(outDir, 0755)

	defer wg.Done()
	//a simple command for generating different resoultions average time take is 9-10 minutes for a 38 mintues long file divided into 16 chunks

	args := []string{
		"-i", chunkPath,
		"-c:v", "libx264",
		"-preset", "veryfast",
		"-tune", "fastdecode",
		"-movflags", "+faststart",
		"-crf", "18",
		"-c:a", "aac",
		"-f", "hls",
		"-hls_time", "10",
		"-hls_list_size", "0",
		"-vf", fmt.Sprintf("scale=-2:%s:flags=lanczos", width),
		"-hls_segment_filename", fmt.Sprintf("%s/%sp%%0d.ts", outDir, width),
		"-master_pl_name", "master.m3u8",
		filepath.Join(outDir, fmt.Sprintf("%s.m3u8", width)),
	}

	/*
		args := []string{
			"-i", chunkPath,
			"-filter_complex",
			"[0:v]split=2[v1][v2];[v1]scale=w=1280:h=720[v1out];[v2]scale=w=854:h=480[v2out]",

			"-map", "[v1out]",
			"-c:v:0", "libx264", "-b:v:0", "2800k", "-maxrate:v:0", "2996k", "-bufsize:v:0", "4200k",

			"-map", "[v2out]",
			"-c:v:1", "libx264", "-b:v:1", "1400k", "-maxrate:v:1", "1498k", "-bufsize:v:1", "2100k",

			"-map", "a:0",
			"-c:a", "aac", "-b:a:0", "128k", "-ac", "2",

			"-map", "a:0",
			"-c:a", "aac", "-b:a:1", "96k", "-ac", "2",

			"-f", "hls",
			"-hls_time", "10",
			"-hls_playlist_type", "vod",
			"-hls_flags", "independent_segments",
			"-hls_segment_type", "mpegts",
			"-hls_segment_filename", fmt.Sprintf("%s/%%v%%d.ts", outDir),
			"-master_pl_name", "master.m3u8",
			"-var_stream_map", "v:0,a:0,name:720p v:1,a:1,name:480p",
			filepath.Join(outDir, "%v.m3u8"),
		}
	*/

	cmd := exec.Command("ffmpeg", args...)
	cmd.Stdout = os.Stdout
	cmd.Stderr = os.Stderr
	if err := cmd.Run(); err != nil {
		log.Printf("ffmpeg failed for %s: %v\n", chunkPath, err)
	}

}
