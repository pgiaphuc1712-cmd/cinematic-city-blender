#!/bin/bash
# Installs the skill for Claude Code: ./install.sh        (copies skill + chapters with their pictures + source library + examples into ~/.claude/skills)
set -e; H="$(cd "$(dirname "$0")" && pwd)"; D="${CLAUDE_SKILLS_DIR:-$HOME/.claude/skills}/cinematic-blender-shots"
[ -e "$D" ] && { B="$D.backup-$(date +%Y%m%d-%H%M%S)"; mv "$D" "$(dirname "$D")/../$(basename "$B")"; echo "old version kept at $(dirname "$D")/../$(basename "$B")"; }
mkdir -p "$D"; cp -R "$H/skill/cinematic-blender-shots/." "$D/"; mkdir -p "$D/references" "$D/library"; cp "$H"/docs/*.md "$D/references/"; cp -R "$H/examples" "$D/"
mkdir -p "$D/media"; cp "$H"/media/*.jpg "$H/media/practice_clip.mp4" "$D/media/"          # an agent can look at pictures: they show what a pass looks like
(cd "$H/source" && tar cf - --exclude='*.blend' --exclude=__pycache__ --exclude=out --exclude=render --exclude='fx/cache' --exclude=delivery .) | (cd "$D/library" && tar xf -)
find "$D/library/textures" -maxdepth 1 -name '*.png' ! -name r2_billboard.png -delete          # about 240 MB that lib/textures.py makes again in every project
ln -s references "$D/docs"; ln -s library "$D/source"          # so the links inside the chapters work here too
echo "Installed to $D"; echo "Open Claude Code and say:  use the cinematic-blender-shots skill to recreate this clip"
