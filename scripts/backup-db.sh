#!/usr/bin/env bash
#
# app-postgres(서비스 데이터) 와 infisical-postgres(시크릿) 를 덤프해
# 암호화 후 R2 로 올린다. 둘 다 없으면 복구가 성립하지 않는다.
#
#   crontab:  0 4 * * * /home/hamddu/workspace/hamddu-backend/scripts/backup-db.sh >> /var/log/hamddu-backup.log 2>&1
#
# 복원:
#   aws s3 cp s3://$BACKUP_BUCKET/app-postgres/<STAMP>.sql.gz.enc - --endpoint-url $R2_ENDPOINT \
#     | openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_PASSPHRASE \
#     | gunzip \
#     | docker compose exec -T app-postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
#
# 주의: infisical-postgres 덤프는 .env.prod 의 INFISICAL_ENCRYPTION_KEY 가 있어야 복호화된다.
#       .env.prod 는 R2 에 올리지 않는다. 패스워드 매니저에 따로 보관할 것.
#
set -euo pipefail

cd "$(dirname "$0")/.."
set -a; . ./.env.backup; set +a
: "${BACKUP_PASSPHRASE:?.env.backup 에 BACKUP_PASSPHRASE 가 필요합니다}"
: "${BACKUP_BUCKET:?.env.backup 에 BACKUP_BUCKET 이 필요합니다}"

STAMP=$(date +%Y%m%d-%H%M%S)
WORK=$(mktemp -d)
trap 'rm -rf "$WORK"' EXIT

for SVC in app-postgres infisical-postgres; do
  PLAIN="$WORK/$SVC.sql"
  docker compose exec -T "$SVC" sh -c \
    'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists' > "$PLAIN"

  # pg_dump 는 정상 종료 시 항상 이 줄로 끝난다. 크기 기준보다 잘림을 정확히 잡는다.
  tail -5 "$PLAIN" | grep -q 'PostgreSQL database dump complete' \
    || { echo "덤프가 잘렸습니다: $SVC"; exit 1; }

  gzip -c "$PLAIN" \
    | openssl enc -aes-256-cbc -pbkdf2 -salt -pass env:BACKUP_PASSPHRASE \
    > "$PLAIN.gz.enc"

  aws s3 cp "$PLAIN.gz.enc" "s3://$BACKUP_BUCKET/$SVC/$STAMP.sql.gz.enc" \
    --endpoint-url "$R2_ENDPOINT"

  echo "$(date -Is) $SVC 완료 ($(stat -c%s "$PLAIN.gz.enc")B)"
done
