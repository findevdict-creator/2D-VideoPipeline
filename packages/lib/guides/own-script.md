# Bringing your own script

A video can be made from a script you wrote yourself, or had ChatGPT or anyone else write. The studio keeps your narration word for word. Claude plans the chapters, the look, the shared parts and the scenes around it.

## The format

Plain text. Nothing but the narration is required.

```
## The quiet cabin

Put on a pair of noise-cancelling headphones in a plane, and the engine's roar drops to a whisper.
[Visual: A plane cabin seen from the side. A thick wave fills it, then shrinks to a thin line as headphones go on.]

Nothing blocked that sound. Something was added to it.
[Visual: A second wave, upside down, slides over the first. Where they meet, a flat line.]

## How a sound erases a sound

A tiny microphone on the outside of each cup listens to the engine.
[Visual: Close on one ear cup. A small dot on its shell pulses as the wave reaches it.]
```

- **Narration**: ordinary paragraphs with an empty line between them. Every word in them is spoken, exactly as written. One paragraph is one thought, usually one to three sentences.
- **Visual notes** (optional): a line in square brackets that starts with `Visual:`, directly under the paragraph it belongs to. Say what is on screen and what moves, in one or two sentences. Notes are never spoken.
- **Chapters** (optional): a line that starts with `## ` and a title, where a new part begins. Leave them out and Claude chooses where the chapters fall.
- **Left out**: any other line in square brackets, such as `[music]`, `[pause]` or `[0:00-0:15]`, is treated as a direction and is not spoken. A label such as `Narrator:` at the start of a paragraph is dropped too.

## Visual notes that build well

Every scene is drawn in code: shapes, diagrams, icons, charts, maps, labels, simple characters, 3D objects, and mathematical animation. It can also show images and clips you added to the video. So a note works best when it:

- describes a drawing or a diagram, not filmed footage. "A map with three cities joined by lines", not "drone shot over the city".
- names one thing happening. "The bar for 2024 grows past the others", not five events in a row.
- uses the same name for a thing each time it returns. "The blue courier van" in paragraph 2 and again in paragraph 9 becomes one shared part, drawn the same in both.
- avoids real people's faces, film scenes, brand logos and crowds. Those are flagged, and the nearest picture that can be drawn is planned instead.

## What to ask ChatGPT

Paste this after you have agreed the video's plan with it:

```
Write the complete narration script for this video as plain text, in this exact format:

- Narration only, as it will be spoken: short sentences, written for the ear. No "Narrator:" labels, no stage directions, no time codes.
- One paragraph per thought, one to three sentences each, with an empty line between paragraphs.
- Directly under each paragraph, one line in square brackets starting with "Visual:" that says what is on screen while it is spoken. The video is a 2D animated explainer drawn in code, so describe diagrams, shapes, icons, charts, maps, labels and simple characters, and say what moves. No filmed footage, no real people's faces, no logos. When something returns later, call it by the same name each time.
- Start each chapter with a line "## " and a short title, with no number.
- Open on the most surprising true claim, with no greeting. End on the answer to the opening question, with no recap and no call to subscribe.
- Aim for about [N] words in total, which is [N ÷ 150] minutes when spoken.
```

Narration is spoken at about 150 words a minute, so a six-minute video is about 900 words.

## What the studio does with it

1. **Outline.** Claude reads your script, writes the outline that describes it, and says at which paragraph each chapter begins. The studio cuts your own text there, so nothing is retyped. You approve the outline and the chapters as usual.
2. **Bible and shared parts.** The look, and the things drawn once and reused, come from what your script and its visual notes keep coming back to.
3. **Scene lists.** Each chapter's paragraphs are cut into scenes. The words stay as they are, and each scene's picture starts from your visual note. Where a note cannot be built, the scene says "Instead of the note:" and why, for you to see when you review the list.
4. **Scenes and video.** As for any video.

There is no script stage, because the script is already yours.

## Flags

When the script comes in, and again when the outline is written, the studio checks it and shows what it found under **Plan → Script**: the length against the one you asked for, an opening that warms up before the promise, filler phrases, an ending that recaps, long stretches with nothing new, and visual notes that are hard to build. Every flag is advice. Change your script and paste it again while the outline is not yet approved, or press **Keep as written** and it is made as it is.

The video's length is the script's length. To make it shorter, cut the script.
