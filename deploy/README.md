# Lumio deploy (VM tichiweb, 176.65.243.212)

Layout: `/srv/lumio/{postgres,web,uploads,backups,bin}`, secrets in `/srv/lumio/.env` (0600: POSTGRES_PASSWORD, TOKEN_SECRET, ADMIN_KEY, CORS_ORIGINS, LUMIO_VERSION).
Containers `lumio-db-1` (127.0.0.1:5433) and `lumio-api-1` (127.0.0.1:8090); only host nginx listens publicly (:80, CDN origin; vhost `nginx-lumio.conf`).

- Backend: `cd deploy && sudo docker compose --env-file /srv/lumio/.env -f compose.yml up -d --build` (source synced to `~/lumio-build/backend`).
- Frontend: `deploy/release-web.sh`.
- Question images: `sudo install -d -o 10001 -g 10001 -m 755 /srv/lumio/uploads` before first start. Admin uploads land there (900 KB each, 150 MB total); nginx serves `/uploads/`. Backups hard-link them (same disk only).
- Low VM disk: the backend image can be built elsewhere and shipped (`docker save lumio-api:vN | ssh <vm> sudo docker load`), then `up -d --no-build api`.
- Seed (empty questions table only; refuses otherwise): `lumio-seed /q.json` using `migration/export/questions.json`.
- nginx: copy `nginx-lumio.conf` to `/etc/nginx/sites-available/lumio`, symlink into sites-enabled, `nginx -t && systemctl reload nginx`.
- Backup: `install -m755 backup.sh /srv/lumio/bin/backup.sh; cp cron-lumio-backup /etc/cron.d/lumio-backup`.
- Accounts: owned by Tichi (`profiles` table). Lumio forwards signup/login to `tichi-api-1` over the `tichi_default` network and mirrors id/username/name only. If Tichi is down, signup and login return 502.
- Admin panel: `/admin/questions`, asks for `ADMIN_KEY`.
- DNS: `lumio.tichikids.ir` must point at the same CDN/origin as tichikids.ir (not done by us).
