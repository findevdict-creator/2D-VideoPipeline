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
- **3D models** (optional): a line `[3D: Name | what it is and looks like | parts: … | animations: …]` under the paragraph that shows the object in 3D. Describe it the first time; after that `[3D: Name]` is enough. See "3D models in a script" below.
- **Cartoon cast** (optional): a line `[Cast: Name | character, set or prop | how it looks and what it is like]` under the paragraph whose cartoon scene shows a Grease Pencil character, set or prop. Describe it the first time; after that `[Cast: Name]` is enough. `after: SharedPart` in place of the description draws it after one of the video's shared 2D parts. Claude draws the members the video does not have, and each waits for your approval before the cartoon scenes are built.
- **Left out**: any other line in square brackets, such as `[music]`, `[pause]` or `[0:00-0:15]`, is treated as a direction and is not spoken. A label such as `Narrator:` at the start of a paragraph is dropped too.

## With pictures and transitions: the JSON script

A script can also be pasted as JSON. Each scene then names its own picture, the frame it ends on, and how its picture starts, so the pictures join from scene to scene the way the narration does.

```json
{
  "title": "How GPS finds you",
  "chapters": [
    {
      "title": "Three satellites",
      "scenes": [
        {
          "narration": "Three satellites agree on one point, and that point is you.",
          "visual": "Three satellites top left, a receiver on the right. A ring grows from each until all three meet at the receiver.",
          "endsOn": "Three satellites top left, three rings crossing at one dot on the receiver, right.",
          "transition": "cut",
          "sfx": { "cue": "soft radio beeps from space", "at": "start", "volume": "low" }
        },
        {
          "narration": "But three are not enough. A fourth is needed.",
          "visual": "A fourth satellite enters top right and its ring tightens the dot.",
          "endsOn": "Four satellites along the top, four rings, one sharp dot on the receiver.",
          "transition": "continue"
        }
      ]
    }
  ]
}
```

- **`narration`** (required): exactly what is said in the scene. One scene is one thought with one picture, 15 to 50 words.
- **`visual`**: what is on screen and what moves.
- **`endsOn`**: the scene's last frame: each thing on screen and where it sits.
- **`transition`**: how the scene's picture starts. `cut` is a new picture. `continue` keeps the picture of the scene before and carries on in it. `match` starts on the last frame of the scene before and reshapes it into the new picture. Left out, Claude chooses.
- **`sfx`**: a sound effect heard in the scene, or a list of them: `{ "cue": "airplane flyover", "at": "start", "volume": "low" }`. `cue` says what is heard in a few plain words. `at` is `start`, `end`, a number of seconds, or words of the narration it lands on. `volume` is `low`, `medium`, `high` or a number from 0 to 1. Most scenes need none. The sound is made on your computer or taken from Freesound's public-domain library, when one of the two is set up; otherwise it is left out.
- **`models`** on a scene: the 3D models seen in it, by name: `"models": ["HardDisk"]`. Describe each once in a `models` list at the top of the script (see "3D models in a script" below).
- **`chapters`** may be left out: give `scenes` at the top and Claude chooses where the chapters fall.

Only these fields are read. A page number, a header, an extra field or the chat's own words around the JSON never become narration; fields that were not read are listed when you paste. The reader is forgiving about how a chat hands JSON over: text before and after it, a code fence, curly quotation marks and trailing commas are all dealt with. A scene without narration is left out, and you are told.

A scene marked `continue` or `match` is built after the scene before it, starts from that scene's last frame, and opens without a fade. Both scenes are then made the same way (both as 2D scenes, or both as Manim scenes, and so on); an image or a clip always starts a new picture.

The studio keeps the script as plain text in the format above, with more lines under a paragraph: `[Ends on: …]`, `[Transition: continue]`, `[Sound: airplane flyover | start | low]` and `[3D: HardDisk]`. You can write those by hand too.

### 3D models in a script

