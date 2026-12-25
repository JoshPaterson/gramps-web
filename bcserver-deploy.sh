#!/bin/sh
# Deploy the bcserver branch: push it to GitHub, then have bcserver fetch it
# from GitHub, build the grampsweb-custom image and recreate the grampsweb and
# grampsweb_celery containers (/opt/bcserver-scripts/grampsweb-frontend-deploy.sh). The server
# builds only what is on GitHub, so the live frontend's source is always public.
# Setup and upgrades: docs/gramps-web.md in bcserver-config.
set -eu
cd "$(git rev-parse --show-toplevel)"
if [ "$(git branch --show-current)" != bcserver ]; then
    echo "Switch to the bcserver branch first." >&2
    exit 1
fi
if [ -n "$(git status --porcelain)" ]; then
    echo "Commit or stash your changes first: only pushed commits are deployed." >&2
    exit 1
fi
git push origin bcserver
ssh bcserver sudo -n /opt/bcserver-scripts/grampsweb-frontend-deploy.sh
