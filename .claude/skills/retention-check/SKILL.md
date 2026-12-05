---
name: retention-check
description: Review or fix a studio video's script for clicks and watch time. Use when asked why a video has low CTR, low average view duration or few impressions, to check a script's hook, pacing or ending, or to act on numbers from YouTube Studio.
---

# Retention check

The studio's rules for a video people click and keep watching are in
`packages/lib/guides/retention.md`. Read it first. The planner and the scriptwriter follow
it when they write; this skill is for checking what they wrote and for acting on real
numbers afterwards.

## The standing rules

These hold for every video. The guides carry them in full; check each one before a script,
a title or a thumbnail is handed over, and do not relax one without the person saying so.

Hook, the first thirty seconds:

- Open on the most dramatic true moment or claim. No intro, no channel name, no "in this
  video".
- By 0:10 the stakes are said in one sentence and the key visual is on screen.
- Every 30 to 45 seconds a new question or a reveal, to the end of the video.

Titles:

- Five options, each under 60 characters, hook word first.
- The video fully delivers what the title promises. No hype it cannot back up.
- Written from the viewer's search or curiosity, not as a summary.

Thumbnails (`packages/lib/guides/thumbnail-design.md`):

- One subject, high contrast, at most three big words, readable at phone size. The picture
  at 160 pixels wide decides.
- The thumbnail adds curiosity. It never repeats the title.
- One thumbnail per video, always written as a ready-to-paste prompt for an image model
  such as Nano Banana. Drawing it in the studio as well is the setting "Also draw the
  thumbnail", which is off unless the person switches it on.
- The prompt follows the evidence in the guide's section "The image prompt": one idea read
  in under two seconds, a face only when the video has one, words top-left, one saturated
  background, a concrete subject with one thing left open.
- The prompt works by itself: it opens with what the video is about, and the person pastes
  it into an empty chat and adds nothing. Its background is dark or one solid colour, its
  words are written first, the still feels as if it is moving, the accent colour is used
  once, and with the words covered the picture still says what the video is about.

Length: a long-form video runs five to eight minutes. A script that runs longer is cut,
starting with what is off the promise.

## Check a script

Run the check once the scene lists are written, before the scenes are built, because a
change to the script is cheap then:

```
npm run studio -- retention <project>
```

It reads every word of narration against the guide and answers with a verdict, the promise
as a viewer would read it, and findings. Each finding names one place (the opening, the
ending, the title and thumbnail, or a scene such as "2.3 Scene title") and the change to
make. It changes nothing in the project. The same check is the "Will people keep
watching?" card on the Video tab.

Act on findings from the most severe down:

- A finding on the opening, the ending or the order of chapters is a change to the outline
  or to a chapter's scene list. Send it as the review note on that outline or chapter.
- A finding on one scene is a review note on that scene.
- A finding on the title and thumbnail: write the upload details again
  (`npm run studio -- youtube <project> --notes "..."`), which gives five titles, or ask
  for a new thumbnail (`npm run studio -- thumbnail <project> --notes "..."`), which writes
  its image prompt, and draws it when that setting is on. They are a pair: neither repeats a word of the other.
  The export folder holds `thumbnail-prompt.txt` beside `thumbnail.jpg`.

Run the check again after the changes. Stop when the verdict is "ready"; do not chase low
findings.

## Check the answer

A hook only gets a viewer past the first seconds. Whether they stay, and are glad they did,
depends on the answer. The studio reads the whole script for that only when asked, never
by itself. Run it once every chapter has its scene list:

```
npm run studio -- answer <project>
```

It reports the payoff against the title's promise, the one reveal, what a viewer could
repeat afterwards, skipped steps, and the claims to verify. A promise that is not kept or a
missing reveal holds scene lists back until the script changes or the person accepts it
with `--yes`. Never pass `--yes` yourself: that choice is the person's.

Without documents in the project the check cannot confirm a fact. Tell the person which
claims it marked, and that the rest were not verified.

## Read numbers from YouTube Studio

Pass what the person reports with `--notes`, in their words:

```
npm run studio -- retention <project> --notes "38% still watching at 0:30, drop at 1:10, average view duration 0:52 of 3:20, CTR 2.1% mostly from Browse"
```

How to read them:

- Low impressions with normal CTR and watch time: YouTube has not found the audience yet.
  The script is not the problem. Keep the subject and the packaging consistent across
  videos.
- Low CTR: the title and thumbnail do not open a question for the people being shown the
  video. Half of all channels sit between 2% and 10%, and CTR falls as a video is shown
  more widely, so compare with the channel's own earlier videos, not with a target.
- CTR under 2% on a video that has been shown for a few days: the packaging is the first
  thing to change. Ask for a new thumbnail from another angle and pick the
  title from the five by the viewer's question, not by what sums the video up.
- 40% or more gone by 1:00: the opening. Check, in this order, that the first sentence is
  the most dramatic moment the video has, that the stakes are said by 0:10, that the
  thumbnail's subject is on screen by 0:10, and that the first real piece of the answer
  arrives by 0:30. Then look for the first stretch of 45 seconds without a new question.
- An average view duration that is a small share of a video over eight minutes: the video
  is too long for what it promises. Cut it to five to eight minutes before anything else.
- Good CTR and a low share still watching at 0:30: the opening does not deliver on what the
  title and thumbnail promised. Fix the first sentence or the packaging, whichever is
  wrong about the video.
- A dip at one time: the scene at that time. Viewers skipped or left there.
- A slow slide through the middle: runs of "and then". Look for the missing "but".
- A cliff near the end: the video announced that it was over.

Never raise CTR with a promise the video does not keep. YouTube recommends such videos
less, because viewers leave them early.
