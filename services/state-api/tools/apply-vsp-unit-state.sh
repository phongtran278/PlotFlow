#!/usr/bin/env bash
set +x
set -euo pipefail
umask 077

group=plotflow-student-pg-pilot
server=plotflow-student-pg-pilot.postgres.database.azure.com
database=plotflow_staging
job="vsp-unit-$(python3 -c 'import secrets; print(secrets.token_hex(5))')"
migration="$(dirname -- "${BASH_SOURCE[0]}")/../migrations/002_vsp_unit_state.sql"
ca_bundle="$(dirname -- "${BASH_SOURCE[0]}")/azure-postgres-root-ca.pem"
test -r "$migration"
test -r "$ca_bundle"

environments=$(az containerapp env list -g "$group" --query '[].id' -o tsv --only-show-errors)
mapfile -t environment_ids <<<"$environments"
if [ "${#environment_ids[@]}" -ne 1 ] || [ -z "${environment_ids[0]}" ]; then
  printf '%s\n' "Could not identify one Container Apps environment in $group." >&2
  exit 1
fi
environment_id=${environment_ids[0]}
location=$(az containerapp env show --ids "$environment_id" --query location -o tsv --only-show-errors)

config=$(mktemp)
created=0
cleanup() {
  rm -f -- "$config"
  if [ "$created" -eq 1 ]; then
    az containerapp job delete -g "$group" -n "$job" --yes -o none --only-show-errors ||
      printf 'Could not remove temporary job %s.\n' "$job" >&2
  fi
}
trap cleanup EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
IFS= read -rs -p 'PostgreSQL admin password (plotflow_pilot_admin): ' password </dev/tty
printf '\n'
test -n "$password"
export password
python3 - "$config" "$migration" "$ca_bundle" "$environment_id" "$location" "$server" "$database" <<'PY'
import base64
import json
import os
import sys
from pathlib import Path

config, migration, ca_bundle, environment, location, host, database = sys.argv[1:]
sql = Path(migration).read_bytes()
check = """SELECT count(*) AS stored_units FROM plotflow.vsp_unit_state
WHERE project_id = 'vinhomes-saigon-park';"""
command = (
    "set -eu\numask 077\n"
    'printf "%s" "$VSP_ROOT_CA" | base64 -d > "$PGSSLROOTCERT"\n'
    'printf "%s" "$VSP_MIGRATION_SQL" | base64 -d > /tmp/plotflow-vsp-migration.sql\n'
    "exec psql -X -w -v ON_ERROR_STOP=1 -f /tmp/plotflow-vsp-migration.sql"
)
connection = {
    "PGHOST": host, "PGDATABASE": database, "PGUSER": "plotflow_pilot_admin",
    "PGSSLMODE": "verify-full", "PGSSLROOTCERT": "/tmp/plotflow-vsp-root-ca.pem",
    "PGCONNECT_TIMEOUT": "10",
    # Keep SQL dollar quotes out of the Container Apps command and args.
    "VSP_MIGRATION_SQL": base64.b64encode(sql + b"\n" + check.encode("utf-8") + b"\n").decode("ascii"),
    "VSP_ROOT_CA": base64.b64encode(Path(ca_bundle).read_bytes()).decode("ascii"),
}
env = [{"name": name, "value": value} for name, value in connection.items()]
env.append({"name": "PGPASSWORD", "secretRef": "vsp-admin"})
payload = {
    "location": location,
    "properties": {
        "environmentId": environment,
        "workloadProfileName": "Consumption",
        "configuration": {
            "triggerType": "Manual",
            "replicaTimeout": 120,
            "replicaRetryLimit": 0,
            "manualTriggerConfig": {"parallelism": 1, "replicaCompletionCount": 1},
            "secrets": [{"name": "vsp-admin", "value": os.environ["password"]}],
        },
        "template": {"containers": [{
            "name": "psql",
            "image": "docker.io/library/postgres:17-bookworm",
            "command": ["/bin/sh", "-c"],
            "args": [command],
            "env": env,
            "resources": {"cpu": 0.25, "memory": "0.5Gi"},
        }]},
    },
}
with open(config, "w", encoding="utf-8") as output:
    json.dump(payload, output)
PY
unset password

az containerapp job create -g "$group" -n "$job" --yaml "$config" -o none --only-show-errors
created=1
rm -f -- "$config"
execution=$(az containerapp job start -g "$group" -n "$job" --query name -o tsv --only-show-errors)
test -n "$execution"
status=
for ((attempt=0; attempt<50; attempt++)); do
  status=$(az containerapp job execution show -g "$group" -n "$job" --job-execution-name "$execution" \
    --query properties.status -o tsv --only-show-errors)
  case "$status" in
    Succeeded|Failed|Stopped|Degraded) break ;;
  esac
  sleep 4
done
printf 'VSP unit migration: %s\n' "${status:-Unknown}"
if [ "$status" != Succeeded ]; then
  timeout 15s az containerapp job logs show -g "$group" -n "$job" --execution "$execution" \
    --container psql --tail 20 --only-show-errors || true
  exit 1
fi
timeout 15s az containerapp job logs show -g "$group" -n "$job" --execution "$execution" \
  --container psql --tail 10 --only-show-errors || true