The studio keeps one **Characters** list for each video: every character, object and place that comes back, and how each is made, as a 2D part, a 3D model or cartoon cast. With your own script, Claude writes it with the outline, starting from your `[3D: ...]` and `[Cast: ...]` lines, and you can change it on the Characters page before anything is built.

When Blender is set up, a script can name the real objects its scenes show in 3D: a machine, a device, a vehicle, a building, a planet. Each is built once in Blender, after the script and the style guide and before the shared parts, so nothing is drawn a second time in 2D, and every scene that names it loads the same model.

In JSON, describe each model once at the top, and list on each scene the models it shows:

```json
{
  "title": "Inside a hard drive",
  "models": {
    "HardDisk": {
      "describe": "A 3.5-inch hard drive with its lid off, about 15 cm long, grey metal with a silver platter",
      "parts": ["Case", "Platter", "Arm", "Head"],
      "animations": ["Spin", "Seek"]
    }
  },
  "scenes": [
    { "narration": "Under the lid is a disc spinning seven thousand times a minute.", "models": ["HardDisk"] }
  ]
}
```

In plain text, the same on a line under the paragraph:

```
Under the lid is a disc spinning seven thousand times a minute.
[3D: HardDisk | A 3.5-inch hard drive with its lid off, about 15 cm long | parts: Case, Platter, Arm, Head | animations: Spin, Seek]

A thin arm swings across it, faster than you can see.
[3D: HardDisk]
```

- **Name**: one word or several run together, each starting with a capital letter.
- **describe**: what it is, what it looks like, and its size.
- **parts**: the pieces a scene moves by name, such as a lid that opens or an arm that swings.
- **animations**: the movements a scene plays, such as Open or Spin.

When you paste, a model that is named but never described, or described without parts, is pointed out; it is advice, and the script is taken as it is. After the style guide, the studio lists the models for you to look over, and you can leave any out. One your video, project or channel already has is used as it is; the rest are built while the shared parts are built, and you approve each one with the shared parts, before any scene list is written. Simple shapes build well; realistic people, faces and animals do not.

### What to ask ChatGPT for a JSON script

Paste this after you have agreed the video's plan with it. It asks only for the script, field by field; how long the video is and how it opens and ends come from the plan you agreed.

```
Write the complete script for the video we planned, and answer with JSON only: nothing before or after it, no code fence. Be as expressive and specific as you can in every field. The studio's animator has never seen our chat and draws each scene only from what you write here, so a rich, concrete description gives a better video than a short one.

The JSON has exactly this shape:

{
  "format": "studio-script/1",
  "title": "...",
  "chapters": [
    {
      "title": "...",
      "scenes": [
        {
          "narration": "...",
          "visual": "...",
          "endsOn": "...",
          "transition": "cut",
          "sfx": { "cue": "...", "at": "start", "volume": "low" },
          "models": ["ObjectName"]
        }
      ]
    }
  ],
  "models": {
    "ObjectName": { "describe": "...", "parts": ["..."], "animations": ["..."] }
  }
}

What each field holds:

- "format": always the text "studio-script/1".
- "title": the video's title, as the viewer will see it.
- "chapters": the parts of the video, in order. Each has:
  - "title": a short name for the chapter, with no number.
  - "scenes": the scenes of the chapter, in order. A scene is one thought shown with one picture.
- In each scene:
  - "narration" (required): exactly the words the narrator says in this scene, and nothing else. Every word in it is spoken aloud, so no labels such as "Narrator:", no stage directions and no time codes.
  - "visual": what the viewer sees while the narration is spoken, described as fully as you can: every thing on screen, where it sits in the frame (left, centre, right, top, bottom), its colour, size and shape, any labels or numbers written on screen, and what moves, appears, changes or is highlighted, in the order it happens and in step with the words. The video is animated and drawn in code, so think in diagrams, shapes, icons, charts, graphs, maps, equations, labels and simple characters. Give a thing that appears in several scenes the same name every time, such as "the blue courier van", so it is drawn the same way each time.
  - "endsOn": the very last frame of the scene: each thing still on screen and exactly where it sits. The next scene can start from this picture.
  - "transition": how this scene's picture begins. "cut": a completely new picture. "continue": the picture of the scene before stays and this scene adds to it or changes it, which suits narration that goes on about the same thing; "visual" then says only what is added or changed. "match": the last frame of the scene before reshapes into this scene's picture. The first scene of the video is always "cut".
  - "sfx" (optional, leave it out when there is none): a sound that the thing on screen makes in the real world, such as an engine, rain, a door or a crowd. "cue" says what is heard, in a few vivid words; "at" says when: "start", "end" or a number of seconds into the scene; "volume" is "low", "medium" or "high". No music and no voices here.
  - "models" (optional, leave it out when there is none): the names of the 3D objects this scene shows, from the top-level "models".
- "models" (optional, leave it out when the video needs no 3D object): real objects that come back in several scenes and are worth seeing in 3D, such as a machine, a device, a vehicle, a building or a planet. Each is named in PascalCase, such as "CameraSensor", and has:
  - "describe": what the object is, what it looks like (shape, materials, colours, details) and how big it is in the real world, as fully as you can.
  - "parts": the named pieces that scenes move or highlight separately, such as "Lens" or "Shutter".
  - "animations": the named movements scenes play, such as "Open" or "Spin".

Use only the fields shown, and write valid JSON: straight double quotes, no comments, no trailing commas.
```

