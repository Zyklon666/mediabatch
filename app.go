package main

import (
    "bufio"
    "context"
    "fmt"
    "os"
    "os/exec"
    "path/filepath"
    goruntime "runtime"
    "strings"
    "sync"

    "github.com/wailsapp/wails/v2/pkg/runtime"
)

type App struct {
    ctx context.Context
    cmd *exec.Cmd
    mu  sync.Mutex
}

func NewApp() *App {
    return &App{}
}

func (a *App) startup(ctx context.Context) {
    a.ctx = ctx
}

func findBinary(name string) (string, bool) {
    binName := name
    if goruntime.GOOS == "windows" {
        binName += ".exe"
    }

    if exePath, err := os.Executable(); err == nil {
        localPath := filepath.Join(filepath.Dir(exePath), binName)
        if _, err := os.Stat(localPath); err == nil {
            return localPath, true
        }
    }

    if _, err := os.Stat(binName); err == nil {
        absPath, _ := filepath.Abs(binName)
        return absPath, true
    }

    return binName, false
}

func (a *App) SelectFolder() string {
    dir, err := runtime.OpenDirectoryDialog(a.ctx, runtime.OpenDialogOptions{
        Title: "Select Download Folder",
    })
    if err != nil {
        return ""
    }
    return dir
}

func (a *App) StartDownload(urlsText string, folder string, quality string, browser string) string {
    a.mu.Lock()
    if a.cmd != nil {
        a.mu.Unlock()
        return "Download is already in progress!"
    }
    a.mu.Unlock()

    var urls []string
    for _, line := range strings.Split(urlsText, "\n") {
        trimmed := strings.TrimSpace(line)
        if trimmed != "" {
            urls = append(urls, trimmed)
        }
    }
    if len(urls) == 0 {
        return "Please paste at least one URL."
    }
    if folder == "" {
        return "Please select a download folder."
    }

    ytdlp, _ := findBinary("yt-dlp")
    ffmpeg, ffmpegLocal := findBinary("ffmpeg")

    archiveFile := filepath.Join(folder, "mediabatch_archive.txt")
    outputTpl := filepath.Join(folder, "%(title).120s [%(id)s].%(ext)s")

    args := []string{
        "--newline",
        "--progress-template", "download:MBPROG|%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
        "-N", "8",
        "--ignore-errors",
        "--download-archive", archiveFile,
        "-o", outputTpl,
    }

    if ffmpegLocal {
        args = append(args, "--ffmpeg-location", filepath.Dir(ffmpeg))
    }

    switch quality {
    case "1080p":
        args = append(args, "-f", "bestvideo[height<=1080]+bestaudio/best[height<=1080]")
    case "720p":
        args = append(args, "-f", "bestvideo[height<=720]+bestaudio/best[height<=720]")
    case "mp3":
        args = append(args, "-x", "--audio-format", "mp3")
    }

    if browser != "" && browser != "none" {
        args = append(args, "--cookies-from-browser", browser)
    }

    args = append(args, urls...)

    go func() {
        cmd := exec.Command(ytdlp, args...)
        stdout, _ := cmd.StdoutPipe()
        cmd.Stderr = cmd.Stdout

        a.mu.Lock()
        a.cmd = cmd
        a.mu.Unlock()

        runtime.EventsEmit(a.ctx, "progress", map[string]string{"percent": "0", "speed": "0 B/s", "eta": "--:--"})
        runtime.EventsEmit(a.ctx, "log", "▶ Starting download...")

        if err := cmd.Start(); err != nil {
            runtime.EventsEmit(a.ctx, "log", fmt.Sprintf("❌ Failed to start yt-dlp: %v", err))
            a.clearCmd()
            runtime.EventsEmit(a.ctx, "done", true)
            return
        }

        scanner := bufio.NewScanner(stdout)
        for scanner.Scan() {
            line := scanner.Text()
            if strings.HasPrefix(line, "MBPROG|") {
                parts := strings.Split(line, "|")
                if len(parts) >= 4 {
                    pct := strings.TrimSpace(strings.TrimSuffix(strings.TrimSpace(parts[1]), "%"))
                    runtime.EventsEmit(a.ctx, "progress", map[string]string{
                        "percent": pct,
                        "speed":   strings.TrimSpace(parts[2]),
                        "eta":     strings.TrimSpace(parts[3]),
                    })
                }
                continue
            }
            runtime.EventsEmit(a.ctx, "log", line)
        }

        _ = cmd.Wait()
        a.clearCmd()
        runtime.EventsEmit(a.ctx, "progress", map[string]string{"percent": "100", "speed": "Done", "eta": "00:00"})
        runtime.EventsEmit(a.ctx, "log", "✅ All downloads finished!")
        runtime.EventsEmit(a.ctx, "done", true)
    }()

    return "OK"
}

func (a *App) StopDownload() string {
    a.mu.Lock()
    defer a.mu.Unlock()
    if a.cmd != nil && a.cmd.Process != nil {
        _ = a.cmd.Process.Kill()
        a.cmd = nil
        runtime.EventsEmit(a.ctx, "log", "⏹ Download stopped by user.")
        return "Stopped"
    }
    return "Nothing is running"
}

func (a *App) clearCmd() {
    a.mu.Lock()
    a.cmd = nil
    a.mu.Unlock()
}
