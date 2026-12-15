# 2D Video Studio user manual

A plain-language guide for creators, written against the main branch on 15 December 2026.

## How the studio works

The studio turns a description (or a script you already have) into a finished, narrated explainer video, one scene at a time. Claude does the work of each step, then the studio stops and waits for you. Nothing moves on until you approve it, and at every step you can ask for changes instead.

This manual describes the studio as it is on the main branch on 15 December 2026. That includes every video writing its full script ([PR 75](https://github.com/findevdict-creator/2D-VideoPipeline/pull/75)), the option to make every scene in Blender ([PR 77](https://github.com/findevdict-creator/2D-VideoPipeline/pull/77)), and the new Home page and settings layout ([PR 78](https://github.com/findevdict-creator/2D-VideoPipeline/pull/78)).

### The words you will see

| Word | What it means |
| --- | --- |
| Channel | The top level. It holds projects, and gives every video in it a logo, an intro, an outro and settings. |
| Project | A group of videos that belong together, such as a series. Its files are shared with every video in it. |
| Video | One explainer. It has its own page, sidebar, settings and files. |
| Short | A 9:16 video that lives inside a long video and uses its research, files and (usually) its look. |
| Story | A cartoon made from Grease Pencil drawings in Blender. Switch to Stories at the top of any page. |
| Chapter | A part of a video. Long videos are written, approved and built a chapter at a time. |
| Scene | One short animation with its own narration and its own clip. You approve each one. |
| Shared parts | Components and characters built once and used by many scenes, so they always look the same. |
| Stage | One step of the work, such as Outline or Script. Each has its own page in the video's sidebar. |

### The path of a video

1. **Set up**: the brief, research, files and settings. Every step can be skipped.
2. **Outline**: the promise, the chapters and their lengths.
3. **Script**: every word of narration, written as one piece, with the **Characters** list.
4. **Style guide**: the look, colours, font, voice and sound.
5. **3D models**: the models the script asks for, built in Blender.
6. **Shared parts**: recurring components and characters, built once.
7. **Scene list**: each chapter cut into scenes, with the script checks.
8. **Scenes**: narration recorded, each scene built, checked and rendered.
9. **Final video**: the approved clips joined with narration and subtitles.
10. **Publish**: title, description, tags, thumbnail, exports and other languages.

All of it runs on your own computer. Claude runs through your Claude Code sign-in, the voice runs locally with Kokoro, and the studio opens in your browser at http://localhost:4600.

## Installing and setting up

Two things are needed for every video: Claude and a narration voice. Everything else is optional and unlocks more kinds of scene or sound. Run every command in a terminal opened in the studio's folder (for example `F:\2D-VideoPipeline`).

### What you need first

- **Node 22 or later**, from [nodejs.org](https://nodejs.org).
- **Claude Code**, installed and signed in. Check that `claude --version` prints a version in the same terminal. If it is installed but not found, set its full path before starting the studio, for example in PowerShell: `$env:CLAUDE_BIN = "C:\Users\you\.local\bin\claude.exe"`.
- **Python** for the optional parts. Each part needs its own version, listed in the table below. You can have several Python versions installed side by side.

### Install the studio and start it

1. Run `npm install` once.
2. Run `npm run setup:voice` once. This installs Kokoro, the free narration voice, and makes a test clip. The first run downloads about 330 MB.
3. Run `npm run studio`. The studio opens at http://localhost:4600.

To try the whole studio without using Claude or a voice, run `npm run studio -- --runner mock`. It writes a fixed sample plan and simple scenes with silent narration.

### Optional parts

| Part | Command | Python | What it unlocks |
| --- | --- | --- | --- |
| Kokoro voice (needed) | `npm run setup:voice` | 3.10, 3.11 or 3.12 | Narration, voice samples, timing every scene to its words |
| Voice cloning | `npm run setup:clone` | same as the voice | Narrating in your own voice, the fast way (about 1 GB of models) |
| Chatterbox clone | `npm run setup:chatterbox` (add `-- --gpu` with an NVIDIA card) | its own environment | A closer copy of your voice, slower (several GB) |
| Blender | `npm run setup:blender` | 3.13 exactly | 3D models Claude builds, Blender-rendered 3D scenes, Grease Pencil stories (250 to 450 MB) |
| Manim | `npm run setup:manim` | 3.11 or later | Maths scenes: equations, graphs, geometry |
| LaTeX (MiKTeX) | install from [miktex.org](https://miktex.org/download) | none | Properly typeset equations in Manim scenes. Without it, equations show as plain text such as a² + b² = c² |
| Sound effects model | `npm run setup:sfx -- --hf-token <token>` | via the script | Sounds made from a description, on your graphics card (8 GB is enough) |
| Japanese and Chinese | `npm run setup:languages` | via the script | Narration in Japanese and Mandarin |

### Notes for Windows

- If Kokoro's test clip fails, install [espeak-ng](https://github.com/espeak-ng/espeak-ng/releases) (the `.msi` file) and run `npm run setup:voice` again.
- MiKTeX is a normal Windows installer. Let it install missing packages on the fly when it asks.
- Blender is installed as a Python module, not as the Blender app, so it does not appear in your Start menu.
- The Stable Audio sound model asks you to accept its licence once on Hugging Face with a free account; the token you pass comes from your Hugging Face settings.

### Keys for outside services

These are optional. Each is pasted once in the studio and kept in `keys.json` in your workspace folder, never in the repository.

| Service | Where to get it | Where to paste it | What it does |
| --- | --- | --- | --- |
| Google Gemini (Nano Banana) | [aistudio.google.com/apikey](https://aistudio.google.com/apikey), with billing on | A video's **Files → AI images** | AI-generated pictures, off per video until you switch it on |
| Unsplash | [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications), the Access Key | **Files → Photos from Unsplash** or the Research page | Free photos for scenes |
| Freesound | a free API key from freesound.org (the Client secret/Api key) | A video's **Settings → Music and effects** | Public-domain sound effects when no sound model is installed |

### The Set-up check

**Set-up check** in the sidebar lists, one row each, what this computer has: Claude, the narration voice, Blender, Manim, sound effects, photo search and rendering. Each row is marked Ready, Stand-in or Not set up, with what it unlocks and the command that sets it up. After running a command, press **Check again**. Restart the studio after setting up the voice or Claude, because those are read when it starts.

### Where your work is kept

Videos live in a workspace folder outside the repository, `~/VideoStudio` by default (on Windows, `C:\Users\<you>\VideoStudio`). It holds the database, your cloned voices, the sound library and one folder per video with its files, scenes, renders and exports. To use another folder, start with `npm run studio -- --workspace <folder>` or set `STUDIO_WORKSPACE`.

## Channels and projects

A channel holds projects, and a project holds the videos that belong together. The sidebar shows one channel at a time: pick it from the **channel dropdown** at the top, and the sidebar lists only that channel's projects, with a link to the channel's page. The choice is remembered on this computer.

### Channels

Make one with **+ Channel** at the bottom of the sidebar list. A channel page has four tabs:

- **Projects**: the projects in this channel.
- **Intro and outro**: a picture (such as your logo) or a short clip that plays before the first scene and after the last scene of every video in the channel. Choose them from the channel's files. A picture stays on screen for a few seconds; a clip plays for its own length.
- **Channel files**: pictures, fonts and other files copied into every video of the channel, so a scene can show the logo. Video clips stay here, for the intro and outro.
- **Settings**: settings every video in the channel follows, unless a project or video sets its own. The **Output → Intro and outro** settings decide whether the intro and outro are used, how long a picture stays, the longest clip, and whether Shorts get them too (off by default).

**Rename** at the top changes the name and what it is about. Your first channel always stays, because videos in no project belong to it. Another channel can be removed once it has no projects; copies of its files already in videos stay.

### Projects

Make one with **+ Project** in the sidebar: a name, what it is about, and which channel it is in. A project has:

- **Videos**: its videos, as cards or as a list (the **Cards / List** switch is remembered for each list).
- **Backlog**: the videos you mean to make (see the next section).
- **Project files**: files every video in the project can use, such as a logo, a character sheet, a style reference or a report. Each video gets its own copy straight away, and new videos get one when they are created. A video can remove its copy and it stays removed.
- **Settings**: settings for every video in this project.

**New video in this project** opens the New video page. **Move to channel** at the top of the project page moves it to another channel. It first shows what changes: settings that come from the channel, the intro and outro, and which channel files come along. Tick "Remove the old channel's files that no video uses" to leave nothing behind. A video exported earlier keeps the intro and outro it was made with until you export it again.

On a video's own page, the **Project** box at the top moves it into a project or takes it out. **Files → Add from another video or project** copies any file from elsewhere in the studio.

### The home page

The Home page lists only your channels. Videos in no project belong to your first channel, so they live on that channel's page, together with their own backlog and the archived videos (each with a way to restore it). Each long video shows a chip with how many Shorts it holds.

### Archiving and deleting

**More** at the top of a video's page holds **Archive** and **Delete for good**. Archive keeps the video whole and takes it off your lists. Delete for good removes it with its plan, scenes, renders, exports and files, and asks first. A long video's Shorts go with it either way. Neither works while Claude or a render is busy with the video.

The sidebar's **Collapse** button at the bottom turns it into a strip of icons.

## Backlog and research

The backlog is the list of videos you mean to make; research is Claude searching the web for one video while you pick what it may use.

### The backlog

Each project has a **Backlog** tab, and your first channel's page has one for videos in no project.

1. Note a video with a title, or paste a list of titles, one per line.
2. Fill in the rest when you get to it: what it is about, your notes on the angle or the hook, its length and shape, and a target date.
3. Reorder with the arrows. Filter by Idea, Ready to start, In production or Finished. Show it as rows or cards.
4. **Set up** opens the entry's settings, research and files, because an entry is already a video that has not started.
5. **Start** has Claude write the outline. Your notes are given to Claude with the description.

### Research: Claude searches, you pick

On a video's **Research** page, press **Research this video**, with a line on what to look for if you like. Claude searches the web and hands back two things:

- **Proposals**: articles, PDFs, YouTube videos (for their transcripts) and pictures, each with where it is from and why it would help. Tick the ones you want and press **Import selected**. Dismiss the rest.
- **A research brief**: the facts that matter, each with the address it came from, and what it could not confirm. It is kept by itself, as a source the outline is planned from, as soon as you import anything. If you import nothing, press **Keep it without importing** to keep it anyway.

Searching again keeps what you imported and replaces the rest. Research has its own model and effort under **Settings → Claude**, and can be run again at any stage.

**Picture licences.** Each picture shows its licence as its page states it. Pictures with an open licence (public domain, CC0, CC BY, CC BY-SA, free stock sites) can be shown in scenes. Others are imported **for looking at only**: Claude sees them, but a scene may not show them. If you have checked that you may show one, press **I may show it** on it under Files. A CC BY picture asks for a credit, which the studio does not add for you.

**The outline waits for research.** Claude reads every document and looks at every picture before it plans, and each chapter of the outline names the material it is built from. So the outline does not start while research is running, or while a proposal or the brief is still undecided. **Start the outline** then asks whether to start without them.

### Files, links and documents

Under a video's **Files** page you can add:

- **Images, video clips, sounds and 3D models** (`.glb` or `.blend`). Claude can use them in image, footage and 3D scenes. Your pictures are shown as they are, with no credit or watermark added.
- **Documents** (`.pdf`, `.docx`, `.txt`, `.md`). Claude reads them before it writes and is told to state no number, name or date that is not in them. Each has a note, "What Claude should do with it", such as "argue the case in section 3" or "background only". Scenes record which pages their facts come from, under "Where its facts come from" in the scene drawer. A scanned PDF with no text is slower and less exact; a password-protected PDF is refused.
- **Links** (**Add a link**). Choose "What the video is about" for an article or PDF, or "What the video should be like" for a piece whose shape and pace you want copied, without its facts or wording. A YouTube link brings the title, thumbnail and captions, not the video itself. Pages behind a login usually cannot be fetched: print them to PDF and add the PDF.
- **References**: mark any image or clip as a reference for style, layout or motion, with a note on what to take from it. Mark it under Files for the whole video, or attach it to one scene under "References for this scene". Reference videos are read shot by shot from a contact sheet ("Show one frame of each shot").
- **AI images** (off until you switch on "Allow AI-generated images in this video") and **Photos from Unsplash** (free, with the photographer credited in the exported description).

## Starting a new video

Open a project and press **New video in this project**. The New video page has what the video is on the left, and **Video settings** on the right. The title, length, shape and date are set on the video's **Brief** afterwards.

### What the video is

The left side has two tabs:

- **Describe it**: write what the video should explain, who it is for and anything Claude should stress.
- **I have a script**: paste your own script, or one from ChatGPT. See "Bringing your own script" below.

### Video settings

- **Style and scenes** tab:
  - **Style**: the look the whole video is made in. See "Styles" below.
  - **Suggest a style for each chapter**: mixes up to three styles in one video, such as Blueprint for the maths and a newsreel for the history. You confirm them before anything is drawn.
  - **Make every scene in Blender**: see "Making the whole video in Blender" under Settings.
  - **Scene engines Claude may use**: 2D (flat drawings, words, diagrams, charts), Maths (Manim), 3D, Pictures, Video clips and Cartoon (Grease Pencil), each with a line on what it is for.
- **Output** tab, **What to make**: the full video, the full video and Shorts, or Shorts first. A tall video is itself a Short, so there is nothing more to choose.
- **Start the outline straight away.** Off by default, so the video waits on its setup steps (Brief, Research, Files, Settings). Tick it to have Claude write the outline at once.

**On the Brief.** Set the title, what it is about, the length (10 seconds to 60 minutes, or **Let Claude recommend a length**), the shape (Wide 16:9, Tall 9:16 or Square 1:1) and when you want it out. Choose Tall if the video is mainly for phones, so nothing is cropped later. A long-form video is recommended at five to eight minutes unless you ask for longer. The length and shape are fixed once the outline is started, because everything is planned to them.

### Bringing your own script

Choose **I have a script** and paste the script, or drop in a `.txt`, `.md`, `.json` or `.fountain` file. The box says how it read the script: plain text or JSON, how many words, and about how long it runs when spoken. The video is as long as the script.

**No script yet?** Under the box, "No script yet? Have ChatGPT write it" holds one request to copy. Plan the video with ChatGPT first, then press **Copy the request**, paste it into the same chat, and paste ChatGPT's JSON answer back. The request describes every field (each scene's narration, picture, last frame, transition, sounds, 3D models and cast) and asks ChatGPT to be as expressive as it can. A script you write yourself can still be plain text, in the format below.

The plain text format:

- Paragraphs of narration, with an empty line between them.
- `## Heading` where a new chapter begins (optional).
- `[Visual: what is on screen]` under a paragraph (optional).
- `[Sound: airplane flyover | start | low]` for a sound effect: what is heard, when (`start`, `end`, `at 2.5s` or `on "some words"`), and how loud (`low`, `medium`, `high` or a percentage).
- `[3D: HardDisk | what it is | parts: Case, Platter | animations: Spin]` the first time a 3D model appears, `[3D: HardDisk]` after that.
- `[Cast: Pip | character | a small round kid in a striped scarf]` for a Grease Pencil cartoon character, `[Cast: Pip]` after that.

These lines in square brackets are never spoken.

**What happens next.** Claude reads your script and writes an outline that describes it, saying at which paragraph each chapter begins. The studio cuts your own text there, so nothing is retyped. If the checks find nothing for you to decide, the outline is approved by itself; if they do, it waits and says why. The checks look at the length, an opening that greets before it promises, filler, an ending that recaps, long stretches with nothing new, and visual notes that cannot be built (such as filmed footage). Change the script and paste it again, or press **Keep as written**. Scene lists may not change a word of your text. After the outline is approved, **Ask for changes to the script** still works.

### Styles

Every video is made in a style. The default is the studio's own clean explainer look. Beside it are 99 film styles in fifteen families, such as Chalkboard, Watercolor, Paper-cut Lightbox, Woodcut, Risograph, Blueprint, Isometric Infographic, 1930s Rubber Hose, 16-bit Pixel RPG and 3D Map Explainer. The picker searches by name, by what a style suits and by what it looks like, and shows each style's six colours.

A style sets the video's colours, font and line style, and every stage that decides a picture follows it: the style guide, shared parts, scene lists, scenes and the thumbnail. It never changes the words. Colours you choose yourself outrank the style. The 99 film styles are adapted from Lemo-Opuscar under a non-commercial licence (CC BY-NC 4.0); see `STYLE-CREDITS.md` before using them in a product.

**Mixed styles.** With more than one style, each chapter has a **Style** on the Outline and Scenes pages, and a scene can override its chapter's in its drawer. A chapter in another style keeps its own background and colours but takes the video's accent colour and font, unless you switch off "Mixed styles keep the video's accent and font". The first scene after a change of style opens with a short wipe in the accent colour.

### Shorts

A Short is a 9:16 video that lives inside the long video it was planned from. It is listed under that video, not as a video of its own, and has its own page under **Shorts** in the video's sidebar. There are four ways to make one:

- **With the video.** Choose "The full video and Shorts" on the New video page. Claude plans each Short around a different angle, such as one fact, one mistake or one question.
- **Later, from the Shorts page.** Plan Shorts from the outline and the research brief.
- **Write a Short from this video.** Type what the Short should be about and its length.
- **Build a Short from this video's scenes.** Once scenes are built, type the Short's title. Claude ticks the scenes whose pictures could tell it (at most 12); you change the pick and the order. New narration is written, and each picture is laid out again for a vertical frame.

**Shorts first** tries a subject before the whole video. The long video's outline is written, the Shorts are planned from it, and the long video goes as far as its style guide and shared parts, then shows **On hold, Short first**. **Make the full video** carries it on later.

A Short takes the long video's files and research, kept up to date as you add to the long video. Unless you untick "Use this video's look and shared parts", it also uses the long video's style guide, colours and shared parts, skips its own style guide and shared parts steps, and follows any change to a part. Shorts are written to their own rules: the hook in the first second, a change of picture every two to four seconds, an ending on the payoff, a title under 40 characters, and a 9:16 cover.

## The pipeline, stage by stage

Each stage has its own page in the video's sidebar under **Make**, and the steps at the top of the page link to the same pages. Claude works, then the stage waits for you with an **Approve** button and an **Ask for changes** box. **Activity** at the top right shows what Claude is doing right now.

The sidebar has three groups that fold: **Set up** (Brief, Research, Files, Settings), **Make** (Outline, Script, Characters, Style guide, 3D models, Shared parts, Scene list, Script checks, Scenes) and **Finish** (Final video, Publish, Shorts).

### 1. Outline

Claude splits the video into chapters, each with a length. The outline starts with a **Promise** section: the viewer, the question, a working title, a thumbnail idea, the key visual, the opening line and the stakes. Chapters are ordered as a chain of questions, and a **Thread** names the running example the whole video keeps to. Each chapter lists the documents and pictures it is built from under "Material:".

The Outline page has tabs: **Outline** (the document), **Chapters** (the chapter list), and, for your own script, **Points in your script** (what the checks found). Read it, then approve it or ask for changes in your own words.

### 2. Script, with the Characters list

Claude writes every word of the narration as one piece, a section per chapter, so each chapter leads into the next and each term is explained once. With it, Claude writes the **Characters** list: every character, object and place that comes back, with what it is, how it looks, its personality, and how it is made.

| Made as | What happens |
| --- | --- |
| 2D part | Built at the Shared parts stage, with its look and personality in the brief |
| 3D model | Built in Blender at the 3D models stage |
| Cartoon cast | Drawn with Grease Pencil for cartoon scenes |

You approve the script and the Characters list together (**Approve the script and characters**). The **Characters** page is a list; a row opens the entry in a window, where you change how it is made or edit it. **+ Add** adds one, and an entry can be taken off, until the shared parts are built.

**Export script as Markdown** on the Script page gives one file with the whole narration, chapter by chapter, with how long each chapter runs.

**Changing an approved script.** "Ask for changes to the script" has Claude write a new version, which waits for you while work goes on from the approved one. When you approve it, only chapters whose words changed get their scene lists cut again. Built scenes whose words did not change keep what was built.

**Every video has a script.** There is no switch to skip it, because the characters, style guide, 3D models and cartoon cast are made from it. Only a Short of one chapter writes its words with its scene list. A video made before every video had a script keeps its narration in its scene lists, and its Script page shows that narration. Its first **Ask for changes to the script** saves that narration, word for word, as script version 1, then revises it, so chapters the change leaves alone keep their scenes.

### 3. Style guide

Claude writes the rules every scene follows, from the script: look, colours, motion and the recurring things. This page only approves the look. It has two tabs: **Style guide** (the document) and **Look and styles** (colours, font and lines; the video's style and each chapter's; and **Make the look again**, see "Redoing work"). Voice, music, subtitles and scene engines are in the video's **Settings**, linked from the top of the page.

### 4. 3D models

Shown for every explainer, and marked "none needed" when the script names no model. The page has two sub-menus. **Suggested** lists the models the script asks for: a model already in the video's files (yours, or shared from the project or channel) is used as it is, and **Approve the list and build** builds the rest in Blender, one Claude run each, at the same time as the shared parts. Until the shared parts are built, a model can be left out or put back. **Create** builds a model from a name and a sentence or two, at any time.

Each model shows from four sides, with its named parts, animations, size and triangle count. No scene uses it until you approve it. **Ask for a change** saves a new version, and scenes that use it are rendered again. **Share with project** and **Add to channel** copy an approved model to other videos. If the script names models but Blender is not set up, the page warns you.

Models are good for things made of simple shapes: machines, devices, vehicles, buildings, planets. Realistic people, faces and animals do not come out well; use your own model or story-mode drawings.

To use your own Blender model, export it from Blender as **File → Export → glTF 2.0**, one `.glb` file, compression off, with each moving part as its own named object. Drop it under Files. You can also drop a `.blend` file for Blender scenes.

### 5. Shared parts

Each recurring 2D thing is built once with a preview picture: components, and characters with their poses and expressions. Scenes import these, so ten scenes built at the same time show the same camera or the same mascot. 3D models are left out here, because they are built in their own stage. The page is a list whose rows open each part in a window, and it says where its parts come from. A video made only in Blender has no 2D parts.

A character's preview is a sheet of every pose and expression. A scene can only place it, pick a pose and expression, and say whether it is talking; it cannot stretch, recolour or invent one.

**Changing a part after approval.** "Ask for a change" saves a new version of that one part. Every scene that draws it is rendered again and comes back under "Needs your review". **Build a 3D model** here makes a model from a name and a sentence, at any time.

### 6. Scene list

Each chapter's part of the script is cut into scenes, one chapter after another, each with what the viewer sees and its type. Each chapter shows as one joined list. You can edit a scene's narration, idea or type by hand. **You approve each chapter's list by itself**: its narration is recorded and its scenes are built straight away, while later chapters are still being written. "Approve every scene list and build" does the rest in one go. No scene may say the same as another.

**Script checks** has its own page under **Make**, right after Scene list. Each check shows its verdict in a line and its findings on a click, and **Send to scene 2.3** (or **Send to chapter 2**) hands a finding to Claude as a review note. **Run all three checks** reads the script again after your fixes. The checks know about each other: each is told what the other two protect and what they last asked for, and a fix sent from one is made so that all three keep passing.

| Check | When it runs | What it reads |
| --- | --- | --- |
| Do the chapters read as one video? | By itself once every chapter has a scene list | Joins between chapters, terms used before they are explained, points explained twice, dropped threads |
| Will people keep watching? | When you press it | The opening, stretches that drag, the ending. See "Thumbnails, CTR and analytics" |
| Check the answer | When you press it | Whether the title's promise is kept, the reveal, what a viewer could explain back, skipped steps, and claims |

If the answer check finds a promise not kept or no reveal, approving scene lists is held until you change the script or press **Build anyway**.

### 7. Scenes

The narration is recorded, then scenes are built several at a time. Each scene is checked, test-rendered and rendered to its own clip. The Scenes page shows them as pictures, with a strip of chapter numbers, a filter for scenes that need you, and each chapter's state.

Open a scene to watch its clip with the narration, see its test frames and read what Claude built. Then:

- **Approve this scene.** Its files are locked.
- **Ask for changes.** Only that scene is built and rendered again. Every earlier version is kept.
- **Compare two side by side** plays two versions in step and lists what changed.
- **Go back to a version.** Nothing is rendered again.
- **Move earlier, Move later, Delete this scene** under "Place in the video".
- **Settings for this scene**: its 3D engine, voice, captions, entrance, and its Claude model and effort.

One button approves every scene waiting for review; each chapter has its own too. **Preview this chapter** joins a chapter's scenes in seconds.

| Scene type | What it is |
| --- | --- |
| 2D animation | Shapes, icons, labels and motion timed to the narration. The default |
| 3D (three.js) | Depth, rotation and real objects from a moving camera |
| Blender | 3D rendered in Blender with Eevee or Cycles, for real light and materials |
| Manim | Equations, graphs and geometry that transform step by step |
| Illustration | Your image with a slow camera move and labels on cue |
| Footage | Your video clip, fitted to the narration, with labels on top |
| Cartoon | A Grease Pencil shot with your cast (see "Stories") |

Under **Settings → Style and scenes → Scene engines** you choose which types Claude may pick from.

### 8. Final video

The approved clips are joined with the narration, music and subtitles. Because each scene has its own clip, this takes seconds to minutes, and only missing or out-of-date clips are rendered. A progress card shows each clip while the video renders. Approve it with **Mark the video finished**.

### 9. Publish and export

**Publish** holds, in order: the title, description and tags; the thumbnail; the export for each site; and other languages.

**Write upload details** gives a title of up to 100 characters with others to try, a description whose first lines work as the search snippet, tags within YouTube's 500-character limit, and three hashtags. Every field can be edited and copied.

**Export** makes a package from the approved video, or one chapter:

| Format | Size at 1080p | For |
| --- | --- | --- |
| Landscape | 1920 by 1080 | YouTube, websites, presentations |
| Shorts | 1080 by 1920 | YouTube Shorts, Reels, TikTok |
| Square | 1080 by 1080 | Square feeds |

Another shape is made from the same scenes without rebuilding them. "How the picture fits" is **fill** (covers the frame, crops the sides), **blur** (the whole picture on a blurred copy of itself) or **whole** (the whole picture on the background colour). "Subtitles in the picture" can be ticked per export; the `.srt` file is always written.

The package folder holds the video, the `.srt` subtitles, `thumbnail.jpg`, `thumbnail-prompt.txt`, `description.txt` with chapter times, `youtube.txt` with title, description and tags, and `export.json`.

## Settings

Almost every choice the studio makes is a setting, set once and changed only where you need it. The most specific level wins.

### The five levels

| Level | Where | Use it for |
| --- | --- | --- |
| Global | **Global settings**, top right | What every video follows. Changing it changes every video that has not set its own value, old ones too |
| Channel | The channel's **Settings** tab | Everything in one channel, such as its intro and outro |
| Project | The project's **Settings** tab | Every video in one project, such as a series' voice |
| Video | The video's **Settings** page | One video |
| Scene | **Settings for this scene** in an open scene | Its 3D engine and Blender choices, voice, captions, entrance, Claude model and effort, and its voice and speed in other languages |

Every level uses the same settings form. Each level stores only what it sets itself, and each setting says where its value comes from. **Use global** takes one change back. On a channel, project or video, **Use global for these** drops everything set there, and **Make these global** moves those values up. A number on a tab counts what is set at that level. Changing a setting that affects the picture marks the scenes it touches as out of date, so they are rendered again.

Every setting has a short hint under its name, and **More** opens the longer explanation. The narrator, font, caption colour, language voices and every Claude model are dropdowns, with **Other…** to type any value.

### The tabs

There are seven tabs, all shown, each with a line saying what it is for.

| Tab | What it holds |
| --- | --- |
| Writing | Tone of the narration and who the video is for (with examples); the script checks (chapters hang together, hold scenes after a failed answer check, stalling phrases, long scene length, thumbnail word limits) |
| Voice | Narrator (with samples, **Listen** and **Clone my voice** on a video's page), pace, base speed, pauses, voice volume |
| Style and scenes | Look: line style, font, suggest a style per chapter, mixed styles keep the accent and font, scene entrance, and "Drawing notes for the Studio default style" (how scenes and icons are drawn, shown only with the default style). Scene engines: **Make every scene in Blender** first, then each engine Claude may use with a line on what it is, AI-generated images and how many. 3D scenes: the 3D engine and Blender's render choices |
| Music and effects | The music file (on a video's page), music volume under the voice and in pauses, dipping, sound effects on or off, their volume and dipping, and where described sounds come from (the sound model or a Freesound key) |
| Languages | Narrate also in, voice per language, fastest speed-up, words kept as they are, how translations read, translated subtitles and upload details, audio file type |
| Output | Captions (on or off, size, position, spoken-word colour, words per line); final and preview quality, preview and still size; intro and outro; length of each Short; Also draw the thumbnail and Ends every description |
| Claude | Model and effort for each stage, grouped by step: Planning the video, Look and shared parts, Building the scenes, Checks and finishing |

How many Shorts to make is not a setting: it is picked each time a set of Shorts is planned.

### The 3D engine

Under **Style and scenes → 3D scenes**, **3D engine** is three.js (the default: fast, runs anywhere), Blender Eevee (quick, needs a graphics card) or Blender Cycles (most realistic, slowest). With Blender, more choices appear: samples for the final video and for previews, denoise, graphics card or processor, picture size, largest texture, tile size, light bounces, motion blur, colour look and a time limit. The defaults suit a graphics card with 8 GB of memory. Switching a scene between three.js and Blender rebuilds its code; switching between Eevee and Cycles only renders again.

### Making the whole video in Blender

Under **Settings → Style and scenes**, **Make every scene in Blender** has every scene of a video made and rendered in Blender, not only the 3D ones. It can be switched on for the whole studio, a channel, a project or one video, and is off unless you switch it on.

- **Everything is drawn in Blender.** Titles, words, diagrams, arrows, bar, line and pie charts, function graphs and equations are drawn flat, facing the camera, and written on, drawn along or faded in as the narrator speaks, in the video's exact colours. 3D scenes stay 3D, and drawn characters become Grease Pencil cartoon shots where the graphics card can draw them.
- **Equations** are typeset by LaTeX (MiKTeX on Windows). Without it they show as plain text, and the scene's check says so.
- **No 2D parts.** Manim and the 2D engine are not used. Something that recurs is a 3D model, a Grease Pencil drawing, or described once in the style guide. The Characters list offers only 3D and cast.
- **Slower renders.** Every frame is rendered by Blender. Switching it on sets the 3D engine to Blender Eevee if it was three.js; Cycles is much slower.
- **Existing videos.** Scenes not built yet become Blender scenes. Scenes built another way are marked to be built again in Blender, keeping their narration, cues and what the viewer sees.

It needs Blender (`npm run setup:blender`). Without it, the setting is kept and the video is made the usual way until Blender is set up.

### Model and effort for each stage

Under **Settings → Claude**, each stage has its own model and effort, at the global, project, video and (for scene building) scene level.

| Stage | Default model | Default effort |
| --- | --- | --- |
| Research | opus | medium |
| Outline | opus | high |
| Style guide | opus | high |
| Shared parts | opus | medium |
| Script | opus | high |
| Scene planning | opus | medium |
| Scene building | opus | medium |
| Thumbnail | opus | medium |
| Script checks | opus | high |
| Short jobs (length, Shorts ideas, upload details, translations) | sonnet | medium |

A model is a Claude Code name such as opus, sonnet or haiku. Effort is low, medium, high, extra high or max, or "The model's own". Scene building is where most usage goes, so it is the one to lower first if you hit your plan's limit: set it to sonnet or low effort. A change applies to runs that start after it. The Claude tab also shows a table of what each stage and scene of the video cost, most expensive first.

## Stories and Grease Pencil

Story mode makes a cartoon from Grease Pencil drawings in Blender. Switch between **Explainers** and **Stories** at the top of any page; each mode has its own lists and its own New story form. Stories need Blender (`npm run setup:blender`) and a graphics card that Blender's Eevee can draw with, because Cycles does not draw Grease Pencil.

### What you bring

One `.blend` file for each character, set or prop works best. Blender 4.3 files and later open as they are; older Grease Pencil files are converted. To try the mode first, run `npm run studio -- sample-cast <folder>`, which draws two characters and a meadow. On the New story form, **Create it and add the cast** is for a project whose files already hold the cast.

### The steps of a story

1. **Cast.** Drop the files under *Cast and assets*. The studio lists each file's layers, drawings and saved animations, and draws a sheet. Each file gets a **card**: its name in the story, whether it is a character, set or prop, its voice, its mouth shapes, its open and shut eyes, its **looks** (named poses or expressions) and its **animations**. The studio guesses from layer names like "Mouth" and "Eyes", Claude fills in the rest, and you can edit every field.
2. **Story outline and story bible.** Claude writes for the cast you have. A story that needs something you have not drawn says so under "Needs drawing".
3. **Cast approval.** Nothing goes on stage until its card is approved. Changing a card takes its approval back.
4. **Screenplay.** Every line as `Name: words`, with what is seen in round brackets. Each character speaks in the voice on its card.
5. **Shot list, then shots.** Chapters are sequences and scenes are shots. Each shot sets the stage, places the cast, plays looks and animations on cue, and frames the camera. Mouths follow the words and characters blink by themselves.
6. **Video, Shorts, export** and everything after work as for an explainer.

### Cast members Claude draws

Under **Cast**, **Have Claude draw a cast member** takes a name, its kind, and a sentence or two on how it looks. Claude draws it as flat Grease Pencil shapes in the video's colours, with blinking eyes, nine mouth shapes, the expressions happy, surprised, angry and sad, and the poses its brief calls for. It waits for your approval like a file you dropped in. **Ask for a change** redraws it, keeping its name, voice and looks. Your own files are never redrawn.

**Draw it after a shared part** turns an explainer's 2D shared part, such as a mascot, into a cast member, so cartoon shots and 2D scenes show one character.

### Cartoon scenes inside an explainer

An explainer whose scene types include Cartoon shows the Cast section too. The script names the cast with `[Cast: Pip | character | a small round kid in a striped scarf]` the first time and `[Cast: Pip]` after that. The Script stage lists every member with **Leave out** and **Put back**. After the script and style guide are approved, Claude draws the members the video does not have, and cartoon scenes are built once every named member is approved or left out.

### What story mode does not do yet

- Lip-sync is worked out from the spelling and timing of words, which suits a cartoon mouth but is not exact.
- A walk needs a walk animation saved in the file; otherwise the figure slides.
- There is no channel outro of its own.

## Voice, sound, music and languages

The narrator, music and sound effects are mixed whenever a scene's review copy, a preview or the final video is put together, so changing any of them never builds a scene again.

### The narrator

A video's **Settings → Voice** chooses the narrator and pace. There are 27 English Kokoro voices, American and British, female and male, and your cloned voices are listed with them; **Listen** plays a sample first. Changing the voice re-records narration the next time a preview or the final video is made, and scenes keep their approval.

To fix how a word is said, add it to `pronunciations.json` in the studio folder, for example `"GPS": "G P S"`.

### Your own voice

**Settings → Voice → Clone my voice** on a video's page makes a narrator from a recording of you. Record 10 to 30 seconds in the page (it shows a text to read), or choose a recording you have, name it (for example "My voice") and save. It appears under **Your voices** in the Narrator list, in every project. **Test line** lets you hear a sentence of your own.

For a good result: a quiet room, the microphone close, no music or echo, one speaker, spoken the way you want videos to sound. Only clone a voice that is yours or that you have permission to use.

| In the list | How it works | Best for | Set up with |
| --- | --- | --- | --- |
| My voice | Kokoro speaks, then a converter turns it into your voice | Speed; timing stays exact | `npm run setup:clone` |
| My voice (Chatterbox) | Chatterbox speaks the text in your voice | Likeness, including some of how you talk; slower without an NVIDIA card | `npm run setup:chatterbox` |

If the first is not close enough, change **starts from** to a Kokoro voice of your gender with the nearest accent, record a cleaner clip, or try Chatterbox. Recordings stay on your computer, in the workspace's `voices` folder. Restart the studio after either setup.

### Sound effects

- **Built-in effects**: pop, click, tick, ding, thud and whoosh, timed to land on a word. Any sound under Files can be used too.
- **Sounds from a description**, such as "jet airliner passing overhead". Claude suggests them, and your own script can ask with `[Sound: ...]`. Each is made once and reused everywhere. The scene drawer says where each came from and has **Make another one**.

Described sounds come from, in order: a sound model on your graphics card (`npm run setup:sfx`; Stable Audio Open is free for videos earning under one million US dollars a year), then Freesound's public-domain sounds with a free key. With neither, described sounds are left out and everything else works.

Longer effects such as rain dip under the voice; pops and clicks keep their level. Set the effects' volume and dipping, switch effects off, or paste a Freesound key under **Settings → Music and effects**.

### Music

Under a video's **Settings → Music and effects**, choose one of your sound files as **Music** (add it under Files first). It repeats to the video's length, fades in and out, plays quietly under the narration and comes up in pauses. You set both levels, or keep it at one level.

### Voice volume

Every narration clip is evened out, and the finished mix is set to -14 LUFS, the level YouTube plays at. **How loud the voice is** (Settings → Voice) moves the voice from there: 100% is standard, more is louder against the music and effects.

### Subtitles

The narration is drawn in the picture word by word by default. **Settings → Output → Captions** switches that for the video and sets the size, position, spoken-word colour and words per line. Each export also has its own "Subtitles in the picture" tick.

### Other languages

A video can be narrated in more languages without rendering it again. Each language becomes an audio file exactly as long as the video, with the same music and effects, which you add on YouTube as an extra audio track (YouTube Studio → the video → **Languages**).

1. Export the video first. Languages work from the latest export.
2. Tick languages under **Video → Other languages**, or in **Settings → Languages**.
3. Press **Translate and make the audio**.

Each line is translated to fit the time its English line takes. A line that runs over is sped up a little (up to 1.15x by default), then shortened by Claude, and if it still does not fit it is marked **Too long** with what to do. Every line is shown next to its English with a player; edit it and press **Save my wording** to keep your version.

| Language | Needs |
| --- | --- |
| Hindi, Spanish, French, Italian, Portuguese (Brazil) | Nothing beyond the voice setup |
| Japanese, Chinese (Mandarin) | `npm run setup:languages` |

The export folder gains, per language, an audio track (`.m4a` by default), a subtitle file and, with upload details written, a translated title and description. Words in the picture stay English. A voice cloned the Kokoro way can speak other languages; a Chatterbox clone speaks English only for now.

## Thumbnails, clicks and analytics

Every video is planned for clicks and watch time from the outline on, and you can feed YouTube Studio's numbers back into the script check.

### What the studio does for you

- The outline's **Promise** names the viewer, the question, a working title, a thumbnail idea and the stakes. The title and thumbnail are made from the same promise, and each is shown the other so they do not repeat words.
- The first sentence is the most dramatic true moment or claim, with no intro and no channel name. The stakes are said and the key visual is on screen by 0:10.
- A new question or reveal arrives every 30 to 45 seconds, and the video ends on its answer with no recap.
- Upload details come with five titles, each under 60 characters with its hook word first, held to what the video delivers. One is a plain search title.

### The thumbnail

On the **Publish** page (Video tab), the Thumbnail card has Claude write a **prompt for an image model** such as Nano Banana, as soon as the outline exists. Copy it into an empty chat with the image model, with nothing else. The prompt carries a brief (what the video is about, its question, who it is for, the feeling to leave) and fixed design rules: one idea read in under two seconds, one subject mid-action, at most three words top-left, a dark or solid background, one accent colour, and the question left open. The image model chooses the picture itself.

**Also draw the thumbnail** (Settings → Output) has Claude also draw one in code, checked at phone size, and put it in every 16:9 export as `thumbnail.jpg` at 3840 by 2160. When it is off (the default), the export's `thumbnail.jpg` is a frame of the video and you upload the picture you made from the prompt. **Ask for changes** takes a note such as "make the number bigger"; earlier versions are kept.

YouTube can test up to three thumbnails and three titles against each other. Every video has five titles to choose from; make a second thumbnail from the prompt or by asking for a design from another angle.

### Using your YouTube analytics

On the **Script checks** page, the **Will people keep watching?** check reads the script for what would make a viewer leave: the place, the problem and the change to make. It also names the chapter that would work best as a Short, and the line to open it on.

To start it from real numbers:

1. Open YouTube Studio for this video, or an earlier video like it, and note the audience retention and average view duration.
2. Press **Add analytics numbers** on the check.
3. Type what you see, for example: "42% still watching at 0:30, a drop at 1:10, average view duration 0:55 of 3:20".
4. Press send. Claude checks the script starting from those numbers.
5. Beside each finding, press **Send to scene** or **Send to chapter** to hand it to Claude as a review note, or use **Ask for changes to the script** for wider changes.

The check changes nothing by itself. Run it once the scene lists are written and before the scenes are built, so changes cost the least. The `retention-check` skill in the repository holds the same rules for Claude Code, if you prefer to ask in a chat why a video has low click-through or watch time.

### Is the answer good?

**Check the answer** on the same page reads the whole script for: whether the title's promise is kept, the one reveal a viewer could not guess, what a viewer could explain to a friend, skipped steps, and every claim (checked against your documents when there are any). A promise not kept or a missing reveal holds scene-list approval until you change the script or press **Build anyway**.

## Redoing work

Stages move forward, but nothing is lost when you go back: earlier versions are kept, and you can change one piece without starting over.

| You want to change | Use | Works until |
| --- | --- | --- |
| The whole plan | **Reopen the outline** (Outline page) | The first scene is built |
| The look, after changing the style | **Make the look again** (Style guide → Look and styles) | The first scene is built |
| The words | **Ask for changes to the script** (Script page) | Any time |
| One chapter's scenes | **Ask for changes** on that chapter's scene list | Any time |
| One shared part or 3D model | **Ask for a change** on it | Any time |
| One scene | **Ask for changes** in the scene, or go back to a version | Any time |
| Colours, font, line style | **Style guide → Look and styles → Change colours and font** | Any time; drawn scenes are rendered again |

### Reopen the outline

While no scene is built, **Outline page → Reopen the outline** sends the video back to its outline, with the approved outline as a draft. The studio asks first and names what would be written again. Nothing is removed. Then:

- **Keep it as it was** puts everything back. It is offered until you ask Claude for a change.
- **Write it again** has Claude write a new outline; **Ask for changes** revises it with your notes.
- **Approve and write the rest again** makes it the outline. The style guide, shared parts, script and scene lists are written again from it, each waiting for your approval. Earlier versions are kept; scene lists are replaced.

Your research, files, description, settings and thumbnail are never touched. Shorts keep their own outlines.

### Make the look again

Changed the video's style after the style guide and shared parts were approved? While no scene is built, the **Make the look again** card on **Style guide → Look and styles** writes the style guide again in the new style and rebuilds the shared parts, each waiting for your approval.

Your script, outline, research, files, 3D models and cast are kept, and so are earlier versions of the style guide and parts. If the video has an approved script, its scene lists are cut again from it. Once scenes are drawn, the video's style is fixed, but a chapter's style can still be changed and its scenes are drawn again.

### Out-of-date scenes

When something a scene depends on changes (the theme, a shared part, a setting that affects the picture), the scene is marked out of date. The Scenes page says how many and why. **Render all again** redraws them without a Claude run, and they come back for review.

## Troubleshooting

Start with **Set-up check** in the sidebar: it names what is missing and the command that fixes it.

| What you see | What to do |
| --- | --- |
| The studio says Claude is a stand-in, or nothing is written | Check `claude --version` in the same terminal. If it is not found, set `CLAUDE_BIN` to the full path of `claude.exe`, then restart the studio |
| Narration is silent | The voice is not set up. Run `npm run setup:voice` with Python 3.10 to 3.12, then restart the studio |
| Kokoro's test clip fails on Windows | Install espeak-ng (the `.msi`) and run `npm run setup:voice` again |
| `setup:blender` fails | Blender needs Python 3.13 exactly. Install it beside your other Python versions and run the command again |
| 3D models or cartoon shots are not offered | Blender is not set up. Cartoon shots also need a graphics card that Eevee can use |
| Equations show as plain text, such as a² + b² = c² | LaTeX is not installed. Install MiKTeX on Windows, then render the scene again |
| Maths scenes are not offered | Run `npm run setup:manim` (Python 3.11 or later) |
| Described sounds are missing | No sound model and no Freesound key. Run `npm run setup:sfx` or paste a Freesound key under Settings → Music and effects |
| A banner says Claude's usage limit was reached | Nothing fails. Runs wait and carry on by themselves when the limit lifts. **Try now** ends the wait early. Lower Scene building to sonnet or low effort to use less |
| The studio was closed while Claude worked | Open it again. A stage shows **Continue**; a scene shows **Continue building**; "Build the remaining scenes" does every such scene; a stopped render shows **Render it again** |
| The outline will not start | Research is still running, or a proposal or the research brief is undecided. Decide them, or start without them when asked |
| Scene lists cannot be approved | The answer check found a promise not kept or no reveal. Change the script, or press **Build anyway** |
| A scene keeps coming out wrong | Ask for changes with a specific note. Raise its model or effort under **Settings for this scene → Claude**. Add a reference picture under "References for this scene" |
| A scene drew its own version of a shared part | Its review says so under **Worth knowing**. Ask for changes and name the shared part |
| A cartoon scene names a 2D shared part | Cartoon shots can only show the Grease Pencil cast. Use **Draw it after a shared part** under Cast |
| A picture cannot be shown in a scene | It was imported for looking at only, because its licence is closed or unstated. If you may show it, press **I may show it** under Files |
| A web page comes back empty | It is behind a login or blocks robots. Print it to PDF and add the PDF |
| YouTube captions are missing | Open the video, choose Show transcript, copy the text into a `.txt` file and add it |
| The font in the video is wrong | The font must be installed on this computer. A missing font falls back to Inter |
| Renders are slow | Run `npm run studio -- gpu` to see whether the graphics card is used. Lower Blender samples for previews, or render fewer scenes at once if memory is short |
| Make the look again or Reopen the outline is missing | A scene is already built or being built. Change the script, a chapter's scene list or the scene instead |
| A Short has no look of its own | It uses the long video's look and waits for the long video's style guide and shared parts. Switch it on the Short's **Long video** page while it is at its outline |
| A language line is marked Too long | Edit it shorter and press **Save my wording**, or raise the fastest speed-up under Settings → Languages |

### Command line

Everything the studio does is also a command. Run `npm run studio -- --help` for the full list. A few that help when something is stuck:

- `npm run studio -- status <video>`: where a video stands and what it waits on.
- `npm run studio -- refresh <video>`: render every out-of-date scene again.
- `npm run studio -- usage <video>`: what the video's Claude runs used, by stage and scene.
- `npm run studio -- sfx <video> status`: what this computer has for sound effects.

### Where to find more

The repository's `README.md` covers every feature in more technical detail, including the settings file `pipeline.config.json`. The guides Claude follows are plain files you can edit: `packages/lib/guides/scene-design.md` (scene layout), `retention.md` (clicks and watch time), `shorts.md`, `thumbnail-design.md` and `own-script.md`.
