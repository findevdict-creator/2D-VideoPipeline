# 2D Video Pipeline

A studio for making explainer videos scene by scene. You describe the video. Claude plans it, builds every scene as its own small animation, and you review each scene by itself: approve it, or say what should change and only that scene is rebuilt.

**Status:** all five phases of the scene studio are complete: projects, a local database, per-scene clips, your own images and video clips, an MCP server that Claude works through, parallel scene building, a GUI, five ways to make a scene (2D animation, 3D with react-three-fiber including models you made in Blender, Manim, images and video clips), 100 looks a video can be made in, from the studio's own clean explainer style to 99 film styles such as chalkboard, paper-cut or pixel art, and long videos that are written, approved, built and previewed one chapter at a time, with work that waits out Claude's usage limit and carries on by itself, references attached to single scenes, characters that stay the same from scene to scene, a hand-drawn look, sound effects on the narrator's words, music that dips under the voice, two versions of a scene compared side by side, and export as 16:9, as 9:16 for Shorts and Reels, or square, each as a package ready to upload. The original command-line pipeline still works and is described [further down](#the-original-pipeline).

## Quick start

You need Node 22 or later, and [Claude Code](https://code.claude.com) installed and signed in (`claude` on your PATH).

```bash
npm install
npm run setup:voice     # once: installs Kokoro for the narration
npm run setup:clone     # once, optional: adds voice cloning, to narrate in your own voice
npm run setup:manim     # once, optional: installs Manim for mathematical scenes
npm run setup:blender   # once, optional: installs Blender as a Python module, to render 3D scenes with it
npm run setup:sfx       # once, optional: installs a model that makes sound effects from words on your graphics card
npm run studio          # opens the studio at http://localhost:4600
```

To try the whole thing without calling Claude or installing a voice, use the stand-in runner. It writes a fixed sample plan and simple scenes, with silent narration:

```bash
npm run studio -- --runner mock
```

`setup:voice` needs Python 3.10, 3.11 or 3.12 (Kokoro does not support 3.13 yet). It creates a private environment in `.venv-voice/`, installs Kokoro, and makes a test clip. The first run downloads the Kokoro model, about 330 MB. If the test clip fails on Windows, install [espeak-ng](https://github.com/espeak-ng/espeak-ng/releases) (the `.msi`) and run it again.

`setup:manim` is only needed for scenes of type `manim`. It needs Python 3.11 or later, creates `.venv-manim/`, installs [Manim Community](https://www.manim.community/) and draws a test scene. On Windows and macOS it usually needs nothing else. On Linux, Manim's text drawing is built from source, so install a compiler and Pango first: `sudo apt install build-essential python3-dev pkg-config libcairo2-dev libpango1.0-dev`. Without Manim the studio works as before and simply does not offer that scene type. Equations are typeset when LaTeX is installed ([MiKTeX](https://miktex.org/download) on Windows, MacTeX on macOS, `texlive` on Linux); without it they are shown as plain text in the video's font, such as a² + b² = c², and the scene's check says so.

The studio opens on **Today**: what is waiting for you (an outline to read, scenes to watch), what Claude is working on, and your most recent videos, each row leading straight to the page that needs you. Your channels are listed under them.

Once the studio is open, **Set-up check** in the sidebar shows what this computer has (Claude, the voice, Blender, Manim, sound effects, photo search, rendering), what each one unlocks, and the command that sets up what is missing.

On Windows, check that `claude --version` prints a version in the same terminal. If Claude Code is installed but not on your PATH, set `CLAUDE_BIN` to its full path, for example `$env:CLAUDE_BIN = "C:\Users\you\.local\bin\claude.exe"` in PowerShell.

## How a video is made

A video moves through these stages, shown as steps at the top of its page. Each step opens that stage's own page. Claude does the work of a stage, then the studio stops and waits for you. Nothing moves on until you approve it, and at every stage you can ask for changes instead.

| Stage | What Claude does | What you review |
|---|---|---|
| 1. Outline | Splits your description into chapters, each with a length | The outline and the chapter list |
| 2. Script | Writes every word of the narration as one piece, a section per chapter, so each chapter leads into the next and the video keeps one thread. Writes the **Characters** list with it: every character, object and place that comes back, with what it is, how it looks, its personality, and how it is made (2D part, 3D model or cartoon cast) | The whole script, read from start to end, and the Characters list, approved with it. On the Characters page you change how each is made, edit it, add one or take one off |
| 3. Style guide | Writes the rules every scene follows from the script: voice, look, colours, motion, and the things that recur. When asked, suggests a film style for each chapter | The style guide, the colours, the styles, the voice and the sound, a tab each |
| 4. 3D models | Lists the 3D models the script suggests, and once you approve the list, builds each in Blender. Shown for every explainer, marked "none needed" when the script names none | The list first; then each model, from four sides, with the shared parts |
| 5. Shared parts | Builds each other recurring thing once, with a preview picture: components and characters with their poses and expressions. Runs at the same time as the 3D model builds, and leaves the 3D models out | Each part, and each 3D model |
| 6. Scene list | Cuts each chapter's part of the script into scenes, one chapter after another, and gives each scene what the viewer sees and its type. The script checks are on this page | Each chapter's scenes. You can edit a scene's narration, idea or type by hand |
| 7. Scenes | Records the narration, then builds every scene, several at a time. Each scene is checked, test-rendered, and rendered to its own clip | Each scene, one by one |
| 8. Final video | Joins the approved clips with the narration, and writes subtitles | The finished video |

The script comes before the style guide so that the look, the recurring things, the shared parts and the 3D models are designed from the words the scenes will say. Every video has its script written first, however many chapters it has, because the Characters list, the style guide and the 3D models are made from it. A Short of one chapter goes from the outline to the style guide, and its Script page shows the narration put together from its scene lists, chapter by chapter, as does a video made before every video had a script. The Script page is always in the sidebar, and shows the Characters the script leads to at the top. A video made Short first, and a Short drawn with its long video's look, still take their look before their words, because the Shorts are drawn with it before any script exists. A story keeps its own order: story bible and cast first, then the screenplay written for that cast.

After the final video, **Publish** holds what goes out with it: the title, description and tags, the thumbnail, the export for each site, and other languages, in that order.

**Characters** are decided once, on one list, so a recurring thing is not described in three places. Claude writes the list with the script (with the outline, for your own script, starting from its `[3D: ...]` and `[Cast: ...]` lines), and the script only marks where each is seen: `[3D: Name]` under a paragraph that shows a 3D model, `[Cast: Name, Name]` under a cartoon scene. An entry made as a 2D part goes on the shared parts' build list at once, with its look and personality in the brief; a 3D one is on the 3D models list; a cartoon cast one is drawn with Grease Pencil. The style guide is told the list and may not plan a 2D version of anything made another way. The list can change until the shared parts are built; one already built keeps how it is made. A video made before the list existed is planned from its script's lines, as before.

3D models come after the script, because the script decides which models the video needs, and before the shared parts, so that something built as a 3D model is not drawn a second time as a 2D part. The style guide is told not to plan a 2D part for anything the script names as a 3D model, the run that builds the shared parts is told which models exist, and the models build side by side with it. A video whose look comes before its script (made Short first, or a Short drawn with its long video's look) builds its 3D models after the script, as before. The Shared parts page links to the 3D models page, and the 3D models page warns when the script names models but Blender is not set up.

Shared parts come before any scene on purpose. A camera, a character or a recurring diagram is drawn once, so ten scenes built at the same time all show the same camera. The scene lists name the parts where they belong, and both 2D and 3D scenes are told to draw with them. Which parts a scene uses is read from the imports in its code, not from what the scene says about itself. If a scene's plan names a shared part and its code does not import it, the scene's review says so under **Worth knowing**: the scene may have drawn its own version.

### Projects, and the assets they share

A **project** holds the videos that belong together, such as a series, and belongs to a **channel**. **Move to channel** at the top of a project's page moves it to another channel. It first shows what changes: the settings that come from the channel, the intro and outro, which of the channel's files come along and which are left out. Tick "Remove the old channel's files that no video uses" to leave nothing behind. The first page lists your projects and the videos that are in none; a video's own page has a **Project** box at the top that moves it into one or takes it out.

Each project has **Project files**: files that every video in it can use. Add a logo, a character sheet, a style reference or a report there once, with the same notes and reference marks a video's own files take. Every video in the project is given a copy, straight away and when a new video is created, so a video's folder stays complete in itself. A video can remove its copy and it stays removed, and what you write about a shared file is written in every video that holds one.

A file can also be taken from anywhere else: **Files → Add from another video or project** lists what other videos and other projects' files hold, and copies what you choose.

### The backlog: every video you mean to make

Each project has a **Backlog** tab, and the home page has one for videos in no project. It lists every video you mean to make, in the order you mean to make them: note one with a title, or paste a list of titles, one on each line, and fill in the rest when you get to it. An entry holds a title, what the video is about, your notes on the angle or the hook, its length and shape, and a target date. It is shown as an idea, ready to start, in production or finished, and the list can be filtered by that, reordered with the arrows, and shown as rows or as cards.

An entry is a video that has not started. So it already has its own settings, research and assets: **Set up** opens them, and **Start** has Claude write the outline. Nothing is copied when it starts. Your notes are given to Claude with the description when it plans.

Lists of videos have the same **Cards / List** switch. The choice is kept on your computer, one for each list.

### Setting a video up before the outline

A video's sidebar lists its pages in the order of the work, in three groups that fold: the group holding the open page is open, and the others show how many pages they hold. Channels fold the same way around their projects, and **Collapse** at the bottom turns the sidebar into a strip of icons. **Set up** is what is decided before anything is written: **Brief** (what the video is), **Research**, **Files** and **Settings** (how it is made). **Make** has a page for each stage: Outline, Script, Characters, Style guide, 3D models, Shared parts, Scene list and Scenes. Characters is not a stage of its own: its list is approved with the script. **Finish** has Final video, Publish and Shorts. Until the outline is started, the top of the page shows the Set up pages as steps with a button to the next one and **Start the outline**. Every step can be skipped. A new video is made from its project: **New video in this project** opens the New video page, with what the video is on the left and its title, length, shape, style and what to make on the right. With **I have a script**, the help for having ChatGPT write one is folded under the script box. "Start the outline straight away" is ticked by default; untick it to create the video and open these steps first. A video made in a project already holds the project's files at that point.

The length and the shape can be changed on the Brief until the outline is started. After that they are fixed, because everything is planned to them.

### Research: Claude searches, you pick

On the **Research** tab, press **Research this video**, with a line on what to look for if you like. Claude searches the web and reads what it finds, then hands over two things:

- A **brief**: the facts that matter for the video, each with the address it came from, and what it could not confirm. Press **Keep as a source** to add it to the video's assets as a document; until then it is not part of the video.
- **Proposals**: articles, PDFs, YouTube videos (for their transcripts) and pictures, each with where it is from and why it would help.

Nothing is fetched into the video until you tick it and press **Import selected**. What you import arrives under Assets with its source recorded, the same way a link you add by hand does. Proposals you do not want can be dismissed, and searching again keeps what you imported and replaces the rest.

A picture is shown with its licence as its page states it. One with an open licence (public domain, CC0, CC BY, CC BY-SA and the free stock sites' own) can be shown in scenes. One that states no licence, or one that forbids commercial use or changes, is imported **for looking at only**: Claude sees what the thing looks like and the studio refuses a scene that shows it. If you have checked that you may show it, press "I may show it" on the picture under Assets. A CC BY picture asks for a credit, which the studio does not add for you: its creator and licence are on the picture's card under Assets.

A research run can read the web and the video's own details, and nothing else: it cannot read files on your computer and cannot add anything to the video. Pages it reads are treated as material, never as instructions. Addresses on your own computer or network are never fetched. Research has its own model and effort under Settings → Claude, and can be run again at any stage.

**The outline is planned around what you chose.** When a video has research you kept or files you added, Claude reads every document, the research brief among them, and looks at every image and clip before it plans, and each chapter of the outline gets a line "Material:" naming the documents and pictures it is built from. So the outline waits for research: it does not start while Claude is still searching, or while a proposal is neither imported nor dismissed or the brief is neither kept nor left out. **Start the outline** then asks whether to start without them, which dismisses what is open; you can bring it back on the Research tab. From the command line that is `npm run studio -- start <project> --skip-research`. A video with no research and no files is planned from its description, as before.

### Shorts inside a long video

When you create a video, **Make** offers three choices: the full video, the full video and Shorts, or Shorts first. With Shorts, choose how many (1 to 10) and how long each is (15 to 180 seconds). Claude plans each Short around a different angle, such as one fact, one mistake or one question, so no two tell the same thing. Shorts can also be planned later, from **Shorts** in the video's sidebar, where the outline and the research brief are used as well.

A Short is a 9:16 video with its own scenes and its own export, and it lives inside the long video it was planned from. It is not an item of its own in the project: the dashboard and the project's lists show each long video with a chip that says how many Shorts are in it, followed by those Shorts, each of which opens on a click. They are also listed on that video's **Shorts** page, which has its own entry in the sidebar under Make. A Short goes through the same stages; it usually has one chapter, so it skips the script.

A Short takes what its long video has. The long video's assets, what research brought in and the kept research brief are copied into each Short when it is planned, whenever something is added to the long video, and again before each of the Short's stages starts. An asset you remove from a Short stays removed. Research is done once, for the long video: a Short's Research tab shows the same research, and what you search for or import there is kept with the long video and reaches all of its Shorts. Images Claude generated for the long video's own scenes are not passed on.

**A Short uses the long video's look.** Unless you untick "Use this video's look and shared parts" when you plan Shorts, each takes the long video's approved style guide, its colours and font, and every shared component and character approved there. Such a Short skips its own style guide and shared-parts steps: approving its outline goes straight to its scene list, which is written around the parts the long video already has. The parts are copied into the Short and follow the long video: a part changed there reaches the Short, and the Short's scenes that draw it are rendered again. A part you change in the Short itself is the Short's own from then on. A Short planned before the long video's style guide and shared parts are approved waits for them once its own outline is approved, and then carries on by itself; it does not draw a look of its own in the meantime. Claude is also told which characters and components the long video has when it plans the angles. Unticked, a Short gets a style guide, colours and shared parts of its own, so its characters and diagrams are drawn anew. The choice can be switched on a Short's own **Long video** page while the Short is at its outline or waiting.

**Write a Short from the video.** Under **Shorts**, "Write a Short from this video" takes your own words for what the Short should be about and a length. The Short is made inside the video with its voice, research, assets and, unless you untick it, its look and shared parts, and its outline is written from what you asked.

**Build a Short from the video's scenes.** Once scenes of the long video are built, **Shorts** offers "Build a Short from this video's scenes". Type the Short's title and Claude ticks the scenes whose pictures could tell it; you tick, untick and reorder until the pick is yours, or pick them yourself. The Short's narration is written new, around those pictures and to the Short's length. Each of its scenes is then drawn again from the code of the scene it comes from: the same picture, laid out for a vertical frame and timed to the new words. That costs a Claude run per scene, but far less than a new scene, and the pictures stay the long video's. The scenes picked are copied into the Short, so a later change to the long video's scene does not shift it. At most 12 scenes go into one Short.

**Shorts first** is for trying a subject before making the whole video. The outline is written for the long video, from your research and assets. When you approve it, the Shorts are planned from it. The long video goes on only as far as its style guide and shared parts, which the Shorts are drawn with, and then shows **On hold, Short first**. **Make the full video** carries it on later from the same outline, style guide, research and assets. A video that is still at its outline can be made Short first from its **Shorts** page.

A Short is written to rules of its own, in [`packages/lib/guides/shorts.md`](packages/lib/guides/shorts.md): one idea, the hook spoken in the first second, a change of picture every two to four seconds, an ending on the payoff, everything that matters in the middle of the vertical frame, a title under 40 characters where it can be, and a vertical cover. A vertical video, or one planned as a Short, is given that guide at every stage in place of the long-video rules where they differ. Its thumbnail prompt asks an image model for a 9:16 cover, never a 16:9 thumbnail, and a drawn cover is 1080 by 1920. The `shorts-check` skill in `.claude/skills` holds the same rules for Claude Code.

### Finding your way in a video

There is one menu: the sidebar. Each stage has its own page, the steps at the top link to the same pages, and **Activity** at the top right of each page shows what Claude is doing. Old links to the Plan and Script checks pages still open the right page.

- **Outline**, **Style guide** and **Script** each show their document. A long one is listed by its headings, each with its first words, and opens a section on a click. The Style guide page also holds the look, the voice, subtitles, the kinds of scene and the sound.
- **The Script page** has **Export script as Markdown**: one file with the whole narration, chapter by chapter, with how long each chapter runs, for reading and marking up outside the studio. A chapter that already has scenes is given scene by scene, in the words the narrator says now.
- **Scene list** shows each chapter's scenes as rows to read, change and approve, with the three **Script checks** under them. Each check shows its verdict in a line and its findings on a click. Beside a finding, **Send to scene 2.3** (or **Send to chapter 2**) hands it to Claude as a review note in one click.
- **Scenes** shows the built scenes as pictures. With more than one chapter, one button above approves every scene waiting for review, and each chapter has a quieter button of its own. Scenes still being built, failed or out of date are left for you to look at.

### Putting a video away, or deleting it

At the top of a video's page, **More** holds **Activity** (what Claude did on the video, run by run), **Move to another project**, **Archive** and **Delete for good**. **Archive** puts the video away: it is kept whole and leaves your lists. Archived videos are listed at the bottom of the first channel's page, where each can be restored. **Delete for good** removes the video, with its plan, scenes, renders, exports and files, and asks first in the studio's own window. A long video's Shorts are part of it: archiving it puts them away with it, restoring it brings them back, and deleting it deletes them too, after naming them. A Short can also be archived or deleted by itself. Neither works while Claude or a render is busy with the video or one of its Shorts.

### Long videos, chapter by chapter

A video can be any length from 10 seconds to an hour. When you start one, pick a length from the list, or choose "Another length…" and type the minutes and seconds, for example 7 minutes. If you are not sure, press **Let Claude recommend a length**: Claude reads your description, fills in a length and says why in a sentence or two. It only fills the field. You can change it before you press "Start with the outline", and nothing is created until you do.

### Bringing your own script

If the script already exists, written by you or by ChatGPT, choose the **I have a script** tab on the new-video form and paste it under **Your script**. From the command line that is `npm run studio -- new --script my-script.txt`. A video that is not started yet can be given one on its **Brief** tab.

The video is then built backwards from your words. Claude reads the script, writes the outline that describes it and says at which paragraph each chapter begins; the studio cuts your own text there, so nothing is retyped. The Brief lists where each chapter begins. When the checks find nothing for you to decide, that outline is approved by itself and the style guide is written straight away; when they do, it waits for you and the page says why. The style guide and the shared parts come from what the script and its visual notes keep coming back to. There is no script stage, and each scene list is its chapter's paragraphs cut into scenes: a list that changes a word of them is refused. The video is as long as the script.

The format is plain text: paragraphs of narration with an empty line between them, an optional line `[Visual: …]` under a paragraph for what is on screen while it is said, and an optional `## ` heading where a chapter begins. A line `[Sound: airplane flyover | start | low]` under a paragraph asks for a sound effect in it: what is heard, then optionally when (`start`, `end`, `at 2.5s` or `on "words of the narration"`) and how loud (`low`, `medium`, `high` or a percentage). In a JSON script the same is a scene's `"sfx": { "cue": "airplane flyover", "at": "start", "volume": "low" }`, or a list of them. [`packages/lib/guides/own-script.md`](packages/lib/guides/own-script.md) describes it, with the request to paste into ChatGPT so the script arrives in this form; under the script box, the form offers the two requests, for a JSON script and for a plain text one, each with its own **Copy** button.

What the checks find is advice and holds nothing back. Under **the Outline page** and **the Script page**, "Your own script" lists it: the length against one you asked for, an opening that greets before it promises, filler, an ending that recaps, long stretches with nothing new, and visual notes that are hard to build, such as filmed footage. Change the script and paste it again while the outline is not approved, after which the outline is written again from it, or press **Keep as written**. Where a visual note cannot be built, the scene's plan starts "Instead of the note:" and says why. After the outline is approved, "Ask for changes to the script" still works as for any script, and has Claude rewrite what you ask.

### The script comes first

Scene lists are written one chapter at a time, and a video written that way reads as a row of chapters: each one opens as if the video were starting again, nothing is set up early for later, and a term gets explained twice. So the narration is written first, whole. One run writes every chapter's words in a single document, keeps to the running example the outline names under **Thread**, ends each chapter on the question the next one picks up, and explains each term once. You read it on **the Script page** and approve it or ask for changes, as with the outline.

Once it is approved, the wording is settled. Each scene list is that chapter's section cut into scenes, with a picture for each; a list that strays from the script is refused, unless you asked for the change in a note on that chapter.

The script can still be changed after it is approved. On **the Script page**, "Ask for changes to the script" has Claude write a new version, which waits for you while everything goes on from the approved one. When you approve it, only the chapters whose words changed get their scene lists cut again, and each comes back for your approval. A built scene whose words did not change keeps what was built for it; one whose words changed is made again. "Ask for changes" on the Scene list step is a different thing: it rewrites the scene lists, not the script.

```bash
npm run studio -- revise-script <project> --notes "Make chapter 2 pick up the question chapter 1 ends on"
npm run studio -- approve-script <project>
```

Every video has the step: the characters, the style guide, the 3D models and the cartoon cast are made from the script. Only a Short of a single chapter writes its words with its scene list. A video made before every video had a script keeps its narration in its scene lists; **Ask for changes to the script** on its Script page first puts that narration together, word for word, as its approved script, then changes it the same way, so the chapters a change leaves alone keep their scenes.

### Going back to the outline

Stages move forward, with one exception. While no scene of a video is built, its outline can be reopened: **the Outline page → Reopen the outline**. The studio asks first, and names what would be written again.

Reopening removes nothing. The video goes back to its outline stage with the approved outline as a draft. From there:

- **Keep it as it was** puts the video back where it stood, with everything as it was. It is offered until you ask Claude for a change.
- **Write it again** has Claude write a new outline from the description, research and files, and **Ask for changes** has it revise the outline with your notes. Nothing is rewritten until you choose one of the two.
- **Approve** makes it the outline. The style guide, the shared components, the script and the scene lists are then written again from it, one stage after another, each waiting for your approval as before. Earlier versions of the style guide, the script and the shared components are kept. Scene lists have no versions and are replaced.

Your research, assets, description, settings and thumbnail are never touched. Shorts inside the video stay as they are: each has an outline of its own, which can be reopened the same way. A video on hold Short first can be reopened too, and goes on hold again when its outline is approved, without planning its Shorts a second time.

Once a scene is built the outline stays. Change the script, a chapter's scene list or the scene instead.

```bash
npm run studio -- reopen-outline <project>
npm run studio -- keep-outline <project>      # take it back, while the outline is untouched
```

So that you are not left waiting for all of a long video, stages 5 and 6 overlap:

- **Scene lists are written one chapter after another**, so each chapter can read what the earlier ones already said.
- **You approve a chapter's scene list by itself.** Its narration is recorded and its scenes are built straight away, while later chapters are still being written. You can be approving the scenes of chapter 1 while chapter 3 is still on its way. "Approve every scene list and build" does the rest in one go.
- **Each chapter shows where it stands** on the Scenes tab: not written yet, being written, scene list waiting for your approval, in production with how many scenes are approved, or done. A strip of chapter numbers at the top jumps to a chapter, and a filter shows only the scenes that need you.
- **A chapter can be watched by itself.** "Preview this chapter" joins its scenes as they stand now, which takes seconds. A scene that is being rebuilt at that moment is left out, or shown in the version you last approved.
- **Asking for changes to a chapter's scene list** after you approved it puts the list back up for your approval. Scenes that were already built are kept.
- **No scene is said twice.** A scene list is refused when one of its scenes says the same as another scene, in that chapter or in another one, and Claude has to write something new. A rewritten list replaces the old one: scenes it keeps hold on to what was built for them, even under a new title, and scenes it drops are removed.

### Reviewing a scene

Open a scene to watch its clip with the narration, look at its test frames, read what Claude says it built, and see when each element is cued to the voice. Then:

- **Approve this scene.** Its files are locked, so nothing can change an approved scene behind your back.
- **Ask for changes.** Describe them in your own words. Claude continues the same session that built the scene, so it remembers what it did, and writes a new version. Only that scene is built and rendered again. Every earlier version is kept.
- **Compare two versions.** "Compare two side by side" plays both versions at once, in step, and lists what you asked for in between and what changed: the plan, the narration word by word, the length, and the scene's code line by line.
- **Go back to a version.** Its clip is still there, so nothing is rendered again, and if you had approved that version it is approved again. The newer version is kept too.
- **Move or delete a scene.** Under "Place in the video", "Move earlier" and "Move later" change where the scene plays, across a chapter's edge too, and "Delete this scene" removes it with everything built for it. Neither builds anything again: each scene keeps its own clip and narration, and the scenes are renumbered. A preview or final video made before the change is marked out of date until you make it again. From a terminal: `npm run studio -- move-scene <project> 2.3 earlier` and `npm run studio -- delete-scene <project> 2.3`.

Because each scene has its own clip, joining the video takes seconds. Changing one scene of a long video costs one scene's build and render, not the whole video's.

### Scene types

Each scene has a type, which decides how it is made.

| Type | What it is | Good for |
|---|---|---|
| `remotion-2d` | A 2D animation written as code with [Remotion](https://www.remotion.dev) and the library in [`packages/lib/`](packages/lib/): shapes, icons, labels and motion timed to the narration | Most scenes. The default |
| `r3f` | A 3D scene written as code with [react-three-fiber](https://r3f.docs.pmnd.rs), drawn frame by frame inside Remotion. The camera, lights and every movement are computed from the frame number | Depth, rotation, and real objects seen from a moving camera |
| `blender` | A scene written as a Python script and rendered by [Blender](https://www.blender.org), with Eevee or Cycles. Needs `npm run setup:blender`. Used in place of `r3f` when the 3D engine is set to Blender, and for every scene when the video is [made only in Blender](#making-the-whole-video-in-blender) | Real light, shadow, reflections and materials; in a video made only in Blender, also words, diagrams, charts and equations |
| `manim` | A mathematical animation written in Python with [Manim](https://www.manim.community/). Needs `npm run setup:manim` | Equations, graphs and geometry that transform step by step |
| `illustration` | One or more of your images with a slow camera move, and labels and arrows that appear on cue | A picture you already have |
| `footage` | One of your video clips, fitted to the narration by trimming, holding the last frame, slowing down or looping, with labels on top | A clip you already have, including an AI-generated one |

Whatever its type, a scene becomes the same thing: a silent clip exactly as long as its narration, with the same captions, the same palette and font, and the same entrance. That is why scenes of different types can sit next to each other in one video and be joined without re-encoding.

Claude chooses a type for each scene when it plans a chapter. Under **Style guide → Kinds of scene** you choose which types it may pick from, and you can change any scene's type by hand before it is built.

### 3D scenes, and models from Blender

A 3D scene is drawn with a real 3D engine, but it obeys the same rule as every other scene: the picture depends only on the frame number. Nothing moves by itself, so a scene rendered twice gives the same frames, and the scene's check refuses the things that would break that (`useFrame`, clocks, random numbers, anything loaded from the internet). The guide Claude follows is [`packages/lib/README-3D.md`](packages/lib/README-3D.md).

To use something you modelled in Blender, such as a camera for a video about how cameras catch light:

1. In Blender, give each part you want to move or point at its own object with a clear name (`Body`, `Lens`, `Shutter`), and export with **File → Export → glTF 2.0** as a single `.glb` file. Leave compression off.
2. Drop the `.glb` under **Assets**. The studio reads it and shows what it found: the named parts, the animations, the size, and four pictures of it. It warns about unnamed parts and very heavy meshes, and refuses files it could not show (Draco or Meshopt compression, separate `.bin` or texture files) with what to change in the export.
3. Claude sees the same list and pictures. In a 3D scene it places your model, moves, hides or recolours its named parts on cue, and plays the animations you made in Blender at the moments the narration calls for them.

The model is yours and stays as you made it; Claude arranges and animates it, and builds the rest of the scene around it.

### 3D models Claude builds in Blender

With Blender set up (`npm run setup:blender`), Claude can also build a 3D model itself, for an object the video's 3D scenes show: a machine, a device, a vehicle, a building, a planet. It writes the model as a short Python file against the helper in [`python/blender/ASSETS.md`](python/blender/ASSETS.md), the studio runs it in Blender without a window, and keeps the result as one of the video's assets, a `.blend` file with a `.glb` copy. From then on it is used exactly like a model you made: Blender scenes and three.js scenes load it, move its named parts and play its animations on cue.

- **The script decides.** Each scene of the script names the 3D models it shows, whoever wrote the script. Claude's scripts and your own text scripts put a line under the paragraph: `[3D: HardDisk | what it is and looks like | parts: Case, Platter, Arm | animations: Spin, Seek]` the first time, and `[3D: HardDisk]` after that. A JSON script describes each model once in a top-level `"models"` list and names it on each scene with `"models": ["HardDisk"]` (see [`packages/lib/guides/own-script.md`](packages/lib/guides/own-script.md)). The lines are never spoken. When you paste a script, a model named but never described, or described without parts, is pointed out.
- **The order.** Outline, script (with the 3D models it suggests, any of which you can leave out), style guide, then the **3D models** stage (shown for every explainer, and passed by itself when the script names none), then shared parts, then the scene lists. An imported script has no script stage, so its models come right after the style guide. In the 3D models stage you see the list first: a model already among the video's assets, your own or one shared from the project or channel, is used as it is, and **Approve the list and build** builds the rest, one run each, while the shared parts are built beside them. You approve each model with the shared parts, before any scene list is written. Until the shared parts are built, a model can be left out, or put back, without changing the script. Every scene whose words the script names a model for carries it in its plan, is a 3D scene, and is warned when it is checked if it does not load the model.
- **Outside the script.** You can also have one built at any time under **Shared parts → Build a 3D model**, from a name and a sentence or two, and a 3D scene that needs one can ask for it there, with a **Build it** button.
- **Your review.** Each model shows from four sides, with its named parts, animations, size and triangle count, and its Blender code. No scene uses it until you approve it. **Ask for a change** has Claude save a new version; the asset keeps its id, so the scenes that load it are rendered again with it and come back for review.
- **Sharing.** An approved model is saved to the video first. **Share with project** copies it into every video of the project, and **Add to channel** into every video of the channel. The copy carries its Python with it.
- **What it is good at.** Objects made of simple shapes, in the video's colours and look. Realistic people, faces and animals do not come out well from code: use your own model for those, or story mode's drawings.

### Rendering 3D with Blender

3D scenes are drawn with three.js unless you choose otherwise. Under **Settings**, **3D engine** offers three choices: **three.js** (the default, fast, runs anywhere), **Blender Eevee** (quick, needs a graphics card) and **Blender Cycles** (the most realistic and the slowest). Like every setting, it is chosen once in the global settings, and can be changed for one project, one video or one scene.

With a Blender engine the whole 3D scene is rendered in Blender. Claude writes the scene as a Python script, `scene.py`, against the helper in [`python/blender/`](python/blender/README.md), and the studio runs it without opening a window. The studio still records the narration and decides the timing, and it draws its own labels, arrows, callouts and captions on top of Blender's frames, so a Blender scene sits next to the others in a video like any other. Your `.glb` models load directly, and so do `.blend` files: drop one under **Assets** and Blender scenes use it as it is.

Blender is installed as a Python module, not as the application:

```bash
npm run setup:blender
```

This needs **Python 3.13 exactly**, creates `.venv-blender/`, downloads Blender (250 to 450 MB), says which graphics cards it can render on, and renders a test frame. It works on Windows, on Linux with an Intel or AMD processor, and on Macs with Apple silicon. Without it the studio works as before and 3D scenes stay three.js.

The same Settings section holds the render choices: samples for final video and for previews, denoising, graphics card or processor, picture size, largest texture, tile size, light bounces, motion blur and a time limit. The defaults fit a graphics card with 8 GB of memory: 128 samples with denoising, textures scaled to 2048 px, tiles of 1024 px. Frames already rendered are kept, so a render that was stopped continues where it was.

Switching a scene between three.js and Blender means its code is written again, because the two share none. The studio marks such scenes as out of date and Claude builds them again, in a new version, with the narration and cues kept; other scenes are left alone. Switching between Eevee and Cycles only renders again.

What a Blender scene cannot do yet: show the video's shared characters and shared parts, which are drawn by the 2D engine.

### Making the whole video in Blender

Under **Settings → Scenes**, **Make every scene in Blender** has every scene of a video made and rendered in Blender, not only the 3D ones. Like every setting, it can be switched on for the whole studio, a channel, a project or one video, and it is off unless you switch it on.

- **Everything is a Blender scene.** Titles, words, diagrams, arrows, bar, line and pie charts, graphs of functions and equations are drawn in Blender too, with a flat kit made for them ([`python/blender/README.md`](python/blender/README.md#flat-scenes-words-diagrams-charts-and-equations)): the camera looks straight at the frame, and things are written on, drawn along their length, grown in or faded in as the narrator speaks. They are drawn in the video's colours exactly. 3D scenes stay 3D, and drawn characters are Grease Pencil cartoon shots where the computer's graphics card can draw them.
- **Equations** are typeset by LaTeX ([MiKTeX](https://miktex.org/download) on Windows) and drawn as curves, so they look as they do in a paper. Without LaTeX they are shown as plain text, such as a² + b² = c², and the scene's check says so.
- **One look.** Every word is drawn in Blender in the video's font, with the same light, camera and materials throughout, and any scene can be opened in Blender as code. The studio adds only the captions, and the final video is joined the usual way.
- **What changes.** Manim and the 2D engine are not used. Nothing is a 2D shared part: something that comes back in several scenes is a 3D model built in Blender, a Grease Pencil drawing, or is described once in the style guide and drawn the same way each time. The style guide plans no 2D parts, and the Characters list offers only "3D" and "cast".
- **Renders take longer.** Every frame of every scene is rendered by Blender. Eevee is quick on a graphics card; Cycles is much slower. Switching this on sets the 3D engine to Blender Eevee if it was three.js, and the Blender render settings then apply to every scene.
- **Switching an existing video.** Scenes not built yet simply become Blender scenes. Scenes already built another way are marked to be built again in Blender, with their narration, cues and what the viewer sees kept, the same way a 3D scene is when its engine changes.

It needs Blender (`npm run setup:blender`). On a computer without it, the setting is kept and the video is made the usual way until Blender is set up.

### Manim scenes

A Manim scene is a Python file. The studio gives it the video's palette and font, the part of the frame that captions leave free, and the time of every cue, so `self.wait_until("area")` holds the picture until the narrator says that phrase. The check runs the scene once without drawing it, which takes a second or two, and reports Python errors with their line, any animation still running when its cue is spoken, and anything cut off by the end of the narration. Manim then draws the scene, and the studio adds captions and overlays on top exactly as for other scenes. The guide Claude follows is [`python/manim/README.md`](python/manim/README.md).

A Manim scene may import only `manim`, `numpy`, `math` and the studio's helper, and may not read files or start programs. This is a check on the code Claude writes, to keep scenes repeatable and self-contained; it is not a security sandbox.

### Your own files, and references

Under **Assets**, drop in images, video clips, sounds and 3D models. Claude can see them and use them in `illustration`, `footage` and `r3f` scenes, so a scene that is hard to draw in code can use a clip you made elsewhere, including an AI-generated one.

Your images and clips are shown as they are. Claude is told to put no credit, source line, watermark or "AI-generated" tag on them and not to filter or recolour them, and the studio refuses a scene whose overlay does so. Labels and arrows are for explaining what the picture shows. If you do want a credit on a scene, say so in a review note on that scene.

Any image or clip can also be marked as a **reference** for style, layout or motion, with a note on what to take from it. A reference is a direction, not a target: Claude looks at it and follows the note, and does not try to reproduce it.

- **For the whole video**, mark it under Assets. Every run sees it.
- **For one scene**, open the scene and attach it under "References for this scene". For a video you pick the moment to follow from one frame of each shot. The scene's builder is shown that frame first, and the scene drawer then shows the reference next to what was built, so you can judge whether the composition was followed.
- **Reference videos are read shot by shot.** The studio finds the cuts, takes the calmest frame of each shot and lays them out on a contact sheet with their times ("Show one frame of each shot" on the asset, or `npm run studio -- keyframes <project> <asset>`). Claude looks at the sheet and at single frames instead of guessing from a video's first picture.

### Reports and other documents

A video can be built on a document: a report to make a case from, a paper to explain, your own notes. Drop it under **Assets** as a `.pdf`, `.docx`, `.txt` or `.md` file, before you approve the outline if the whole video should rest on it.

- **Claude reads it before it writes.** The outline, the style guide and every chapter's script are written by runs that are told the document is the material, read it page by page, and can search it for a figure or a name. They are told to state no number, name, date or quotation that is not in it.
- **Say what to do with it.** Each document has a note, "What Claude should do with it": "argue the case in section 3", or "background only". Without a note it is treated as what the video is about.
- **Its charts can be shown.** Claude can look at any page of a PDF as a picture, cut out a chart or a table, and use it as an image scene with a camera move and labels on top. The image is kept under Assets and says which page it came from.
- **You can check the facts.** A scene that takes facts from a document records the pages they are on. The scene drawer lists them under "Where its facts come from", each a link that opens the PDF at that page.

A PDF that is only pictures of pages, such as a scan, has no text to read or search. The studio says so when you add it, and Claude then looks at its pages one by one, which is slower and less exact; a copy with real text works better. A password-protected PDF is refused. Word and text files have no pages, so they are cut into parts of about a page each, and cannot be looked at as pictures.

```bash
npm run studio -- asset add <project> report.pdf --note "Argue for the recommendation in section 3"
```

The instruction to stick to the document reduces invented facts but cannot rule them out, so check the page references on anything that matters.

### Links: an article to build on, a video to be like

Under **Files → Add a link**, paste an address and choose how to use it:

- **What the video is about.** For an article, a blog post or a link to a PDF. The studio fetches the page, keeps the article's text without the menus and adverts around it, and from there it is a document like any other: Claude reads it before it plans, takes its facts from it, and scenes record where in it their facts are.
- **What the video should be like.** For a piece whose shape you want: how it opens, how it orders its points, its pace and tone. Claude follows how it is built on your video's own subject, takes no facts from it and copies none of its wording. A YouTube link starts out as this.

Any document can be switched between the two on its card, and each has the note "What Claude should do with it".

**YouTube.** From a link the studio gets what YouTube publishes about a video: its title, its channel, its thumbnail (kept as an image and marked as a style reference) and its captions as a transcript with times. It does not download the video, so Claude learns how the video is told, not how it looks or moves. To have Claude follow the look and the motion shot by shot, add a clip of the video as a file and mark it as a style or motion reference. When YouTube does not hand over the captions, the studio says so: open the video, choose "Show transcript", copy the text into a `.txt` file and add that.

**Pages that cannot be fetched.** Member-only Medium stories, pages behind a login, and sites that turn away anything but a person's browser are refused or come back nearly empty. The studio tells you when that happens. Open the page in your browser, print it to PDF, and add the PDF.

```bash
npm run studio -- link <project> https://example.com/an-article --note "Explain the three findings"
npm run studio -- link <project> https://youtu.be/<id> --like --note "The same fast opening"
```

### AI-generated images

The studio can make pictures with Google's Gemini image models (known as Nano Banana), for things code cannot draw: a photograph, a painting, a place, a texture. It is **off for every video until you switch it on** under **Assets → AI images → Allow AI-generated images in this video**, because each image is charged to your Google key.

1. Get a key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey). Image models need billing enabled on the key's Google project.
2. Tick the switch under Assets and paste the key. It is kept in `keys.json` in your projects folder, not in the repository, and is sent only to Google. Setting `GEMINI_API_KEY` before starting the studio works too. The key is asked for once, not per video.

With the switch on:

- **You** can type a description under Assets and press Generate. The image appears with your other files.
- **Claude** may make an image when it plans a chapter or builds an image scene, and uses it in an `illustration` scene with a camera move and labels on top. It is told to do so sparingly, and can make at most 30 per video (`studio.images.maxPerProject`).
- Every generated image shows what it was made from. **Generate again** takes an edited description and replaces the picture; scenes that use it are marked out of date, and "Render all again" redraws them without a Claude run. Remove deletes it.

With the switch off, Claude is told not to plan pictures nobody has, and the tool refuses.

```bash
npm run studio -- images <project> on                 # allow them for this video; "off" forbids them
npm run studio -- image-key <key>                     # keep the key in the workspace
npm run studio -- image <project> "A watercolour of a lighthouse at dusk, no text" --label Lighthouse
npm run studio -- image <project> "The same, seen from the sea" --again <asset id>
```

Settings, under `studio.images` in `pipeline.config.json`:

| Setting | Default | What it does |
|---|---|---|
| `model` | `gemini-nano-banana-2.1` | The image model's id in the Gemini API. `gemini-3-pro-image` is the premium one, `gemini-3.1-flash-lite-image` the cheapest |
| `api` | `interactions` | Google's request style. Set `generateContent` if a model only answers to the older one |
| `size` | (the model's, 1K) | `1K`, `2K` or `4K` |
| `maxPerProject` | `30` | The most images Claude may make for one video. Yours are not counted |
| `engine` | `gemini` | `mock` makes plain coloured placeholders and calls nobody. The stand-in runner uses it |

Generated images carry Google's invisible SynthID watermark.

### Photos from Unsplash

Where a real photograph fits better than a drawing or a generated picture (a place, an animal, an object, a material), the studio can search [Unsplash](https://unsplash.com) and add a photo as an image asset. It is free: Unsplash photos may be used in videos, commercial ones too, and searching costs nothing.

1. Sign in at [unsplash.com/oauth/applications](https://unsplash.com/oauth/applications), create an application, and copy its **Access Key** (not the Secret key).
2. Open **Assets → Photos from Unsplash** and paste the key. It is kept in `keys.json` in your projects folder, not in the repository, and is sent only to Unsplash. Setting `UNSPLASH_ACCESS_KEY` before starting the studio works too. The key is asked for once, not per video.

Then:

- **You** search under Assets, in the shape of the video or another, and press Add on a photo. It appears with your other images and is used in `illustration` scenes like any of them.
- **Claude** can search and add photos when it plans a chapter or builds an image scene (`photo_search`, `photo_add`). It is told to prefer a photograph where the viewer should see the real thing, and to keep generated images, when you allowed them, for pictures no photograph would show.
- A new Unsplash application may ask 50 times an hour, searches and added photos together. The studio says so when the limit is reached; applying for production on your application's page raises it.

What Unsplash's API terms ask for is built in: search results are shown from Unsplash's own addresses, every photo is shown with its photographer and Unsplash, both linked, and adding a photo reports the download to Unsplash, which is what counts it for the photographer. The photo itself is shown in the video as it is, with no credit on screen. Unsplash's licence does not demand one, but it asks for thanks, so the exported `description.txt` and `youtube.txt` get a line such as "Photo by Ada Keeper on Unsplash" for the photos the video's scenes show. Delete the line if you do not want it.

```bash
npm run studio -- photo-key <key>                     # keep the key in the workspace
npm run studio -- photos <project> "lighthouse storm" # search; --shape portrait, --page 2
npm run studio -- photo <project> <photo id> --label "Lighthouse in a storm"
```

Settings, under `studio.photos` in `pipeline.config.json`:

| Setting | Default | What it does |
|---|---|---|
| `appName` | `2d-video-pipeline` | The name of your Unsplash application. It goes into the links back to Unsplash |
| `width` | `2560` | How wide a photo is stored, in pixels |
| `contentFilter` | `high` | `high` leaves out photos that may not suit every audience; `low` is Unsplash's own default |
| `engine` | `unsplash` | `mock` answers with plain coloured placeholders and calls nobody. The stand-in runner uses it |

### Characters

A character that appears in more than one scene is a shared part of its own kind. It is built once, at the Shared parts stage, with [`defineCharacter`](packages/lib/README.md#characters-studio): a fixed drawing size, fixed colours, and a written-out list of poses and expressions. Its preview is a sheet of every pose and every expression, which is what you approve.

A scene can only place the character: where it stands, how tall it is, which pose and expression, which way it faces, and whether it is talking. It cannot stretch it, recolour it or invent a pose, and the scene's check refuses a pose or an expression the character does not have. That is what keeps one character the same in every scene, built in parallel by different runs.

### Story mode: cartoons from your Grease Pencil drawings

The studio has two modes, and the switch between them is at the top of every page: **Explainers** and **Stories**. Everything above describes an explainer. Story mode makes a cartoon from drawings you made yourself in Blender's Grease Pencil, and it has its own lists, its own form for a new story, and its own names for the steps. An explainer is not changed by any of it.

What you bring is `.blend` files: one for each character, set or prop works best. Blender 4.3 files and later open as they are; older Grease Pencil files are converted when they are read. To try the mode before your own drawings are ready, `npm run studio -- sample-cast <folder>` draws two characters and a meadow.

A story goes through these steps, each waiting for your approval like an explainer's:

1. **Cast.** Drop the files under *Cast and assets*. The studio opens each one in Blender, lists its layers, drawings and saved animations, and draws a sheet: the whole figure, and every drawing of every layer that has more than one. Each file gets a **card**: its name in the story, whether it is a character, a set or a prop, who speaks for it, which drawings are its mouth shapes and its open and shut eyes, its **looks** (a named pose or expression: which drawing to show on which layer), and its **animations** (saved actions in the file, by name). The studio guesses what it can from layer names such as "Mouth" and "Eyes"; Claude looks at the sheet and fills in the rest at the Cast stage; you can edit every field.
2. **Story outline** and **story bible.** Claude writes for the cast there is: a story that needs a dragon when there is no dragon says so under "Needs drawing" and works without. The guide it follows is [story.md](packages/lib/guides/story.md).
3. **Cast approval.** Nothing goes on a stage until its card is approved. Approving the stage approves every card, and changing what a card says a member is or does takes its approval back. This is what keeps a character the same in every shot: a shot can ask only for the looks and animations on the card, and cannot redraw, recolour or stretch anything.
4. **Screenplay.** Every line and who says it, as `Name: words`, with what is seen in round brackets. Each character's lines are recorded in the voice on its card, and the narrator's in the video's voice.
5. **Shot list**, then **shots.** Chapters are sequences and scenes are shots. A shot is a scene of the type `cartoon`: a short Python file that puts the set up, places the cast, plays looks and animations at the moments the lines call for, and frames the camera (wide, full, medium, close, cuts and slow moves). What a shot can do is in [CARTOON.md](python/blender/CARTOON.md). Mouths follow each character's own words and characters blink without being asked.
6. **Video**, Shorts, export and everything after are the same as for an explainer.

What it needs: Blender, installed with `npm run setup:blender`, and a graphics card Blender's Eevee can draw with. Grease Pencil is not drawn by Cycles, so a computer where Eevee does not work cannot build cartoon shots, and the mode says so.

What it does not do yet: lip-sync is worked out from the spelling and timing of the words, which is right for a cartoon mouth of up to nine shapes but is not a phoneme-accurate track; a walk needs a walk animation saved in the file, otherwise a move slides the figure; and there is no channel outro of its own.

#### Cast members Claude draws

You do not have to draw the whole cast yourself. Under **Cast**, **Have Claude draw a cast member** takes a name, whether it is a character, a set or a prop, and a sentence or two on how it looks. Claude writes the drawing as a short Python file against the helper in [`python/blender/gp_draw.py`](python/blender/gp_draw.py), following [`python/blender/DRAWING.md`](python/blender/DRAWING.md): flat Grease Pencil shapes on named layers, drawn in the video's colours and look. Every character it draws gets eyes that blink, the nine mouth shapes lip-sync uses, the expressions happy, surprised, angry and sad, and the poses its brief calls for, such as wave or point. The studio runs the file in Blender and adds the result to the cast with its sheet, exactly like a file you dropped in, and it waits for your approval like one.

**Draw it after a shared part** turns one of an explainer's 2D shared parts, such as a mascot, into a cast member: Claude looks at the part's picture and code and draws the same thing in Grease Pencil, so cartoon shots and 2D scenes show one character. This is the fix when a cartoon scene names a shared 2D part: a cartoon shot can only stage the Grease Pencil cast, and now says so, naming the way out.

A drawn member has **Ask for a change**: Claude draws it again in the same asset, keeping its name, its voice and its looks, and the cartoon shots that use it are rendered again. Your own files are never redrawn. An explainer whose scene types include cartoon shows the Cast section too, and its scene lists may only plan cartoon scenes once it has a cast.

**The script names the cast.** You do not even have to ask. A script, Claude's or your own, names each Grease Pencil character, set or prop its cartoon scenes show with a line under the paragraph, the way it names 3D models: `[Cast: Pip | character | A small round kid in a striped scarf]` the first time, `[Cast: Pip]` after that, and `[Cast: Mascot | character | after: Mascot]` to draw it after a shared 2D part. The lines are never spoken. The script stage lists every member the script names, with **Leave out** for any you do not want drawn and **Put back** to change your mind. Once the script and the style guide are approved, Claude draws the members the video does not have, one run each, and every new card waits for your approval under Cast. The cartoon scenes are built only when every member the script names is drawn and approved (or left out); approving the last card starts them.

**3D cartoons.** Set **Cartoon characters** to **3D** in a video's settings and the cast is built in 3D instead of drawn: Claude builds each character, set and prop from simple shapes on a skeleton, following [`python/blender/PUPPETS.md`](python/blender/PUPPETS.md), in a cartoon look of flat colour and ink outlines. Every character gets standard poses (point, shrug, think, sit, happy, surprised...) and moves (wave, nod, talk, walk, laugh...), a jaw or mouth that follows its lines and eyes that blink. Its sheet shows a turnaround, every pose and move, and its face. Shots are staged in 3D ([`python/blender/CARTOON3D.md`](python/blender/CARTOON3D.md)): people sit in booths, hold props, turn to each other, and the camera cuts between wide, medium and close views from the side each speaker faces. A flashback is one line, `s.grade("sepia")`. 3D cartoons need Blender but not Eevee: where Eevee cannot run they draw with Cycles.

### Design guide

**Changing a shared part after it is approved.** On the **Shared parts** tab, every built part has "Ask for a change". Claude saves a new version of that one part, keeping its name and props. Every scene that draws it, approved ones included, is rendered again with the new version and comes back under "Needs your review", so you judge the change where it shows: in the scenes. Shorts that use the video's look get the new version the same way. A finished video goes back to waiting for a new render. Approving the new version of the part is one button and holds nothing back.

Every run that builds a shared part or a scene first reads the studio's design guide, [`packages/lib/guides/scene-design.md`](packages/lib/guides/scene-design.md): one focal point per moment, a layout grid with safe margins, the rule of thirds (a subject on one third line with its words on the other, clear of the captions, and stacked inside the free middle of a Short), text sizes that read on a phone, how much of each theme colour to use, and motion that follows the narration. It ends with a checklist the run holds its test frames against before it submits. The guide is a plain file, so you can edit it to your own taste and the next scene built follows your version.

### Voice

**Style guide → Voice** chooses the narrator and the pace for a project. There are 27 English Kokoro voices, American and British, female and male; "Listen" plays a short sample before you decide. A new project starts with the default in `pipeline.config.json` (`voice.voice`, `af_heart`).

Changing the voice does not build any scene again. Each scene's narration is recorded again in the new voice the next time a preview or the final video is put together, and what happens on screen follows the new timing. Scenes keep their approval.

```bash
npm run studio -- voice <project>                  # the current voice, and the list
npm run studio -- voice <project> bm_george slow   # a voice, and optionally slow, normal or fast
```

### Your own voice

**Style guide → Voice → Clone my voice** makes a narrator from a recording of you. Record 10 to 30 seconds in the page (it shows a text to read), or choose a recording you already have, give it a name such as "My voice", and save. The voice then appears at the top of the Narrator list under **Your voices**, in every project, and is chosen per video like any other. "Listen" speaks a sample in it, and the **Test line** box lets you hear a sentence of your own instead of the usual one.

A good recording is most of the result: a quiet room, the microphone close, no music or echo, one speaker, spoken the way you want your videos to sound. Only clone a voice that is yours or that you have permission to use.

Each voice is listed twice, because there are two ways to make it speak:

| In the list | How it works | Good for | Set up with |
| --- | --- | --- | --- |
| **My voice** | Kokoro speaks the line in one of its own voices, and the [Kanade](https://github.com/frothywater/kanade-tokenizer) model turns that audio into your voice. This is the method of [KokoClone](https://github.com/Ashish-Patnaik/kokoclone). | Speed. About as fast as Kokoro, and what happens on screen is timed to the words exactly as before, because the conversion keeps Kokoro's timing. The sound is yours; the rhythm and accent are Kokoro's. | `npm run setup:clone` |
| **My voice (Chatterbox)** | [Chatterbox](https://github.com/resemble-ai/chatterbox) speaks the text itself in your voice. | Likeness. It also picks up some of how you talk. It is several times slower without an NVIDIA card, and word timings are found by listening to the result, so they are a little less exact. | `npm run setup:chatterbox` |

Start with the first. If it is not close enough, change **starts from** (the Kokoro voice that speaks before the conversion: pick one of your gender with the accent nearest yours), record a cleaner clip, or switch to the Chatterbox entry.

`setup:clone` adds to the environment `setup:voice` made, whichever of Python 3.10, 3.11 or 3.12 that is, and downloads about 1 GB of models the first time. It ends by making `voice-auditions/clone-test.wav`, a woman's Kokoro line re-voiced as a British man, so you can hear that conversion works. `setup:chatterbox` makes a separate environment, `.venv-chatterbox/`, because Chatterbox pins other versions of PyTorch; it is a download of several GB. With an NVIDIA card, run `npm run setup:chatterbox -- --gpu`. Restart the studio after either.

Recordings are kept in the workspace, in `voices/<name>/reference.wav`, never in this repository, and nothing is sent anywhere: both engines run on this computer. Saving under a name that exists replaces that voice's recording, and narration made from the old one is recorded again when next needed. From the command line a cloned voice is named `clone.<name>`, or `clone.<name>.chatterbox`:

```bash
npm run studio -- voice <project> clone.my-voice
```

Licences, for videos you earn money from: Kokoro and KokoClone are Apache 2.0, Kanade and Chatterbox are MIT, and all four allow commercial use. Chatterbox adds an inaudible watermark to what it speaks (Resemble's Perth), which marks the audio as machine-made. YouTube asks you to disclose realistic altered or synthetic content; narration in a clone of your own voice is yours to judge against that rule.

### Styles: the look the whole video is made in

Every video is made in a **style**, chosen on the new-video form and changeable later under **Settings → Look → Style**. The studio's own clean explainer look is the default, so a video you made before styles existed is untouched. Beside it there are 99 film styles, in fifteen families: Chalkboard, Watercolor, Paper-cut Lightbox, Woodcut, Risograph, Blueprint, Isometric Infographic, Swiss Motion Graphics, 1930s Rubber Hose, 16-bit Pixel RPG, Oscilloscope Math, Low-poly Island, Thermal Camera, 3D Map Explainer and the rest. The picker searches them by name (English or Chinese), by what each suits and by what it looks like, and shows each style's six colours. Changed the style after the style guide and shared parts were approved? While no scene is built, **Make the look again** on **Style guide → Look and styles** writes the style guide again in the new style and builds the shared parts again, and keeps your script.

A style is a written guide, not a filter. Choosing one:

- sets the video's six colours, its font and its line style (clean or hand-drawn) to the style's own, and keeps them: when Claude writes the style guide it builds the rulebook around them instead of choosing its own;
- is given to every stage that decides a picture. The style guide writes the style out for this video's subject; shared parts and characters are drawn in it; each chapter's scene list describes pictures that style would make, and prefers the scene types it suits; each scene is built to its surfaces, line, colour, type, motion and joins; the thumbnail is designed in it.
- leaves the words alone. Narration, your own script and an approved script are never touched by a style.

Colours you choose yourself outrank the style: they stay, and only the line style follows it. Every Short of a video is made in that video's style. Going back to "Studio default" lets Claude choose colours and a font again. Changing the style marks scenes already drawn as out of date, and "Render all again" on the Scenes tab redraws them.

#### More than one style in a video

A video can mix styles: Blueprint for the maths, a 1920s newsreel for the history, a halftone dossier for the mysteries. Each chapter has a **Style** on the Plan and Scenes tabs, which is the video's own until you choose another, and a scene can override its chapter's in its drawer. A video uses at most three styles, its own included, so it still reads as one video.

- **Claude can suggest them.** Tick "Let Claude suggest a style for each chapter" on the new-video form (or switch on Settings → Look → "Suggest a style for each chapter"). When it writes the outline, Claude tags each chapter (Maths, History, Mystery...) and picks a style for each kind of part. You confirm or change them on the Style guide page before anything is drawn.
- **One accent and one font.** Forcing every style onto one palette turns them all into the same style, because a style is mostly its ground and its values: paper against slate, monochrome against colour. So a chapter in another style keeps that style's own ground and colours and takes the video's accent colour and font, which is what ties the parts together. Where the video's accent cannot be seen on a style's ground, that style keeps its own. Switch "Mixed styles keep the video's accent and font" off to give each style all its own colours.
- **The joins.** The first scene after a change of style opens on a short wipe in the accent colour, and a picture is never continued across a change of style.
- **What Claude is told.** The style guide gets a section for each extra style. A chapter's scene list and each scene are built in their own style, and shared parts take their colours from the scene they are drawn in.
- **Shorts and the thumbnail are made in one style.** A Short built from scenes of the video takes the style most of those scenes are in; any other Short, and the thumbnail, use the video's own.

Changing a chapter's or a scene's style marks the scenes already drawn in it as out of date, and nothing else.

The 99 styles are adapted from the style guides of [Lemo-Opuscar](https://github.com/lemomo-ai/lemo-opuscar) by Lemomo (LemoLab), under [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/), and changed for this studio. [`STYLE-CREDITS.md`](STYLE-CREDITS.md) says what was taken, what was changed and what the licence allows: in short, non-commercial use and your own films are covered, and putting them into a product needs a licence from LemoLab.

### Colours and font

Claude chooses six colours and a font when it writes the style guide, unless the video is made in a style, whose colours it keeps. You can choose them yourself instead, at any stage, under **Style guide → Look → Change colours and font**: pick a ready-made scheme (Midnight, Paper, Chalkboard, Sunset, Forest, Black and white, Pastel, Blueprint), or set any of the six colours with a colour picker or a hex code, and type a font. A sample shows the combination before you save, and the studio warns when text would be hard to read.

Once you have chosen, Claude keeps your colours and font and writes the style guide around them, including when you ask it to revise the style guide. "Let Claude choose again" hands the choice back. Choose before you approve the outline if you want the whole video built in your colours from the start.

The font is used by name, so it must be installed on the computer that renders. A name that is not installed falls back to Inter or the system's sans-serif.

```bash
npm run studio -- colours <project>                       # show the colours, the font and the schemes
npm run studio -- colours <project> paper                 # a ready-made scheme
npm run studio -- colours <project> primary=#FF6B00 font=Georgia   # single colours and the font
npm run studio -- colours <project> claude                # let Claude choose again
```

Scenes take their colours from the theme, so scenes already drawn only need rendering again, not building again. A shared part or character whose own colours were fixed when it was built keeps them; ask for changes to it on the Shared parts tab.

### The hand-drawn look

Under **Style guide → Look → Lines**, a video can be drawn clean or hand-drawn. A chosen style sets this itself. Hand-drawn makes every edge waver slightly and redraws the wobble a few times a second, the way a line drawn again for each frame does. Captions stay sharp. It applies to 2D, 3D and image scenes, not to video clips and Manim scenes.

Changing the look, the colours or the font marks the scenes already drawn as out of date, and "Render all again" on the Scenes tab redraws them without a Claude run.

### Sound effects and music

**Sound effects.** A scene can put a short sound on a phrase of its narration, such as a pop as a label appears. The sound starts so that it is heard on the word, including a whoosh, whose loudest moment lands on the cue. Six sounds are built in (pop, click, tick, ding, thud, whoosh) and any sound you added under Assets can be used too. The scene drawer lists a scene's effects and when they play.

**Sounds from a description.** A scene can also ask for a sound in words, such as "jet airliner passing overhead, distant roar", for something on screen that has a sound of its own. Claude suggests these while it plans and builds scenes, and your own script can carry them (see [Bringing your own script](#bringing-your-own-script)). Each one is made or found once and kept in the workspace's `sounds/` folder, so the same words give the same sound in every scene, video and Short at no further cost; it also appears under **Assets**, where you can listen to it. The scene drawer says where each came from and has **Make another one**. Where a sound comes from, in order:

1. **A model on your own graphics card**, installed with `npm run setup:sfx`. It runs in half precision, which fits a card with 8 GB such as an RTX 3060 Ti, and takes the card for itself while it works: it waits for Blender renders and narration that are running, they wait for it, and its memory is free again as soon as the sounds are written.

   | Model | Licence | Notes | Setup |
   |---|---|---|---|
   | **Stable Audio Open** (default) | Stability AI Community License: free, also for videos that earn money, under one million US dollars of yearly revenue | Its download asks you to accept the licence once on Hugging Face, with a free account | `npm run setup:sfx -- --hf-token <token>` |
   | **MMAudio** | Code MIT, model weights **CC-BY-NC 4.0**: for videos that do not earn money | Can also watch the scene's finished picture (`"sync": true` in a scene's sound), so the sound follows what moves | `npm run setup:sfx -- --engine mmaudio`, then `"studio": { "sounds": { "engine": "mmaudio" } }` in `pipeline.config.json` |

2. **[Freesound](https://freesound.org)**, searched for public-domain (Creative Commons 0) sounds only, when no model is installed or the model fails. It needs a free API key, pasted under **Style guide → Sound** or set as `FREESOUND_API_KEY`.

All of it is optional. With no model and no key, described sounds are left out, the log says so, and everything else works as before. `npm run studio -- sfx <project> status` says what this machine has.

**Effects under the voice.** An effect longer than a second, such as an engine or rain, is turned down while the narrator speaks and comes back in the pauses; pops and clicks keep their level, because they are meant to land on a word. Under **Style guide → Sound**, next to the voice volume, you set how loud effects are, whether the longer ones dip, and how much of them is left under the voice.

**Music.** Under **Style guide → Sound**, choose one of your sounds as music. It is repeated to the length of the video, fades in at the start and out at the end, plays quietly under the narration and comes up where nobody speaks for a moment, then goes back down before the next words. Short gaps between sentences are ignored, so it does not pump. You set both levels, or keep the music at one level.

**Voice volume.** Voice engines speak at different levels, and most of them quietly. So every narration clip is evened out to one loudness when the sound is mixed, whichever engine or cloned voice spoke it, and the finished mix is set to -14 LUFS, the level YouTube plays videos at, with its loudest moments held 1.5 dB under full scale so nothing clips. Narration you already have is not recorded again. Under **Style guide → Sound**, "How loud the voice is" moves the voice from there: 100% is that standard level, more makes the voice (and so the video) louder against the music and effects, less makes it quieter. The same goes for review copies, previews, the final video, exports and the audio of extra languages. A video whose narration is silent is left as it is.

Sound is mixed when a scene's review copy, a preview or the final video is put together. Changing an effect, the music or a level never renders a scene again.

### Exporting

On the **Video** tab, "Export" makes a package from the approved video, or from one chapter:

| Format | Frame at 1080p | For |
|---|---|---|
| `landscape` | 1920 by 1080 | YouTube, a website, a presentation |
| `shorts` | 1080 by 1920 | YouTube Shorts, Instagram Reels, TikTok |
| `square` | 1080 by 1080 | Feeds that show square video |

The shape the scenes were built in is exported as it is. Another shape is made from the same scenes, and no scene is built again: each scene's picture is placed in the new frame and its subtitles are laid out again for that frame. "How the picture fits" decides the placing:

| Fit | What you get |
|---|---|
| `fill` (the default) | The picture covers the whole frame. A 16:9 video in a 9:16 frame keeps the middle third of its width, and the subtitles lie over the picture, above the part of the screen where phone apps draw their buttons |
| `blur` | The whole picture across the width, with an enlarged, blurred copy of itself filling the rest of the frame, and the subtitles in a band under the picture |
| `whole` | The whole picture on the video's background colour. `--zoom` (1 to 2) draws it larger and crops its sides |

A wide video cannot fill a vertical frame without losing its sides. When the video is meant for phones, choose 9:16 when you create the project: then every scene is laid out for a vertical frame and nothing is cropped.

**Subtitles.** The narration is drawn in the picture word by word by default. "Draw subtitles in the video" under **Style guide → Subtitles** turns that off or on for the project (`npm run studio -- subtitles <project> off`); clips are drawn again the next time a preview or the final video is put together, and no scene is built again. An export has its own "Subtitles in the picture" tick (`--subtitles on|off`), so the same video can be exported both ways. The `.srt` file is written either way.

```bash
npm run studio -- export <project> --format shorts                      # fills the frame
npm run studio -- export <project> --format shorts --fit blur            # the whole picture on a blurred copy
npm run studio -- export <project> --format shorts --subtitles off       # no subtitles in the picture
```

A package is a folder under `exports/` in the project:

- the video, and its subtitles as an `.srt` file
- `thumbnail.jpg`: the thumbnail Claude drew, when "Also draw the thumbnail" is on and the export is 16:9, otherwise a frame from late in the first scene
- `thumbnail-prompt.txt`, for a 16:9 export: the prompt that makes the thumbnail with an image model such as Nano Banana
- `description.txt`: the title, the description, and the chapter times the way video sites read them (`0:00 The question`). With upload details written, this is the full description to paste, hashtags included
- `youtube.txt`, when upload details are written: the title, other titles to try, the description and the tags as one comma-separated line
- `export.json`: the format, size and length, and which version of each scene went in

YouTube takes Shorts of up to three minutes. A longer 9:16 export is still made, with a note, and one chapter can be exported by itself.

### Other languages

A video can be narrated in more languages without being rendered again. The picture is made once, in English. Each extra language becomes an audio file exactly as long as the video, with the same music and sound effects, which you add to the video on YouTube as another audio track (YouTube Studio → the video → **Languages**).

Tick the languages under **Video → Other languages** (or in **Settings → Languages** at any level), then press **Translate and make the audio**. It works from the latest export, so export the video first.

A scene's picture is as long as its English narration, so every line has to be said in the same time:

1. Claude translates each scene's line for the time its English line takes, and keeps the words you listed as they are.
2. The line is recorded and measured against its scene. One that runs over is spoken a little faster, up to the limit in the settings (1.15x to start with, which is hard to notice).
3. Past that limit Claude shortens the line, and it is recorded again.
4. A line that still does not fit, or one you wrote yourself, is spoken as fast as it takes and marked **Too long**, with what to do about it. Nothing is cut off silently.

The music dips under the new speech, not under where the English was. Sound effects stay where they are, because the picture reacts at those moments. Words in the picture and captions drawn in it stay English, so each language also gets its own subtitle file.

Every line is shown next to its English, with a player. Change the wording and press **Save my wording**: your line is kept as written and never translated or shortened again. Making the audio again records only the lines that changed.

| Language | Code | Needs |
|---|---|---|
| Hindi, Spanish, French, Italian, Portuguese (Brazil) | `hi` `es` `fr` `it` `pt` | nothing beyond `npm run setup:voice` |
| Japanese, Chinese (Mandarin) | `ja` `zh` | `npm run setup:languages` |

Each language has a voice setting. It takes one of Kokoro's voices for that language, or `clone.<name>` for a voice you cloned the Kokoro way, which is then laid over a Kokoro voice that speaks the language. A voice cloned with Chatterbox speaks English only for now.

```bash
npm run studio -- languages <project> hi es     # add Hindi and Spanish to the latest export
npm run studio -- languages <project>           # the languages ticked in the settings
```

The export folder gains, per language: `<video>.hi.m4a` (the audio track), `<video>.hi.srt` (subtitles) and, when upload details are written, `youtube.hi.txt` (the title and description in that language). With languages ticked in the settings, every new export makes them too.

Settings, each at the studio, project and video level, and at the scene level where a scene can differ: which languages, the voice per language, the fastest a line may be sped up, words kept as they are, how translations should read, whether subtitles and upload details are translated, and the audio file's kind (M4A, MP3 or WAV).

### Thumbnail

On the **Video** tab, the Thumbnail card has Claude write the video's thumbnail **prompt for an image model** such as Nano Banana, as soon as the outline exists. The prompt is always written. The card shows it with a copy button, `studio thumbnail` prints it, and a 16:9 export carries it as `thumbnail-prompt.txt`. It works by itself: you paste it into an empty chat with nothing else.

The prompt does not dictate the picture. It has three parts. Claude writes a **brief**: what the video is about, the question it answers, what its first seconds show, who it is for and the feeling the thumbnail should leave. The studio adds the upload title, so its words are not repeated, and its **design rules**, the same for every video: one idea read in under two seconds, one subject caught in the middle of an action, the rule of thirds (the subject on the right third line, the words in the open left two thirds), at most three words placed top-left, a dark or solid background, one striking accent colour used once, an arrow to the spot that matters, nothing that could be removed, the question left open, and nothing the video does not deliver. The image model then chooses the subject, the words, the colours and the layout itself. The studio refuses a brief that fixes any of those.

The rules come from [`packages/lib/guides/thumbnail-design.md`](packages/lib/guides/thumbnail-design.md), whose section "The image prompt" turns published evidence and a YouTube packaging expert's principles into rules and lists its sources. The rules as the image model gets them are `IMAGE_PROMPT_RULES` in `packages/core/src/studio/thumbnail.ts`.

**Drawing the thumbnail is optional.** Switch on "Also draw the thumbnail" in the settings (studio, project or video) and Claude also draws it in code at 1280 by 720, checks it at 320 by 180 and at the 160 by 90 a phone shows, and puts it into every 16:9 export as `thumbnail.jpg` at 3840 by 2160, the size YouTube recommends (2160 by 3840 for a Short's cover), as a JPEG under YouTube's 50 MB limit. The prompt asks the image model for the same size. Switched off, which is the default, the export's `thumbnail.jpg` is a frame of the video and you upload the picture you made from the prompt.

"Ask for changes" takes a note ("make the number bigger", "try a red background") and makes a new version; earlier versions stay in the project's `thumbnail/` folder. The guide is a plain file you can edit.

```bash
npm run studio -- thumbnail <project>
npm run studio -- thumbnail <project> --notes "Use the question mark, not the graph"
```

### Title, description and tags

"Write upload details" on the **Video** tab has Claude write what YouTube asks for when you upload: a title of up to 100 characters with two others to try, a description whose first two lines work as the search snippet, tags within YouTube's 500-character limit, and three hashtags. It works from the outline and the narration, so it is best run once the scenes are written. Every field can be edited and has a Copy button, and the chapter times are added to the description from the video itself. The details go into each export as `youtube.txt`.

The details are held to YouTube's own [thumbnail and title tips](https://support.google.com/youtube/answer/12340300): titles are short with the key word first, with at most one word in capitals and one emoji, and one of the five is a plain search title while the others are for viewers shown the video on Home or Suggested. The description's first 150 characters, all that is shown before "Show more", carry the hook and a main word of the title. Chapter times start at 0:00 and are at least ten seconds apart, and the export's notes say when a video has fewer than the three chapters YouTube needs to mark them. The setting **Ends every description** (Output, Upload) holds your channel's closing lines and playlist links, which are added to every description.

```bash
npm run studio -- youtube <project>
npm run studio -- youtube <project> --notes "Aim it at high-school students"
```

### Chapters that read as one video

As soon as every chapter has its scene list, the studio has Claude read the whole narration in one go for how the chapters hang together, without being asked. "Do the chapters read as one video?" on the **Script checks** tab shows what it found: every join between two chapters and whether it holds, what the video keeps coming back to, and the places to change. A finding is one of five kinds: a join that breaks, a term used before it is explained or called by two names, a point explained twice, a thread or question that is dropped, and, when there is an approved script, wording that has strayed from it. "Send to…" hands a finding to the scene or chapter it names; when that chapter's scene list is written again, the narration is read again. The check changes nothing and holds nothing back. Switch it off with **Check how the chapters hang together** under Settings (`checks.coherence`), and run it by hand whenever you like:

```bash
npm run studio -- coherence <project>
```

### Clicks and watch time

The studio plans and writes every video to `packages/lib/guides/retention.md`, its guide for a video people click and keep watching. The outline starts with a **Promise** section (the viewer, the question, a working title, a thumbnail idea, the key visual, the opening line and the stakes), the chapters are ordered as a chain of questions, and the video ends on its answer with no recap. The rules it holds every video to: the first sentence is the most dramatic true moment or claim, with no intro and no channel name; the stakes are said and the key visual is on screen by 0:10; a new question or reveal arrives every 30 to 45 seconds; a long-form video runs five to eight minutes, and the length recommendation for a new video stays inside that unless your description states a longer length. The upload details come with five titles, each under 60 characters with its hook word first, written from the viewer's question, and held to what the video delivers. The title and the thumbnail are made from the same promise and each is shown the other, so neither repeats the other's words.

"Will people keep watching?" on the **Script checks** tab has Claude read the script against that guide and say what would make a viewer leave: the place, the problem and the change to make. It changes nothing by itself; "Send to…" beside a finding hands it to the scene or chapter it names as a review note. Run it when the scene lists are written and before the scenes are built. "Add analytics numbers" takes what YouTube Studio shows for this or an earlier video, and the check starts from those. It also names the chapter that would work best as a Short and the line to open it on, which a 9:16 export repeats in its notes.

```bash
npm run studio -- retention <project>
npm run studio -- retention <project> --notes "38% still watching at 0:30, a drop at 1:10"
```

### Is the answer good?

A hook gets a viewer past the first seconds; the answer decides whether they stay and are glad they did. "Check the answer" on the **Script checks** tab has Claude read the whole script and report five things. It runs only when you ask, never by itself, and is best run once every chapter has its scene list:

- **Payoff**: the promise the title makes and the answer the script gives, a sentence each, rated kept, partly kept or not kept.
- **The reveal**: the one moment a viewer could not have guessed, and the scene it is in.
- **Explain-back**: what a viewer could tell a friend afterwards, in at most three sentences. None means the explanation does not hold together yet.
- **Skipped steps**: a term used before it is explained, a jump in the reasoning, an idea with no example, each with the change to make.
- **Claims**: every number, name, date and cause is read. With documents in the project, each is checked against them and the ones a document contradicts or does not state are listed. Without documents the check cannot look anything up: it lists what it doubts and confirms nothing.

When you have run it and it finds a promise that is not kept, or a script with no reveal, the approval of scene lists is held until you change the script or choose "Build anyway". Everything else is a warning. The check is Claude's reading and can be wrong, so it never has the last word. With no check run, nothing is held.

```bash
npm run studio -- answer <project>          # read the script again
npm run studio -- answer <project> --yes    # build anyway
```

YouTube can test up to three thumbnails and three titles against each other and keeps the one with the most watch time. Every video has five titles to choose from for that. It has one thumbnail; to test a second, make one from the image prompt or ask for a new design from another angle.

## How Claude works on a project

Each piece of work is one Claude Code session, started in the background with `claude -p`. The session gets a role (planner, art director, foundation builder, scriptwriter or scene builder), a task, and a connection to the studio's **MCP server** in [`packages/mcp/`](packages/mcp/). Everything Claude does to a project goes through that server's tools.

| Tools | Who may call them |
|---|---|
| `project_get`, `document_read`, `scene_list`, `scene_get`, `asset_list`, `asset_view`, `reference_keyframes`, `shared_list`, `shared_get` | Every run. They only read |
| `document_save`, `chapters_propose` | The outline run |
| `document_save`, `theme_set`, `shared_plan` | The style guide run |
| `document_save` | The script run, for the script |
| `shared_save` | The shared parts run |
| `scenes_propose` | A scene list run, for its own chapter |
| `scene_save_spec`, `scene_check`, `scene_stills`, `scene_submit`, `shared_request` | A scene run, for its own scene |

The server is started for one run and knows which run it serves, so a scene run can change its own scene and nothing else. There is no tool that approves, deletes, or runs a command. A scene run may also read files, and edit the ones in its own scene folder.

A scene run saves its plan, writes the scene file (`scene.tsx`, or `scene.py` for Manim), and calls `scene_check` until the source rules and the type checker pass. Then it renders test frames with `scene_stills`, looks at them, fixes what it sees, and hands over with `scene_submit`. If a scene needs something that should be shared, it files a `shared_request` for you instead of drawing a private copy.

### Speed

- **Scenes are built in parallel.** Three Claude runs and two renders at a time by default (`studio.lanes` in the settings). More is faster and uses your plan faster.
- **Nothing is done twice.** A scene's narration is recorded again only if its text or the voice settings change. A clip is rendered again only if the scene, its timing, the theme or a shared part it imports changes.
- **A changed shared part marks exactly the scenes that use it as out of date.** The Scenes tab says how many and why, and one button (or `npm run studio -- refresh <project>`) renders them all again with the part as it is now and puts them back up for your review. No Claude run is needed for that.
- **Disk use stays flat as a video grows.** Each scene keeps its clip and one small bundle; the build tool's own cache, which grew by about 250 MB per scene and was never reused, is switched off.
- **The final video renders its missing clips a few at a time** and reuses every clip that is still current, so changing three scenes of a 20-minute video renders three clips.

### Using your graphics card

Rendering has two halves, and the graphics card can help with both. The `render.gpu` setting covers them, and its default, `auto`, uses the card where it works and the processor where it does not.

- **Drawing frames.** Chrome draws every frame. On Windows and macOS it is started with its graphics-card backend (`angle`), which speeds up scenes with 3D, blur, shadows, gradients and large images. Plain text and shapes gain little, because for those most of the time goes to taking each frame out of Chrome.
- **Encoding video.** Each clip is encoded with NVIDIA's encoder (`h264_nvenc`) on Windows and Linux, or Apple's (`h264_videotoolbox`) on a Mac. The studio encodes a few test frames first, so a machine without a suitable card or driver stays on the processor. Intel and AMD cards draw frames, but their encoders are not in the ffmpeg that ships with Remotion, so with those the video is encoded on the processor.

Check what your machine will do:

```bash
npm run studio -- gpu
```

It names the device Chrome draws with (your card, or a software renderer such as SwiftShader) and says whether the hardware encoder works. During a render, the job log says "Drawing frames with the graphics card" and "Encoding video on the graphics card" the first time each happens. On Windows you can also watch Task Manager, Performance, GPU while a final render runs: the "3D" graph is Chrome drawing and "Video Encode" is the encoder.

```json
{ "render": { "gpu": "on" } }
```

`"on"` stops a render with an error when the card cannot be used, which is the quickest way to find out why. `"off"` keeps everything on the processor. Clips rendered before you change the setting are kept: they join with the new ones.

If renders are still slow with the card in use, the processor is the limit. `render.concurrency` (frames drawn at once in one render) and `studio.lanes.renders` (scenes rendered at once) are the two settings to raise, as far as memory allows. Manim scenes are always drawn on the processor.

### What a video used

`npm run studio -- usage <project>` lists what the video's Claude runs cost, by stage and by scene, most expensive first. The same table is under the video's Settings, on the Claude tab. The figures are what Claude Code reports at API prices: on a subscription nothing is charged per run, and they measure how much of your plan a run used. Use it to judge a change, such as building scenes on Sonnet: build one video each way and compare. The script checks and other one-off questions are not counted.

Three things keep scene building, where most usage goes, from using more than it needs:

- A scene run is handed its scene, the style guide, the design guide and the guide for its scene type with its task, so it does not spend a step fetching each.
- A scene run gets one look at its still frames and `studio.maxFixRounds` more. After that it hands the scene over and says what is still not right, and your review notes start a new run with its own looks.
- Runs get the studio's prompt in place of Claude Code's own (`studio.basePrompt`).

### When Claude's usage limit is reached

A long video can use more of your Claude plan than one limit window allows. When Claude Code reports that the limit was reached, nothing fails:

- Every run that hit the limit keeps its place and waits. Runs that had not started yet wait too, instead of running into the limit themselves.
- The studio reads when the limit lifts from what Claude Code reports, shows that time in a banner at the top of the project, and carries on by itself shortly after. If Claude does not say when, the studio tries again after `studio.usageLimit.retryMinutes`, waiting twice as long after each try that fails, up to an hour.
- A run that carries on continues the same Claude session, and everything it had saved is still there. You can keep reviewing, approving and rendering while runs wait.
- "Try now" in the banner ends the wait early, which is useful after you raised your limit.
- A short overload on Claude's side is treated the same way, with a shorter wait.

If you close the studio while runs are waiting or working (Ctrl+C, closing its window, or turning the computer off), they stop, and everything they saved is kept. When you start the studio again, it picks up from there:

- **Claude was working on a stage** (outline, style guide, shared parts, a scene list): the stage says the studio was closed before Claude finished, and **Continue** resumes the same Claude session, which looks at what it already saved and carries on.
- **Claude was building or changing a scene**: the scene shows **Continue building**, which resumes that session with your notes. "Build the remaining scenes" does the same for every such scene.
- **A scene was rendering** after Claude had handed it over: the scene is marked out of date, and "Render it again" draws it without a Claude run.
- **A preview, the final video or an export was being made**: it shows as stopped, and you start it again. Scene clips that were already finished are reused.

Stopping a run yourself with Stop is different: building it again starts fresh. A terminal command run while the GUI is open leaves the GUI's work alone.

## Command line

Everything the GUI does is also a command, which is useful for scripts.

```bash
npm run studio -- new "How noise-cancelling headphones work" --minutes 3
npm run studio -- new "How GPS finds where you are" --minutes 7 --seconds 30   # any length from 10 seconds to 60 minutes
npm run studio -- length "How GPS finds where you are"   # ask Claude how long it should be, before you start
npm run studio -- gpu                       # what the graphics card is used for on this machine
npm run studio -- status <project>          # where it stands and what it waits on
npm run studio -- new "Pip loses a kite and Bo helps to find it" --story --minutes 2   # a story told with your Grease Pencil drawings
npm run studio -- sample-cast ./cast                  # two sample characters and a set, to try story mode
npm run studio -- approve <project>         # approve the current stage and start the next
npm run studio -- start <project> --notes "Open with the hum on a plane"   # ask for changes to the current stage
npm run studio -- scenes <project>
npm run studio -- approve-chapter <project> 1   # approve one chapter's scene list and build its scenes
npm run studio -- revise <project> 1.3 --notes "Make the label larger"
npm run studio -- approve-scene <project> all
npm run studio -- refresh <project>           # render every out-of-date scene again
npm run studio -- assemble <project> --chapter 1    # a preview of one chapter
npm run studio -- assemble <project> --final
npm run studio -- versions <project> 1.3              # a scene's versions, and what was asked after each
npm run studio -- compare <project> 1.3 1 2           # what differs between versions 1 and 2
npm run studio -- rollback <project> 1.3 1            # version 1 is current again; its clip is reused
npm run studio -- export <project> --format shorts    # landscape, shorts or square; --chapter 2, --zoom 1.25
npm run studio -- exports <project>
npm run studio -- usage <project>
npm run studio -- thumbnail <project>                 # Claude designs a thumbnail; --notes to ask for changes
npm run studio -- youtube <project>                   # title, description and tags for the upload
npm run studio -- reopen-outline <project>            # go back to the outline while no scene is built
npm run studio -- keep-outline <project>              # take a reopening back while the outline is untouched
npm run studio -- coherence <project>                 # read the whole narration for how the chapters hang together
npm run studio -- retention <project>                 # read the script for what would make a viewer leave
npm run studio -- answer <project>                    # read the script for whether its answer is good (--yes to build anyway)
npm run studio -- voice <project> bm_george           # the narrator; add slow, normal or fast
npm run studio -- images <project> on                 # allow AI-generated images for this video
npm run studio -- asset add <project> photo.png --reference style --note "the colours, not the people"
npm run studio -- keyframes <project> rival.mp4      # one frame of each shot, and a contact sheet
npm run studio -- reference <project> 1.3 rival.mp4 --reference layout --at 12.5 --note "the split screen"
npm run studio -- look <project> hand-drawn
npm run studio -- colours <project> paper   # or primary=#FF6B00 font=Georgia
npm run studio -- music <project> calm.mp3 --volume 0.12 --pause-volume 0.4    # or "off"; --steady for one level
npm run studio -- sfx <project> off                  # leave out the sound effects scenes ask for
npm run studio -- voice-volume <project> 1.2         # the narration a little louder; 1 is the standard level
npm run studio -- import examples/how-gps-works     # bring a pipeline production in as a project
npm run studio -- --help
```

A scene is named by its label, such as `1.3`, or by its id.

## Where things are kept

Projects live in a **workspace** folder outside the repository: `~/VideoStudio` by default, or `--workspace`, `STUDIO_WORKSPACE`, or `studio.workspace` in the settings.

```
<workspace>/
  studio.db                      SQLite: projects, chapters, scenes and their versions, assets, runs, reviews, clips, renders, exports
  voices/<name>/                 your cloned voices: reference.wav, the recording, and voice.json
  projects/<video>/               one folder per video. A project's shared assets have a folder of the same kind
    assets/                      your images, clips and sounds, stored once by content
    shared/components/           the current shared parts and characters, imported by scenes as "@shared/<Name>"
    shared/versions/, previews/  every saved version of each shared part, and its preview picture
    voice/<scene>/               the narration, one file per wording
    scenes/<scene>/v1/, v2/ ...  one folder per version: spec.json, scene.tsx or scene.py, stills/, clip-*.mp4, review-*.mp4
    renders/                     assembled videos and their .srt subtitles
    exports/<name>/              one folder per export: the video, subtitles, thumbnail, description and export.json
    runs/                        the log of every Claude run
```

The database is the record of what exists and what state it is in. The files are the things themselves, so you can open any scene file or clip directly.

Some settings belong to a project and are changed in the GUI or with the commands above, not in the settings file: the kinds of scene Claude may use, the style, the colours, font and look, the voice volume, the music and its two levels, and whether sound effects play.

The GUI's server listens on your own computer only (`127.0.0.1`) and refuses requests that come from other websites.

### Settings: set once, changed per video

Almost every choice the studio makes is a setting: the 3D engine and Blender's render choices, the narrator, pace and pauses, captions and their style, the style the video is made in, colours, font and look, writing guidance, music and sound effects, narration in other languages, which scene types Claude may use, video quality, how many Shorts and how long, and the rules of the checks.

**Global settings**, top right, is where they are set once. Every video in every project uses them, and a video keeps no copy: change a global setting and every video follows, including the ones that already exist.

A video's own **Settings** tab starts out showing the global values. Changing one there sets it for that video only, and that video keeps its value when the global one changes later. "Use global" takes the change back. A value says where it comes from only when that is not the built-in default.

The everyday tabs (Voice and sound, Look, Writing, Output) are shown first. **Advanced** beside them opens Scenes, Languages and Claude, which most videos never need; an advanced tab with a value set at that level is always shown.

The settings are shown as tabs: **Voice and sound**, **Look**, **Writing**, **Scenes**, **Languages**, **Output** and **Claude**. A number on a tab counts what is set at the place you are looking at. On a video's or a project's tab, **Use global for these** drops everything set there, and **Make these global** moves those values into the global settings so that every video uses them.

Two more places can set a value, for the cases that need them, and the most specific one wins:

- **Project**: the project's **Settings** tab, for when every video of one project should differ from the rest. It sits between the global settings and the video.
- **Scene**: under **Settings for this scene** when a scene is open. A scene can set its 3D engine and Blender choices, its voice, its captions, its entrance, and its voice and speed limit in other languages.

Each place stores only what it sets itself, and each setting says where its value comes from. Changing a setting that affects the picture marks the scenes it touches as out of date, so they are rendered again; nothing else is.

Defaults for a whole computer can also be given in `pipeline.config.json` under `settings`, with the same names the levels use, for example `{ "settings": { "three": { "engine": "blender-cycles" } } }`. They sit below the global settings.

### Model and effort for each stage

Claude does the work in stages, and each stage runs on its own model and at its own effort. Both are under **Settings → Claude**, at the studio, project and video level, and scene building can also be set for one scene, so a scene that keeps coming out wrong can be built again with more thought.

| Stage | What it does | Model | Effort |
|---|---|---|---|
| Outline | Plans the promise, the thread and the chapters | `opus` | high |
| Bible | Chooses the look and writes the rulebook | `opus` | high |
| Shared parts | Builds shared components and characters | `opus` | medium |
| Script | Writes the whole narration | `opus` | high |
| Scene planning | Turns each chapter into its scene list | `opus` | medium |
| Scene building | Writes and checks each scene's code | `opus` | medium |
| Thumbnail | Designs the thumbnail | `opus` | medium |
| Script checks | Coherence, answer and retention checks | `opus` | high |
| Short jobs | Length recommendation, Shorts ideas, upload details, translations | `sonnet` | medium |

The outline, the style guide and the script are short and decide everything after them, so they get the most thought. Scene building is where most of a video's usage goes, so it is the stage to lower first when you run into your plan's limit: set its effort to low, or its model to `sonnet`.

A model is a Claude Code name such as `opus`, `sonnet` or `haiku`, or a model's full name. An effort is one of low, medium, high, extra high (`xhigh`) and max, which is what Claude Code's `--effort` takes, or "The model's own", which passes none. A change applies to runs that start after it, and each run's log says what it ran on.

In `pipeline.config.json` the same choices go under `settings`, by the stage's name in the file: `outline`, `bible`, `foundation`, `script`, `chapter`, `scene`, `thumbnail`, `checks` and `helpers`.

```json
{ "settings": { "claude": { "scene": { "model": "sonnet", "effort": "low" }, "script": { "effort": "max" } } } }
```

`npm run studio -- --model sonnet` (or `PIPELINE_MODEL`) still puts every stage on one model for as long as the studio runs, whatever the settings say; efforts stay as set. A top-level `"model"` in the config file is the model of every stage that no setting names.

### Machine settings

In [`pipeline.config.json`](pipeline.config.json), under `studio`. The voice and render settings described below apply to the studio too.

| Setting | Default | What it does |
|---|---|---|
| `studio.workspace` | `~/VideoStudio` | Where the database and projects live |
| `studio.port` | `4600` | Port of the GUI. Also `--port` or `STUDIO_PORT` |
| `studio.lanes.agents` | `3` | Claude runs at the same time |
| `studio.lanes.renders` | `2` | Scene renders at the same time. Each one runs a browser, so memory is the limit |
| `studio.lanes.light` | `1` | Short jobs, such as recording narration and joining clips |
| `studio.usageLimit.retryMinutes` | `15` | How long to wait before trying again when Claude's usage limit is reached and Claude does not say when it lifts. Doubles after each try that fails, up to an hour |
| `studio.usageLimit.maxTries` | `8` | Tries one run gets at a usage limit before it is marked failed |
| `studio.maxFixRounds` | `3` | Looks at its still frames a scene run gets after the first. When they are used up, no more frames are rendered and the run hands the scene over, saying what is still not right |
| `studio.basePrompt` | `slim` | `slim` gives Claude Code the studio's prompt in place of its own long one, which saves tokens on every step. `claude-code` keeps Claude Code's prompt and adds the studio's |
| `studio.modelTriangleBudget` | `300000` | A 3D model with more triangles than this gets a warning when added: it renders, but slowly |
| `render.gpu` | `auto` | The graphics card. `auto` draws frames and encodes video on it where that works and falls back to the processor. `on` stops with an error instead of falling back. `off` never uses it. Also `STUDIO_GPU` |
| `render.gl` | empty | Pins how Chrome draws. Empty follows `render.gpu`: the graphics card (`angle`), with software (`swangle`) as the fallback for 3D scenes. Also `REMOTION_GL` |
| `render.concurrency` | empty | Frames drawn at once inside one render. Empty is half your processor threads, up to 8 |
| `render.manim.python` | empty | Python to run Manim with. Empty means the one `setup:manim` installed. Also `MANIM_PYTHON` |
| `studio.sounds.engine` | `stable-audio` | The model that makes sounds described in words: `stable-audio`, `mmaudio` (weights CC-BY-NC) or `off`. Also `STUDIO_SOUND_ENGINE` |
| `studio.sounds.fullPrecision` | `false` | Run the sound model at full precision. Half precision is what fits 8 GB |
| `studio.sounds.waitForGpuMin` | `20` | How long the sound model waits for the graphics card while Blender or a voice uses it, before leaving the sounds for the next time |
| `studio.sounds.freesound.apiKey` | empty | A Freesound API key. Better set as `FREESOUND_API_KEY` or pasted under Style guide → Sound |
| `render.blender.python` | empty | Python to run Blender with. Empty means the one `setup:blender` installed. Also `BLENDER_PYTHON` |
| `render.manim.timeoutSec` | `600` | How long Manim may take to draw one scene before it is stopped |
| `render.manim.latex` | `auto` | `off` shows equations as plain text even when LaTeX is installed |
| `runner` | `claude-cli` | `mock` writes fixed samples instead of calling Claude. Also `--runner` or `PIPELINE_RUNNER` |
| `model` | empty | One model for every stage that no setting names, in place of the ones under [Model and effort for each stage](#model-and-effort-for-each-stage). `--model` or `PIPELINE_MODEL` replaces every stage's model |

## Development

```bash
npm test            # the studio and the original pipeline
npm run typecheck   # the studio, the Remotion library and the GUI
```

Tests that render real video run only when `REMOTION_BROWSER_EXECUTABLE` points to a Chrome, and tests of Manim scenes only where Manim is installed (after `npm run setup:manim`, or with `MANIM_PYTHON` set):

```bash
REMOTION_BROWSER_EXECUTABLE=/path/to/chrome npm test
```

Code map:

- `packages/core/src/studio/`: the studio. `db/` and `store/` hold the database and everything kept in it, `model/` the scene format, `renderers/` and `scenes/` turn a scene into stills and a clip, `assets/` reads what you add (models, and the shots of a reference video), `sound/` makes the built-in sounds and mixes voice, effects and music, `assemble.ts` joins clips, `export.ts` makes the other shapes and the packages, `scenes/compare.ts` compares two versions, `tools/` are the tools Claude calls, `runs/` starts Claude and holds the prompts, and `workflow.ts` runs the stages, the queue and the approvals
- `packages/mcp/`: the MCP server that gives a Claude run its tools
- `packages/server/`: the local server behind the GUI
- `packages/web/`: the GUI, a React app that the server bundles when it starts
- `packages/cli/`: the `studio` and `pipeline` commands
- `packages/lib/`: the Remotion library scenes are written with, and its manual. `src/three/` is the 3D half
- `python/manim/`: what Manim scenes build on, the code that checks and runs them, and their manual
- `packages/core/src/` outside `studio/`: the original pipeline, and the voice and render code both share

## Roadmap

1. **Scene studio** (done): projects and database, per-scene clips, images and footage, MCP server, shared parts, parallel scene runs, GUI
2. **More ways to make a scene** (done): 3D scenes with react-three-fiber, models from Blender as glTF, and Manim
3. **Long videos** (done): chapters that are written, approved, built and previewed one at a time, work that waits out Claude's usage limit, and one action to bring out-of-date scenes up to date
4. **Consistency and sound** (done): references for single scenes and reference videos read shot by shot, characters with fixed proportions and colours, a hand-drawn look, sound effects on cue words, and music that dips under the voice
5. **Finishing** (done): comparing versions side by side and going back to one, and export as 16:9, 9:16 or square with a package for upload

Remotion is free for individuals and companies of up to three people. Larger companies need a [Remotion company license](https://www.remotion.dev/license).

## The original pipeline

The pipeline the studio grew out of is still here. It makes a whole video in one pass from the command line, with a fixed team of agents and an approval after each stage, and keeps everything in a production folder inside the repository. The studio reuses its voice and render code, and `npm run studio -- import <production-folder>` turns a finished production into a studio project.

### How it works

```
prompt ─▶ Brief ─▶ [you approve] ─▶ Research + Script ─▶ [you approve] ─▶ Storyboard ─▶ [you approve]
            │                          │        ▲                             │      ▲
         Producer             Researcher, Scriptwriter                 Storyboard artist
                                       └─ Director review ┘                   └ Director ┘

       ─▶ Voiceover ─▶ [you approve] ─▶ Animation ─▶ [you approve] ─▶ Final render ─▶ [you approve]
              │                             │      ▲                       │
            Kokoro                     Animator: draft, check, fix      Remotion
                                         └ test frames ┘
```

Every video gets its own **production folder**. Each agent reads the files written before it and writes its own, and you review those same files. Nothing is hidden inside an agent's memory.

| Agent | Writes | Job |
|---|---|---|
| Producer | `brief.json` | Turns your prompt into a creative brief: audience, goal, tone, length, key takeaways, voice |
| Researcher | `research.md` | Searches the web and writes a fact sheet with a source for every fact |
| Scriptwriter | `script.json` | Writes narration for the ear, split into scenes of 8 to 20 seconds |
| Director | `director-notes/` | Reviews the script and the storyboard, and sends notes back for revision before you see them |
| Storyboard artist | `storyboard.json` | Plans each scene for flat 2D animation: style guide, elements, and animations cued to exact narration phrases |
| Animator | `scenes/s01.tsx`, ... | Writes each scene as a Remotion component, then checks its own test frames and fixes what it sees |

The pipeline code runs the stages in a fixed order and stops at every approval. Agents never move on by themselves. Approved stages are saved, so you can stop at any point and resume later, and a failed agent run resumes from the stage it was in.

Every file is validated against a schema in [`packages/core/src/schemas.ts`](packages/core/src/schemas.ts). If an agent writes an invalid file, it gets the errors and is asked to fix it. The storyboard is also checked against the script: the scene ids must match, and every animation cue must be a phrase the narrator actually says, so the visuals can be timed to the voice in a later phase.

### Voiceover and voice settings

After you approve the storyboard, the Voiceover stage records the narration with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), a free text-to-speech model that runs on your own computer. No AI agent is involved, so it costs nothing.

1. **Respellings.** Words listed in `pronunciations.json` are replaced with how they should be said, for example `"GPS": "G P S"`. Matching is whole-word and case-sensitive. Add your own.
2. **One audio file per scene.** `voice/s01.wav`, `voice/s02.wav` and so on, each with a short pause before and after, plus `voice/full.wav` with every scene joined so you can listen to the whole video.
3. **Timings.** `voiceover.json` records each scene's real length and when every word is spoken, and finds when each storyboard cue phrase is said. The animation stage uses this to sync visuals to the voice. A cue that cannot be found in the spoken words gets an estimated time, and the review lists it.

To pick a voice by ear:

```bash
npm run pipeline -- voices                       # writes voice-auditions/<voice>.wav for each audition voice
npm run pipeline -- voices --text "Your own sentence"
```

At the review you see each scene's real length next to the script's estimate. To change something, edit and choose **e**: the voice or pace for this video in `brief.json`, base speed and pauses in `pipeline.config.json`, respellings in `pronunciations.json`, or wording in `script.json`. Or choose **r** and describe wording changes; the Scriptwriter edits only those scenes. Only scenes whose text or voice settings changed are recorded again, and if the new wording breaks a storyboard cue, the Storyboard artist updates it.

#### Settings

All settings live in [`pipeline.config.json`](pipeline.config.json). The voice and pace in a video's `brief.json` override the defaults for that video.

| Setting | Default | What it does |
|---|---|---|
| `voice.engine` | `kokoro` | `mock` writes silent audio, for testing. `--runner mock` uses it automatically |
| `voice.voice` | `af_heart` | Default Kokoro voice. The Producer puts it in each brief unless your request asks for another |
| `voice.speed` | `1.0` | Base speaking speed |
| `voice.paceSpeed` | slow `0.9`, normal `1.0`, fast `1.1` | The brief's pace multiplies the base speed by these |
| `voice.language` | `auto` | Picked from the voice name (`af_`/`am_` American English, `bf_`/`bm_` British). Or set `en-us`, `en-gb`, or a Kokoro code |
| `voice.padBeforeSec`, `voice.padAfterSec` | `0.3`, `0.3` | Silence before and after each scene |
| `voice.sampleRate` | `24000` | Kokoro speaks at 24000 Hz; other rates are resampled |
| `voice.pronunciationsFile` | `pronunciations.json` | The respelling list |
| `voice.timing` | `kokoro` | Where word timings come from. Whisper alignment can be added if Kokoro's timings prove too rough |
| `voice.python` | empty | Python to run Kokoro with. Empty means the one `setup:voice` installed |
| `voice.auditionVoices`, `voice.auditionText` | 7 voices, one sentence | What the `voices` command plays |

The file also holds `runner`, `model` and `maxDirectorRounds`. Environment variables (`PIPELINE_RUNNER`, `PIPELINE_MODEL`, `PIPELINE_PYTHON`, `PIPELINE_VOICE_ENGINE`) and command-line flags override the file. `PIPELINE_CONFIG` points to a different config file.

### Animation and render

The video is made with [Remotion](https://www.remotion.dev): every scene is a small React component that draws flat 2D motion graphics (shapes, icons, diagrams, labels) frame by frame. The pipeline puts the scenes in order, plays each scene's narration, applies the storyboard's entrance transitions and camera moves, and burns in captions.

**The shared library** in [`packages/lib/`](packages/lib/) gives the Animator building blocks so every scene starts from tested parts: the storyboard's palette and font, 24 flat icons, self-drawing arrows, paths and rings, labels, titles, pulse rings, and timing helpers such as `useCueAppear("pin")`, which starts an animation the moment the narrator says that element's cue phrase. [`packages/lib/README.md`](packages/lib/README.md) is the Animator's manual. Remotion's own [agent skills](https://www.remotion.dev/docs/ai/skills) are installed in `.claude/skills/`, and the Animator loads them when it needs more than the library.

**Animation stage.** For each scene, the Animator writes `scenes/sNN.tsx`. Then the pipeline checks it, without any AI:

1. Source rules: only the allowed imports, no `Math.random()`, no CSS animations, nothing from the internet.
2. Type check with TypeScript.
3. Render test frames to `render/stills/`: just after each cue lands, and near the end of the scene.

If a check fails, the Animator gets the errors and fixes them. When the scene renders cleanly, the Animator opens the test frames and looks for missing elements, overlaps, text that is cut off or too small, and anything under the captions, and fixes what it finds. This repeats for up to `animator.maxFixRounds` rounds. A scene that still fails is swapped for a simple stand-in that lays out its elements, so the video always renders; the Animator's version is kept in `scenes/broken/` and the review flags it.

Then the whole video is rendered at half size to `render/preview.mp4`. The review lists each scene's result and the Animator's notes. To change things, choose **r** and describe them. Name scenes as `s03` or `scene 3` (or `scenes 2-4`) and only those scenes are redone; notes that name no scene go to every scene. You can also edit `scenes/*.tsx` yourself and choose **e**: your edits are type-checked, test-rendered and previewed.

To scrub through the video frame by frame, open it in Remotion Studio:

```bash
npm run pipeline -- studio <production-id>
```

**Final render stage.** Renders the full-size video to `final/<title>.mp4`, with the narration, burned-in captions and music if you set it, plus `final/<title>.srt` subtitles for uploading. Notes with **r** go to the Animator and the video is rendered again. To change render settings, edit `pipeline.config.json` and choose **e**.

The studio downloads a headless Chrome for Remotion once (about 100 MB, about 300 MB unpacked), and every render and every Claude run shares that copy. To use a Chrome you already have, set `render.browserExecutable` or `REMOTION_BROWSER_EXECUTABLE`.

#### Render settings

| Setting | Default | What it does |
|---|---|---|
| `render.fps` | `30` | Frames per second |
| `render.resolution` | `1080` | Short side in pixels: 1920x1080 for 16:9, 1080x1920 for 9:16, 1080x1080 for 1:1 (from the brief) |
| `render.previewScale`, `render.stillScale` | `0.5`, `0.5` | Size of the preview and the test frames, as a fraction of full size |
| `render.codec` | `h264` | Also `h265`, `vp8`, `vp9` (WebM) or `prores` (MOV) |
| `render.crf`, `render.previewCrf` | `18`, `30` | Quality of the final video and the preview. Lower is better and bigger |
| `render.concurrency` | empty | Frames rendered at once. Empty lets Remotion choose |
| `render.browserExecutable` | empty | Chrome to render with. Empty means Remotion downloads its own |
| `render.transitionSec` | `0.4` | Length of each scene's entrance transition |
| `render.outputDir` | `final` | Where the final video goes, inside the production folder |
| `render.captions.enabled` | `true` | Burn captions into the video |
| `render.captions.fontSize`, `.position` | `54`, `bottom` | Caption size, and `bottom` or `top` |
| `render.captions.highlight` | `accent` | Colour of the word being spoken: a palette key or a hex colour |
| `render.captions.combineWithinMs` | `1200` | Words spoken within this time share a caption line |
| `render.music.file`, `render.music.volume` | empty, `0.12` | Background music file (relative to the repo root), looped under the narration. Empty means no music |
| `animator.maxFixRounds` | `3` | Check-and-fix rounds per scene after the first draft |
| `animator.stillsPerScene` | `3` | Test frames per scene for each check |
| `animator.parallelScenes` | `1` | Scenes animated at the same time. Faster, but uses your plan faster |

### Running agents: three runners

Each agent is a Claude Code session with its own role, tools and task. How those sessions run is a setting:

| Runner | Signs in with | Use it for |
|---|---|---|
| `claude-cli` (default) | Your Claude Code login (Pro or Max plan). Runs `claude -p` for each agent | Building and testing without paying per use. Your plan's usage limits apply |
| `agent-sdk` | `ANTHROPIC_API_KEY`, billed per use. Uses the Claude Agent SDK | Running unattended or at higher volume |
| `mock` | Nothing. Writes sample "How GPS works" files, and a simple generic scene for each animation | Testing the flow, approvals and file handling for free |

Choose with `--runner <name>` or the `PIPELINE_RUNNER` environment variable. Agents use the `opus` model by default; change it with `--model sonnet` or `PIPELINE_MODEL`.

### Usage

```bash
# Start a new video
npm run pipeline -- new "Explain how GPS works for curious teenagers, about 75 seconds"

# Or put a longer request in a file
npm run pipeline -- new --file my-request.md

# Resume a production you paused
npm run pipeline -- run 2026-11-18-explain-how-gps-works-for

# See where a production is
npm run pipeline -- status 2026-11-18-explain-how-gps-works-for
npm run pipeline -- list

# Try the whole flow for free, with sample files
npm run pipeline -- new "How GPS works" --runner mock
```

At each review you see a summary and the file paths, and choose:

- **a**: approve and move to the next stage
- **r**: request changes. Type your notes; the agents revise and the Director reviews again. The previous version is kept in `history/`
- **e**: edit the files yourself, then press Enter. Your edits are validated
- **q**: stop here and resume later with `run <id>`

### Example output

[`examples/how-gps-works/`](examples/how-gps-works/) holds a real pre-production run, made with the `claude-cli` runner and Opus from the prompt "Make an explainer video on how GPS works". It has the brief, research, a 7-scene script (about 79 seconds), the storyboard and the Director's reviews. The Director sent the storyboard back once, and the Storyboard artist fixed 3 scenes. The run took 8 agent runs, about 8 minutes, and Claude Code reported an equivalent API cost of about $2.

`examples/how-gps-works/scenes/` holds the Animator's 7 scenes for that storyboard, from a real run with Opus (the voice was a silent stand-in, because Kokoro could not be installed where it ran). With 4 scenes at a time, the animation stage took about 15 minutes and 21 agent runs, and Claude Code reported an equivalent API cost of about $10. The checks caught type errors in 3 scenes, and the Animator's look at its test frames led it to fix 3 more: faint signal rings, a dot cut off by the phone screen, and a tilted map leaving the safe area. `animation-status.json` has its notes.

### Production folder

```
productions/<id>/
  prompt.md          your request
  inputs/            your images and reference files (used in later phases)
  brief.json         Producer
  research.md        Researcher
  script.json        Scriptwriter
  storyboard.json    Storyboard artist
  director-notes/    Director reviews, per revision and round
  voice/             Kokoro audio: s01.wav, s02.wav, ... and full.wav
  voiceover.json     real scene lengths, word timings and cue timings
  scenes/            Animator: one Remotion component per scene, and its last self-review
  render/            generated Remotion project, test frames (stills/), preview.mp4, animation-status.json
  final/             the finished video and its .srt subtitles
  history/           earlier versions, saved before each revision
  logs/              one record per agent run, with its prompt, reply and reported cost
  state.json         which stages are approved
```
