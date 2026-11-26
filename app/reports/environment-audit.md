# Environment audit — 20/11/2026 (Asia/Ho_Chi_Minh)

The workspace is on Windows at `C:\Users\Local_2\OneDrive\Desktop\Project-NEW\social-media-automation-spec`. Node 24.21.0, npm 11.19.0, Corepack pnpm 12.21.0 and Git 2.55.0 are available. Docker, FFmpeg, FFprobe and psql are not on Windows PATH. Ubuntu WSL2 is running; its Docker Engine is 29.8.1 and Compose is 5.5.1. The application image includes FFmpeg 5.1.9 via a pinned Debian package. No local secret values were inspected.

Existing Docker services observed: `n8n` 2.43.5 on host port 5678, `postgres` 16 on 5432, MariaDB on 3306, Redis on 6379, and n8n sandbox services. Existing networks include `n8n_default`, `n8n_network`, `n8n_sandbox_network`, and `backend_default`; volumes include `n8n_data` and `pgdata`. The n8n container uses a mutable `latest` image tag, so its current version is an observation, not a reproducible pin. No existing container, network, volume, database, workflow or credential was changed.

Windows C: had about 83.5 GB free; WSL reported about 78 GiB available on `/mnt/c` (68% used). The isolated test PostgreSQL container used only loopback port 55432 and was stopped after each test run. Docker image `social-automation-service:local` was built, but the Compose app stack was not started or connected to the existing n8n.

Commands used: `node --version`, `npm --version`, `corepack pnpm --version`, `wsl -d Ubuntu -- docker version`, `docker compose version`, `docker ps`, `docker network ls`, `docker volume ls`, `docker exec n8n n8n --version`, `df -h /mnt/c`. Docker connectivity from WSL: PASS. Windows Docker CLI availability: NOT AVAILABLE. Real bot/provider credentials: NOT CHECKED.
