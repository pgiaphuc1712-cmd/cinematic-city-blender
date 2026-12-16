# Accessibility

We want as many people as possible to be able to read this guide, watch the film and make a shot of their own. This page says what we do for that, what does not work well yet, and how to tell us about a barrier.

We have not had a formal accessibility audit, and we do not claim to meet a standard such as WCAG. We use it as a direction.

## What we do

- **The guide is plain text.** Every chapter is a Markdown file with real headings, lists and tables. You can read it on GitHub, in any text editor, or with a screen reader, at any size.
- **Pictures have alt text,** and the steps are written out in words.
- **Plain language.** Short sentences, and a [glossary](docs/glossary.md) for every special word.
- **Most of the work happens in a terminal.** Building, rendering, grading and encoding are typed commands that answer in text. You can make a whole film without using a mouse.
- **The film has no sound,** so there is nothing to miss if you cannot hear it.

## What does not work well yet

| Barrier | What you can do |
|---|---|
| Some pictures move by themselves and have no pause button: `hero.webp` and `first_film.webp`, and the GIFs `buildup.gif` and `harbour.gif` | GitHub can stop GIFs: Settings, Accessibility, Motion. This may not stop the `.webp` files. `media/final_frame.jpg` shows the film as a still |
| We have not tested the film for flashing. It has a moving camera, moving traffic and changing screens | If you are sensitive to these, start with the still picture |
| The film has no audio description | The [front page](README.md#how-close-can-you-get) describes what is in the shot |
| Judging a render is visual. Matching a camera by hand (chapter 2) needs accurate clicking | The scripts also print numbers for some checks, such as `verify.py` and `check.py`. They do not replace looking |
| Blender is a separate program with its own limits. We have not tested it with a screen reader | The build and render commands run Blender without opening its window |
| Some Blender steps mention the number pad or the middle mouse button | For Numpad 0, use the menu View, Cameras, Active Camera. For the middle mouse button, turn on Emulate 3 Button Mouse in Blender's preferences, under Input |
| The guide is only in English | Translations are welcome |

## What we have tested

Very little: the project was built and tested on one Mac, without assistive technology. If you use a screen reader, magnifier, voice control, switch or anything else with this project, your experience is worth more than our guesses.

## Tell us about a barrier

[Open an accessibility report](https://github.com/Prithvi-Web/cinematic-city-blender/issues/new?template=accessibility.yml). Say what you tried to do, what got in the way, and which tools you use, if you are happy to share that. Issues are public, so leave out anything private.

We treat a barrier as a bug, not as a wish. One person looks after this project in their spare time, so we cannot promise a date, but we will say honestly what we can and cannot fix.

## If you contribute

- Give every picture alt text that says what the reader should notice, not only what the file is.
- Do not let colour alone carry the meaning. Add a word or a label.
- Use real headings, in order, and link text that makes sense by itself ("Chapter 2", not "click here").
- Prefer a still picture. If something has to move, keep it short, avoid flashing, and describe it in the text.
- When a step needs the mouse, give the menu or the command as well.

The rest is in [CONTRIBUTING.md](CONTRIBUTING.md).
