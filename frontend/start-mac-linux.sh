#!/bin/sh
cd "$(dirname "$0")"
npm install && npm run dev -- --force --open
