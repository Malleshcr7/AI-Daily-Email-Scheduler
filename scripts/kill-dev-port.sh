#!/usr/bin/env bash
set -e
PORT="${1:-3000}"

echo "Freeing port ${PORT}..."

if command -v fuser >/dev/null 2>&1; then
  fuser -k "${PORT}/tcp" 2>/dev/null || true
fi

# Kill next dev processes for this project
pkill -f "ai-scheduler/node_modules/.bin/next dev" 2>/dev/null || true
pkill -f "next-server \\(v14" 2>/dev/null || true

sleep 1

if fuser "${PORT}/tcp" 2>/dev/null; then
  echo "Port ${PORT} still in use. Run manually:"
  echo "  fuser -v ${PORT}/tcp"
  echo "  kill -9 <PID>"
  exit 1
fi

echo "Port ${PORT} is free."
