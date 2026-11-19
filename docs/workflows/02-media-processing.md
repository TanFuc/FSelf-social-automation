# WF02 — Media processing

## Purpose
Process downloaded files, normalize profile and validate media.

## Trigger / endpoint
Every 30 seconds. `POST /ticks/media` relative to internal API. See 00-orchestration.md for auth and retries.

## Node mapping
Schedule → Set max_items=3 → HTTP tick media → IF accepted → summary. Worker streams to disk, ffprobe/Sharp/FFmpeg.

## Detailed behavior
Claim validation lease, magic bytes, SHA/variant dedup, metadata stripping, validate output; keep raw. No binary in n8n. Mark READY or REVIEW.

## Acceptance
Corrupt file rejected; valid video processed; disk full no partial READY; metadata removed; no duplicate variants.

## Output / failure
Return only counts, correlation ID and sanitized status. Persist state and errors in PostgreSQL; never treat a successful n8n execution as published content. Export workflow inactive, pin node versions, test using mock credentials and synthetic media before activation.
