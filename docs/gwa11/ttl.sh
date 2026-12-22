#!/bin/sh
# Usar solo en el proyecto indicado explícitamente. Estas políticas eliminan documentos vencidos.
set -eu
: "${1:?Especifica el ID de proyecto después de revisar el alcance de los TTL}"
project="$1"
command -v gcloud >/dev/null
for group in wa11_text wa11_chats wa11_receipts wa_eventos_dedupe wa_telemetria_uso wa11_signup; do
 field=expiresAt
 if [ "$group" = wa11_signup ]; then field=vence; fi
 gcloud firestore fields ttls update "$field" --collection-group="$group" --database='(default)' --enable-ttl --project="$project" --async
done
gcloud firestore fields ttls list --project="$project" --database='(default)'
