#!/bin/sh
set -e
PROJECT_ID="${1:-geo-katu}"
for COL in wa12_ops_sessions wa12_slot_locks wa12_conciliacion_tickets wa12_receipt_hashes; do
  echo "Activando TTL en $COL.expiresAt ($PROJECT_ID)..."
  gcloud firestore fields ttls update expiresAt --collection-group="$COL" --enable-ttl --project="$PROJECT_ID" || true
done
echo "TTL GWA-12 listo."
