package main


import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/redis/go-redis/v9"
)

var rdb = redis.NewClient(&redis.Options{
	Addr: "localhost:6379",
})

func main() {
	ctx := context.Background()

	startTime := time.Now()
	chunks, _ := filepath.Glob("../chunks/*.mp4")
	fmt.Printf("Found %d chunks\n", len(chunks))

	// Enqueue jobs
	for _, chunk := range chunks {
		fmt.Println(chunk)
		rdb.RPush(ctx, "jobs", chunk)
	}

	fmt.Println("Jobs enqueued. Start workers using: go run worker.go")

	// Wait for completion (simple polling)
	for {
		n, _ := rdb.LLen(ctx, "jobs_done").Result()
		if int(n) >= len(chunks) {
			fmt.Println("✅ All chunks processed, merging playlists...")
			break
		}
		time.Sleep(5 * time.Second)
	}
	duration := time.Since(startTime)
	fmt.Println(duration.Minutes())

	mergePlaylists("../theworker/output")
	fmt.Println("🎬 Final master playlist ready: output/master.m3u8")
}


func mergePlaylists(outputDir string) {
	f, _ := os.Create(filepath.Join(outputDir, "master.m3u8"))

	defer f.Close()

	files, _ := filepath.Glob(filepath.Join(outputDir, "chunk_*/360.m3u8"))
	for _, pl := range files {
		content, _ := os.ReadFile(pl)
		// skip header lines to avoid duplicates
		lines := strings.Split(string(content), "\n")
		for _, line := range lines {
			if strings.HasPrefix(line, "#") {
				continue
			}
			if len(line) > 0 {
				fmt.Fprintf(f, "%s\n", line)
			}
		}
	}
	fmt.Fprintln(f, "#EXT-X-ENDLIST")
}
