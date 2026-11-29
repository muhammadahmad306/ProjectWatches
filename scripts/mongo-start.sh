#!/usr/bin/env bash
set -euo pipefail
if docker compose version >/dev/null 2>&1; then
  docker compose up -d --wait
else
  if ! docker container inspect chronolux-mongo >/dev/null 2>&1; then
    docker run -d --name chronolux-mongo -p 127.0.0.1:27017:27017 -v chronolux-mongo-data:/data/db mongo:8.0 --replSet rs0 --bind_ip_all
  else
    docker start chronolux-mongo >/dev/null
  fi
  for attempt in {1..40}; do
    if docker exec chronolux-mongo mongosh --quiet --eval 'try { rs.status() } catch(e) { rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]}) }' >/dev/null 2>&1; then break; fi
    sleep 1
  done
  docker exec chronolux-mongo mongosh --quiet --eval 'db.hello().isWritablePrimary'
fi
