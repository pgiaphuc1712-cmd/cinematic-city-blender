# Security policy

This project is a set of scripts, a Blender scene and a Claude Code skill. It runs on your own computer. It has no server, no accounts, and it collects nothing.

## Which versions get fixes

| Version | Supported |
|---|---|
| The latest code on `main` | Yes |
| The files in the [latest release](https://github.com/Prithvi-Web/cinematic-city-blender/releases/latest) | Yes |
| Anything older | No. Please update first |

## Report a problem privately

**Please do not put the details in a public issue.**

1. Open the [Security tab](https://github.com/Prithvi-Web/cinematic-city-blender/security) of this repository.
2. Press **Report a vulnerability**. Only the maintainer can read what you send.

No such button? Open a normal issue that says only that you have a security problem to report, with no details, and we will arrange a private way to talk.

Please include:

- which file or script it is in, and which version or commit you used
- how to make it happen, step by step
- what someone could do with it
- your operating system and Blender version

## What happens next

One person looks after this project in their spare time, so there is no guaranteed reply time. If you have heard nothing after two weeks, a reminder is welcome. When a report is confirmed, we fix it on `main`, replace the release files if they are affected, and credit you if you would like that. Please give us a chance to fix it before you publish it.

## What counts

Useful reports include:

- a script that writes or deletes files outside its own project folder, `install.sh` and `new_shot.sh` included
- a video, picture or file name that makes one of the tools run a command
- something harmful or private in the code, the pictures or the release files
- instructions in the skill that could lead Claude to do something dangerous

Problems in Blender, Python, ffmpeg or Claude Code belong with the people who make them. A crash, a wrong picture or a failed render is a [normal bug](https://github.com/Prithvi-Web/cinematic-city-blender/issues/new/choose).

## Staying safe when you use it

- **A shot project is a program.** The modules named in `shot.json` are Python files, and building the scene runs them. Values given to `render_pass.py` with `--set` are run as Python too. That is how the tools are meant to work, so do not build a project or paste a command from someone you do not trust.
- **Our `.blend` needs no scripts.** Blender may ask whether to allow scripts in a file that you open. The scene in our release works without them, so you can say no.
- **Download from this repository only.** Every file on the [release page](https://github.com/Prithvi-Web/cinematic-city-blender/releases/latest) has a SHA-256 checksum beside it. On a Mac, `shasum -a 256 Cinematic_City_Blender.zip` prints yours, and the two should match.
- **Read before you install.** `install.sh` copies files into `~/.claude/skills`, and moves an older version of the skill aside first. It is short enough to read in a minute.
