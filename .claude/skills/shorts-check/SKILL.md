---
name: shorts-check
description: Write, review or fix a YouTube Short made in the studio. Use when asked for a Short's script, hook, title, cover or thumbnail prompt, why a Short is swiped away or gets few views, or when a Short was written to long-video rules or its thumbnail prompt says 16:9.
---

# Shorts check

A Short is not a small long video. Its rules are in `packages/lib/guides/shorts.md`. Read
it first, from start to end. For a Short it wins wherever it differs from
`packages/lib/guides/retention.md`, which is for long videos; the `retention-check` skill
covers those.

The studio treats a video as a Short when it is vertical (9:16) or was planned from a long
video as one of its Shorts. Then the planner, the scriptwriter, the scene builder and the
thumbnail designer are all given the Shorts guide, and the image prompt asks for a vertical
cover.

## The standing rules

Check each one before a Short's script, title or cover is handed over, and do not relax
one without the person saying so.

Script:

- One idea, said in one sentence before anything is written. Not a summary of the long
  video.
- The hook is spoken in the first second, over the most striking picture, already moving.
  No greeting, no channel name, no "did you know", no title card.
- By three seconds the viewer knows what they get.
- The picture changes every two to four seconds. One sentence, one picture, 5 to 12 words
  a scene.
- It ends on the payoff and stops. No recap, no call to follow. Where it comes naturally,
  the last line leads back into the first.
- As short as the idea allows, and never padded: about 75 words for 30 seconds, 110 for
  45, 150 for 60.
- It makes sense to someone who never sees the long video.

Frame:

- Vertical, 1080 by 1920. Everything that matters sits in the middle: clear of the top
  fifth, the bottom fifth and the right edge, where the app's buttons and labels are.
- Type readable on a phone at arm's length, at most five words on screen at once, captions
  on.

Title:

- Under 40 characters where the idea allows it, never over 60, hook word first.
- Not the first spoken sentence. No "#shorts".

Cover (the Short's thumbnail):

- Vertical, 9:16. Never 16:9. One subject in the middle, at most three words centred above
  it, a dark or solid background, one accent colour.
- The Nano Banana prompt asks for a "cover image for a YouTube Short, 9:16 vertical". The
  studio writes that line and the rules; the brief only says what the Short is about. If
  a Short's prompt says 16:9, the video is not marked as a Short: check its shape.
- YouTube's "Test & compare" does not take Shorts, so there is one cover.

## Make Shorts from a long video

In the studio's app, choose "The full video and Shorts" or "Shorts first" under Make when
the video is created, or use Shorts in the video's sidebar, and choose how many
and how long. There is no command for it. Each Short is a vertical video that lives inside
its long video, listed on that video's Shorts page, with its own angle and hook. It takes
the long video's research and assets, including what is added there later, and goes
through the same stages as a long video. Unless switched off, it is drawn with the long
video's bible, colours, characters and shared parts, and waits for them if they are not
approved yet. With "Shorts first" the long video makes its bible and shared parts and is
then held until "Make the full video" is pressed. A Short can also be built
from scenes the long video already has: on the Shorts page, a title brings a suggested pick
of scenes, the person settles it, the narration is written new, and each scene is redrawn
for the vertical frame from the one picked. Each angle is different:
a fact, a mistake, a question, a number, a before and after.

## Check a Short's script

Run the check once the scene list is written, before the scenes are built:

```
npm run studio -- retention <short>
```

For a Short the check reads the script against the Shorts guide as well. Act on findings
on the opening first: in a Short the opening is most of the video.

## Write the title and the cover prompt

```
npm run studio -- youtube <short>
npm run studio -- thumbnail <short>
```

The first writes five titles to the Shorts rules. The second writes the cover's image
prompt, vertical, ready to paste into an image model with nothing else. The prompt asks
for 9:16 at 2160 by 3840, the size YouTube recommends for a Short's cover, composed on the
rule of thirds: the words on the upper third line and the subject's point of interest on
the lower one, inside the middle of the frame.

Scenes of a Short stack the same way: the focal point on the upper third line of the free
middle window and the label or result on the lower one, centred left to right, with the
captions under them (`packages/lib/guides/shorts.md`, "The frame").

## Read numbers from YouTube Studio

Shorts have their own numbers, under Analytics, Content, Shorts.

- Many swiped away, few viewed: the first second. Check the first frame and the first
  sentence before anything else.
- Viewed, but a low average percentage watched: the middle stalls or the Short is too
  long for its idea. Cut, and make the picture change more often.
- A drop at one time: the scene at that time.
- A cliff just before the end: the Short announced that it was over. End on the payoff.
- Few views after a good start: YouTube showed it to a first audience who did not stay.
  The next Short on the subject needs a different hook, not a different subject.

Never raise views with a hook the Short does not pay off.