## What is left out of plain text

Besides lines in square brackets, the studio drops what a document carries from page to page: a page number standing by itself (`3`, `Page 3 of 12`), and a short header or footer line that repeats three times or more. What was left out is shown when you paste, so you can check nothing was meant to be said.

## Visual notes that build well

Every scene is drawn in code: shapes, diagrams, icons, charts, maps, labels, simple characters, 3D objects, and mathematical animation. It can also show images and clips you added to the video. So a note works best when it:

- describes a drawing or a diagram, not filmed footage. "A map with three cities joined by lines", not "drone shot over the city".
- names one thing happening. "The bar for 2024 grows past the others", not five events in a row.
- uses the same name for a thing each time it returns. "The blue courier van" in paragraph 2 and again in paragraph 9 becomes one shared part, drawn the same in both.
- avoids real people's faces, film scenes, brand logos and crowds. Those are flagged, and the nearest picture that can be drawn is planned instead.

## What to ask ChatGPT

Ask for a JSON script with the request under "What to ask ChatGPT for a JSON script" above. The studio still reads a plain text script pasted or written by hand, in the format at the top of this guide.

Narration is spoken at about 150 words a minute, so a six-minute video is about 900 words.

## What the studio does with it

1. **Outline.** Claude reads your script, writes the outline that describes it, and says at which paragraph each chapter begins. The studio cuts your own text there, so nothing is retyped. You approve the outline and the chapters as usual.
2. **Bible and shared parts.** The look, and the things drawn once and reused, come from what your script and its visual notes keep coming back to.
3. **Scene lists.** Each chapter's paragraphs are cut into scenes. The words stay as they are, each scene's picture starts from your visual note, and your "ends on" and transition are kept with it. Where a note cannot be built, the scene says "Instead of the note:" and why, for you to see when you review the list.
4. **Scenes and video.** As for any video.

There is no script stage, because the script is already yours.

## Flags

When the script comes in, and again when the outline is written, the studio checks it and shows what it found on the **Script** page: the length against the one you asked for, an opening that warms up before the promise, filler phrases, an ending that recaps, long stretches with nothing new, and visual notes that are hard to build. Every flag is advice. Change your script and paste it again while the outline is not yet approved, or press **Keep as written** and it is made as it is.

The video's length is the script's length. To make it shorter, cut the script.
