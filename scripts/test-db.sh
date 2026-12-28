#!/usr/bin/env bash
# Applies every migration to an empty Postgres database and checks order behaviour.
# Connection comes from the usual PGHOST / PGPORT / PGUSER / PGPASSWORD variables.
set -euo pipefail
cd "$(dirname "$0")/../supabase"
db=oro_migration_test
psql -q -d postgres -v ON_ERROR_STOP=1 -c "drop database if exists $db" -c "create database $db"
run() { psql -q -d "$db" -v ON_ERROR_STOP=1 -f "$1" >/dev/null; }
run tests/stubs.sql
while read -r file; do [ -n "$file" ] && { echo "apply $file"; run "$file"; }; done < migrations.txt
echo "re-apply storefront-hardening.sql and operations.sql"
run storefront-hardening.sql
run operations.sql
run tests/orders.test.sql
run tests/operations.test.sql
run expire-unpaid-orders.sql
run tests/expiry.test.sql
echo "database tests passed"
