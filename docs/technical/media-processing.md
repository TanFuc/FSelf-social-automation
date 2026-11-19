# Media pipeline

## Intake
Telegram getFile returns path; cloud cap 20 MB, local Bot API option. Download stream to generated path `<root>/incoming/<uuid>.part`; enforce declared and actual byte limits, timeout, abort disk low; no following symlinks. MIME magic bytes vs extension, reject executable/archive/SVG/unsupported. SHA256 during stream, atomic move to `raw/<sha256>.<ext>`, dedup DB unique, do not overwrite. Never use input filename as path. Strip EXIF/GPS from publish variant, not raw if owner requires local original. Handle duplicate hash with distinct labels/facts. Validate authorized reuse.

## Profiles
Images JPEG sRGB for compatibility; target 1080×1350 or original ratio within platform limits; 1080 square fallback; 200KB–1MB target, not guaranteed; Sharp rotate EXIF then remove metadata, no misleading color, no aggressive crop. Preserve fish visibility using contain/pad; no synthetic images. Video MP4 H.264 AAC 48kHz yuv420p, 30fps, faststart, 720×1280 or 1080×1920 vertical for Reels, target 10–60s (MVP 4–60s for shared Reel route subject to verified provider limits), profile 5–30 MB target; no automatic cut of substantive footage. Video may have no audio; ensure provider acceptance; no copyrighted soundtrack added. Non-Reel Threads may keep aspect if supported. ffprobe validates codec, duration, dimensions, streams, rotation, fps, size; reject missing video stream. Use pass-through only after compliance and metadata/privacy check.

```bash
ffprobe -v error -show_format -show_streams -of json input.mp4
ffmpeg -nostdin -hide_banner -v error -i input.mp4 \
 -map 0:v:0 -map '0:a:0?' -map_metadata -1 -map_chapters -1 \
 -vf 'scale=720:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=720:1280:(ow-iw)/2:(oh-ih)/2,setsar=1' \
 -c:v libx264 -preset fast -crf 23 -maxrate 4M -bufsize 8M -pix_fmt yuv420p -r 30 \
 -c:a aac -b:a 128k -ar 48000 -movflags +faststart output.tmp.mp4
```
Run via array args (no shell interpolation); timeout configurable; limit threads and process concurrency; verify output ffprobe + size, atomic rename; if > target, use preapproved alternate quality profile or review. CRF does not guarantee exact size. For deterministic size use calculated target bitrate and allowance for overhead, verify actual output. Don't upscale unnecessarily; command is example profile. For still images use sharp metadata/resize with input pixel ceiling and output quality bounds. Asset variants keyed by source hash+profile+pipeline version. Reuse one compatible variant across platforms; do not upload duplicates.

## Large video
Default policy 200 MB max app file; if cloud mode and >20 MB, notify use local API or mounted inbox with manifest. Local API may supply absolute path on shared volume; copy only path under allowlisted Bot API root, never arbitrary paths. n8n never takes full binary; service streams to R2 SDK from disk with known ContentLength. Avoid multipart for small normalized videos; use single PUT under verified SDK/provider constraints, abort any incomplete multipart if used.

## Cleanup
Local temporary `.part` older than lease or orphan → safe cleanup; raw/variants 7 days if no pending jobs and not reusable; protect archive user files. R2 only via quota guard at publish. Keep thumbnails local not cloud. Tests include corrupt MP4, HEIC unsupported, 1px/bomb, odd dimensions, rotate metadata, no audio, long file, disk full, interrupted transcode, concurrent hash, no PII leakage.
