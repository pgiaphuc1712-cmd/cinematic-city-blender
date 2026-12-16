# Contributing

Thank you for wanting to help. You do not need to be a programmer or a Blender artist. Telling us that a step in the guide confused you is a real contribution.

Everyone taking part is expected to follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to help

| You have | You can |
|---|---|
| Ten minutes | Report a typo, a broken link or a sentence that lost you |
| A Linux computer, or Windows with WSL | Follow [Chapter 0](docs/00-start-here.md) and tell us what happened. Only Blender 5.3.1 on macOS was tested, so even "it worked" is news |
| Blender or Python skills | Fix something on the [honest list](docs/14-mistakes.md#what-is-still-less-than-perfect): cyclists that do not pedal, signals that do not change, people with no faces |
| A shot you made with this | Offer it as an example, like the [harbour](examples/harbour/README.md) and the [village](examples/village/README.md) |

## Ask, report or suggest

[Open an issue](https://github.com/Prithvi-Web/cinematic-city-blender/issues/new/choose) and pick the form that fits. Before you report a bug, look in [Chapter 14](docs/14-mistakes.md), which lists symptoms, causes and fixes.

Found a security problem? Do not open a public issue with the details. Read the [security policy](SECURITY.md).

For a typo or a small fix, go straight to a pull request. For anything big, such as a new example or a rebuilt module, open an issue first, so that you do not spend a weekend on something that does not fit.

## Make a change

1. Fork the repository and clone your fork.
2. Install the tools with steps 1 to 3 of [Chapter 0](docs/00-start-here.md).
3. Make a branch: `git checkout -b fix-crosswalk-gap`
4. Change one thing. Two unrelated fixes are two pull requests.
5. Check it, as described below.
6. Open a pull request, and say what you changed and how you checked it.

## Check your change

There is no automatic test suite. These are the checks, and you only need the ones for the part you touched.

**The city (`source/`).** Rebuild it:

```bash
cd source
python3 lib/textures.py
./assemble.sh cinematic_city.blend
```

The same code always builds the same city. If you did not mean to change any shapes, the `TOTAL` line must still say exactly `7,496,077` unique triangles. If you did, put the new number in your pull request. A line with `!!! MODULE ... FAILED` means that part did not build. Lines that start with `[mat]` and say `Error` mean that surfaces are missing, usually because `lib/textures.py` did not finish. The triangle count does not notice that, so read the whole output.

Then look at it. Add a picture from before and one from after, taken from the same second of the film. Judge them at actual pixels, not as small previews.

**The skill or its scripts (`skill/`, `install.sh`).** Install into a throwaway folder, so that your own copy stays as it is, and start a project from there:

```bash
CLAUDE_SKILLS_DIR=/tmp/skill-test ./install.sh
/tmp/skill-test/cinematic-blender-shots/scripts/new_shot.sh /tmp/my-test-shot
```

Then follow Step 5 of [Chapter 0](docs/00-start-here.md#step-5-your-first-picture-in-five-minutes) inside `/tmp/my-test-shot`. If you did not change the street corner, it has `582,652` unique triangles.

**The guide (`docs/`, `README.md`).** Run every command you wrote, and click every link.

## House rules

- **Nothing downloaded.** No models, texture packs or stock people. Everything in the shots is made by code, and that is the point of the project.
- **Nothing that belongs to someone else.** No reference footage, stills or screenshots, and no real brands on signs. If your shot recreates someone's work, name them, as the README does.
- **No big files.** GitHub refuses files over 100 MB. Built scenes, renders and generated textures are already in `.gitignore`.
- **Measured numbers only.** If the guide says something takes 45 seconds, somebody timed it. Say which computer you used, and write "estimate" when it is one.
- **Plain words.** Short sentences. Explain a term where it first appears, or add it to the [glossary](docs/glossary.md).
- **Alt text on every picture,** saying what the reader should notice. More in [ACCESSIBILITY.md](ACCESSIBILITY.md).

AI tools are welcome, since this film was made with one. You are still the author: run the code, look at the picture, and understand what you send.

## Commit messages

Start with the kind of change, then say what it does: `fix: close the gap in the crosswalk`. The kinds are `feat`, `fix`, `docs`, `refactor`, `test` and `chore`.

## Licence

The project is under the [MIT License](LICENSE). By contributing, you agree that your work is shared under the same terms, and you confirm that it is yours to share.
