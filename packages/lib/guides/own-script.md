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

```
Write the complete script for this video and output it as JSON only, with nothing before or after it, in exactly this shape:

{
  "format": "studio-script/1",
  "title": "The video's title",
  "chapters": [
    {
      "title": "A short chapter title, with no number",
      "scenes": [
        {
          "narration": "Exactly what the narrator says in this scene.",
          "visual": "What is on screen and what moves while it is said.",
          "endsOn": "The last frame: each thing on screen and where it sits.",
          "transition": "cut",
          "sfx": { "cue": "A sound heard in this scene, in a few words", "at": "start", "volume": "low" },
          "models": ["ObjectName"]
        }
      ]
    }
  ],
  "models": {
    "ObjectName": { "describe": "What the object is, what it looks like and its size", "parts": ["PartScenesMove"], "animations": ["MovementScenesPlay"] }
  }
}

Rules:
- One scene is one thought with one picture: 15 to 50 words of narration, written for the ear in short sentences. Every word of "narration" is spoken, so put nothing else in it: no labels, no directions, no time codes.
- "visual": the video is a 2D animated explainer drawn in code, so describe diagrams, shapes, icons, charts, maps, labels and simple characters, and say what moves. No filmed footage, no real people's faces, no logos. Call a thing that returns by the same name every time.
- "endsOn": what the viewer sees in the scene's last frame, naming each thing and where it sits (left, centre, right, top, bottom).
- "transition" says how the scene's picture starts. "continue": the picture of the scene before stays and this scene adds to it or changes it; use it whenever the narration goes on about the same thing. "match": the last frame of the scene before reshapes into this scene's picture. "cut": a completely new picture. The first scene is "cut". For "continue" and "match", "visual" says only what is added or changed.
- "sfx" is optional, and most scenes have none. Give one only where the thing on screen has a sound of its own in the world, such as an engine, rain, a door or a crowd: say what is heard in a few plain words, "at" as "start", "end" or a number of seconds, and "volume" as "low", "medium" or "high". No music and no voices.
- Open on the most surprising true claim, with no greeting. End on the answer to the opening question, with no recap and no call to subscribe.
- Aim for about [N] words of narration in total, which is [N ÷ 150] minutes when spoken.
- "models" is optional: leave it out, and leave out "models" on every scene, unless a real object that comes back in several scenes should be seen in 3D, such as a machine, a device, a vehicle, a building or a planet. Name each object in PascalCase, describe it once in the top-level "models", and list it on each scene that shows it. Suggest only what truly recurs, at most about five, and no realistic people, faces or animals.
- Use only the fields shown. Valid JSON: straight double quotes, no comments, no trailing commas.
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

Paste this after you have agreed the video's plan with it:

```
Write the complete narration script for this video as plain text, in this exact format:

- Narration only, as it will be spoken: short sentences, written for the ear. No "Narrator:" labels, no stage directions, no time codes.
- One paragraph per thought, one to three sentences each, with an empty line between paragraphs.
- Directly under each paragraph, one line in square brackets starting with "Visual:" that says what is on screen while it is spoken. The video is a 2D animated explainer drawn in code, so describe diagrams, shapes, icons, charts, maps, labels and simple characters, and say what moves. No filmed footage, no real people's faces, no logos. When something returns later, call it by the same name each time.
- Start each chapter with a line "## " and a short title, with no number.
- A sound line is optional, and most paragraphs have none. Add one only where the thing on screen has a sound of its own in the world, such as an engine, rain, a door or a crowd, as a line under the paragraph: [Sound: what is heard in a few plain words | start, end or a number of seconds | low, medium or high]. No music and no voices.
- Open on the most surprising true claim, with no greeting. End on the answer to the opening question, with no recap and no call to subscribe.
- Aim for about [N] words in total, which is [N ÷ 150] minutes when spoken.
- 3D models are optional. A real object that comes back in several scenes and is worth seeing in 3D, such as a machine, a device, a vehicle, a building or a planet, gets a line under the paragraph that shows it: [3D: Name | what it is, what it looks like and its size | parts: the pieces scenes move | animations: the movements scenes play]. Name it in PascalCase, describe it the first time, and after that write [3D: Name]. Suggest only what truly recurs, at most about five, and no realistic people, faces or animals.
- Cartoon cast is optional. Where a scene is a cartoon with a character, a set or a prop that comes back, add a line under its paragraph: [Cast: Name | character, set or prop | how it looks and what it is like]. Describe it the first time, and after that write [Cast: Name]. Something with a [3D: ...] line is not cast as well. These lines become the video's Characters list, where how each is made can still be changed.
```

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
