# Designing a thumbnail

A thumbnail has one job: make the right viewer stop scrolling and click. Most people see it
at the size of a postage stamp, next to nine others, for less than a second. This guide is
how the studio designs one. A thumbnail is not a frame of the video and not a title card.

## Start from the click, not from the video

1. Write down who the viewer is and what they are curious about before they have seen
   anything.
2. Find the single most surprising, valuable or strange thing the video shows or proves.
   That is the promise. The thumbnail shows the promise, and only the promise.
3. The thumbnail and the title work as a pair. The title states the topic; the thumbnail
   adds the feeling, the stakes or the question. Never repeat the title's words in the
   thumbnail.
4. The thumbnail shows what the video opens on. The subject of the thumbnail is on screen
   in the first seconds of the video, so a viewer who clicked sees at once that they are in
   the right place. A thumbnail of something that only appears at minute six reads as a
   broken promise at second five.
5. The promise must be true. A thumbnail that the video does not pay off costs watch time,
   and watch time is what the click was for.

## The three-element rule

A thumbnail has at most three elements:

- **one subject**: the object, diagram or character the video is about, drawn large;
- **one short text**: zero to three words;
- **one emphasis device**, if it helps: an arrow, a circle, a "vs", a big number.

Everything else is removed. If you cannot delete an element without losing the idea, it
stays; otherwise it goes.

## Curiosity

Give the viewer a question they can only answer by clicking. Ways that work for explainer
videos:

- **A gap**: show the result without the cause, or the before without the after ("Why does
  this float?").
- **A contrast**: two things side by side that should not be equal, or one thing that is
  far bigger than expected. Before and after, expected and real, small and huge.
- **A number with stakes**: "$1,000,000", "0.5", "165 years", set huge. A number is more
  specific than an adjective and reads at any size.
- **Something that looks wrong**: an everyday object doing what it should not.
- **A pointer at a small detail**: an arrow or circle on one spot says "look here, this is
  the secret" without giving it away.

Show the unfinished moment: the instant before the answer. A proof with one line that does
not follow, a graph just as it spikes, an equation with the question mark still on it, a
machine a moment before it fails. The finished, tidy picture has nothing left to ask.

Do not answer the question in the thumbnail.

## Text

- Zero to three words. Under 20 characters in total. A formula such as "1 ≠ 0.999?" counts
  as its parts.
- Never a word that is in the title. The title is printed right under the thumbnail, so a
  repeated word is wasted space. The text adds the tension the title does not have.
- Words carry emotion or stakes, not description: "UNSOLVED", "$1M PRIZE", "IT'S WRONG",
  not "The Riemann Hypothesis Explained".
- Set it huge: the capital letters at least 15 percent of the frame's height, which is 110
  pixels or more on a 720-pixel-high frame. Two lines at most, one to two words a line.
- The heaviest weight the font has (800 to 900). All capitals is fine for one to three
  words.
- Give every letter a dark outline of 8 to 12 pixels or a solid block behind the words, so
  the text holds on any background. Fill in white, or in the one bright colour.
- One word may take the bright colour, the one that carries the stakes.
- Keep text out of the bottom-right corner: the video's length is printed there. Keep it
  inside a margin of 5 percent of the frame on every side.
- Put the text on the left or the top and the subject on the right, or the other way round.
  Never text across the subject.

## The subject

- One subject, filling 40 to 60 percent of the frame. Crop it boldly: it may run off an
  edge.
- Draw it simpler than in the video: thicker outlines (8 pixels or more), fewer parts,
  larger features. Detail under 12 pixels wide does not exist at stamp size.
- Separate it from the background with a rim: a light outline, a glow or a clear change of
  brightness. The subject's outline should be readable as a silhouette.
- If the video has a character, use it, large, with a strong expression (surprised,
  puzzled, shocked) and looking or pointing at the other element. Faces and eyes pull
  attention more than anything else. If it has no character, do not invent a face.
- An explainer's subject is often a diagram. Then show the one moment of the diagram where
  something is visibly at stake, not the tidy finished version.

## Colour and contrast

- Bright and saturated beats subtle. Thumbnails sit on white, on dark grey and on black,
  so neither a white nor a black background separates on its own: use a saturated or a
  strongly graded background, or a dark one with a bright subject and rim.
- Two or three colours in total, far apart: one for the background, one for the subject,
  and one bright accent used once, on the arrow, the circle or the word that carries the
  stakes. No mid-tones and no soft gradients between similar colours: at stamp size they
  turn to grey. Yellow, red, orange, cyan and bright green read best
  small. Start from the video's theme so the thumbnail belongs to the video, and push its
  colours brighter if they are muted.
- The contrast between the text and what is behind it should be extreme, the kind you can
  read with your eyes half shut.
- Add depth cheaply: a radial gradient that is lighter behind the subject and darker at
  the corners pulls the eye in.
- Avoid large areas of pure red text on pure blue, or thin light text on mid-tones.

## Composition

- The frame you draw in is 1280 by 720. The studio exports the drawing at 3840 by 2160,
  the size YouTube recommends, so lay it out on the 1280 grid and keep every shape a
  vector: SVG, text and plain elements stay sharp, a small bitmap does not.
- Compose on the rule of thirds, which is YouTube's own advice for thumbnails [9]. Cut the
  frame into a three-by-three grid with two vertical and two horizontal lines:
  `useTheme().thirds` gives them in pixels. The subject's centre sits on the right
  vertical line, never in the dead centre, and the part the eye should land on, the eyes,
  the point of contact, the spot the arrow points at, sits where that line crosses the
  upper horizontal line. The words fill the open left two thirds, starting top-left.
- The subject is on the right and the words on the left because words are fixated first
  and most in the top-left [5], and because the subject then looks or points into the
  open side. Mirror it only when the subject itself faces right, and then keep the words
  clear of the bottom-right corner.
- Whatever looks, points or moves, does so into the open two thirds, towards the words,
  not out of the frame.
- A Short's cover is upright, so its thirds are stacked: the words on the upper horizontal
  line, the subject's point of interest on the lower one, both centred left to right.
- Make a clear reading order: the eye lands on the subject, moves to the text, and ends on
  the emphasis device, or text first and then the subject. Lines, arrows and a character's
  gaze should lead along that path, not out of the frame.
- Leave some empty background. A crowded thumbnail reads as noise.
- Tilt is allowed: text or the subject rotated 3 to 6 degrees adds energy. Rotate one
  thing, not everything.
- Arrows are thick (16 pixels or more), curved, in the bright colour, with a dark outline,
  and point at one precise spot.

## Stand out from the feed

A thumbnail is never seen alone. It sits in a row of others on the same subject.

- Picture that row before you choose colours. Thumbnails on science, mathematics and
  technology are mostly dark blue or black with white text and a glow.
- Do the opposite of the row where the video's look allows it: a bright or warm background
  among dark ones, one flat colour among busy ones, a large plain shape among detailed ones.
- Different is not louder. One thing unlike its neighbours is enough.

## One style across videos

A viewer who liked one video should know the next one is from the same channel before they
read a word.

- Keep the same from video to video: the font and its weight, where the text sits, the
  outline treatment, and the accent colour.
- Change from video to video: the subject and the background colour.
- The video's theme font and its accent colour are the starting point. Do not pick a new
  display font for one thumbnail.

## The image prompt

Every video gets an image prompt: a ready-to-paste text prompt for an image model such as
Nano Banana, which designs and makes the thumbnail. It is always written. Drawing a
thumbnail in code as well is a setting the person switches on.

The prompt does not dictate the picture. It has three parts: what the video is about, the
freedom the model has, and the rules it must keep. You write the first part, the brief.
The studio adds the other two, so that every prompt carries the same rules, and the upload
title, so the model can avoid its words. The image model then chooses the subject, the
words, the colours and the layout itself. A model given a reason and rules finds ideas a
fixed description would have ruled out; a model told every word and position can only
copy.

The rules the studio adds are the ones below, from the evidence and from a YouTube
packaging expert. They are kept in the studio's code as `IMAGE_PROMPT_RULES`; when a rule
here changes, change it there.

### What the evidence says, and the rule that follows

The numbers below come from the sources listed at the end of this guide. Most of them
describe what successful thumbnails share, not what caused the success, so they set
defaults, not laws. The video's own test on YouTube has the last word.

- **One idea, read in under two seconds.** Netflix measured about 1.8 seconds of attention
  per title, with the picture taking most of it [1]. So: one subject, one short text, one
  device, as the three-element rule says. Describe nothing else into the prompt.
- **Few figures.** Netflix's pictures lost sharply once they held more than three people
  [1]. So: one subject. If there is a person or character, one, never a group.
- **A face only when the video has one, and then with a real emotion.** Faces are on 69
  to 80 percent of breakout thumbnails in one sample of 500 [2], but across 300,000 videos
  thumbnails with and without faces performed about the same, and the effect changed by
  subject [3]. Where a face is shown, a complex, readable emotion beats a blank one [1],
  and the exaggerated open-mouth face is on only about 5 percent of breakouts [2]. So: ask
  for a face only if the video has a character or a presenter; give it the one emotion
  that fits the stakes (puzzled, alarmed, delighted) and a gaze at the subject. Never
  invent a shocked stranger. For an explainer the subject is usually the object or the
  diagram.
- **A diagram needs its highlight and its label.** In a study of chart thumbnails, the ones
  that drew attention and were understood paired the picture with a highlight, a short
  label and, where it fit, a recognisable human figure [4]. So: when the subject is a
  diagram, show one moment of it, mark the one spot that matters, and let the words name
  what is at stake there.
- **Words are looked at first, so they carry the hook.** On phone screens people fixate
  text before faces when both are present, and the top-left of the frame most of all [5].
  So: put the words top-left or left, the subject right, and make the words the tension,
  not a label.
- **At most three words.** More than a quarter of breakout thumbnails have no text and a
  quarter have one to three words [2]. Three to five large words were associated with more
  clicks from search and fewer from the home page and suggested videos [6], which is where
  an explainer is mostly found. So: zero to three words, huge. Never a sentence.
- **Bright and saturated, for legibility.** Bright, saturated backgrounds were associated
  with more clicks than muted or dark ones [6]. High contrast is on about half of breakout
  thumbnails and no more common among the biggest [2], and colour by itself did not pull
  the eye in the phone study [5]. So: use contrast so the subject and the words can be read
  at 160 pixels, with one saturated background colour. Loud colour is not a substitute for
  an idea.
- **Concrete subject, one thing left open.** Across 8,977 headline tests, the vaguest and
  the most concrete headlines both lost; the winners named something specific and held one
  thing back [7]. So: the viewer can tell what the picture is of, and cannot yet tell how
  it ends. Show the unfinished moment.
- **Honest, because watch time decides.** YouTube picks the winner of a thumbnail test by
  watch time, not by clicks, and warns that chasing clicks alone turns into clickbait that
  sinks retention [3][8]. Its own advice is that title and thumbnail accurately represent
  the video [9]. So: the prompt shows something that is in the video's first ten seconds.
  Where the video's answer is "no" or "not yet", the picture asks; it does not claim.
- **As large as YouTube takes, and different when tested.** YouTube recommends 3840 by
  2160 pixels for a video's thumbnail and 2160 by 3840 for a Short's, at least 640 pixels
  wide, as JPG or PNG under 50 megabytes [12]. It downscales a test whose thumbnails are
  under 720p, and tests between near-identical pictures rarely find a winner [8]. So: ask
  for 16:9 at 4K, or 9:16 at 4K for a Short, or the largest the model makes, and when the
  person wants a second one to test, change the idea, not the shade.
- **On the thirds.** YouTube's tips for thumbnails say to use the rule of thirds and an
  easy-to-read font, and to make the image as large as possible [9]. So: the subject on
  the right third line with its point of interest on the upper crossing, the words in the
  open left two thirds, and nothing important in the dead centre. A cover for a Short
  stacks the same way: words on the upper third line, the subject's point of interest on
  the lower.
- **Within YouTube's thumbnail policy.** A thumbnail that misleads viewers about what the
  video holds can be removed and can earn the channel a strike [9][12]. This is the same
  rule as honesty, with a penalty: show only what the video shows.

### What a YouTube packaging expert adds

These six principles come from a talk by a YouTube packaging expert, as the channel's owner
noted them down. They are practice, not measurement, and they agree with the evidence
above. Each one is a rule for the prompt.

- **High focus.** A dark or a solid background removes visual noise and leaves the eye
  nowhere to go but the subject and the words. So: the background is one solid colour or a
  dark one, plain and empty, never a scene, a texture or a pattern. Choose between a dark
  and a bright solid by what the other thumbnails on the subject do, and do the opposite.
- **Guided intrigue.** The words spark curiosity without giving the answer away, and they
  never reuse a word of the title, because that wastes the little space there is.
- **Visual cues.** An arrow that directs the eye to the one spot that matters earns its
  place. So: when the picture has a detail the viewer must not miss, ask for one arrow
  pointing exactly at it.
- **Design economy.** Remove elements until only the core is left. Then cover the words:
  if the picture alone tells you nothing, the design is not finished. So: the subject and
  what is happening to it must say what the video is about without the text, and the
  prompt asks for nothing that could be removed.
- **Copy quality.** The words do most of the work, by the expert's count about four fifths
  of it. So: write the words first, before the picture, and spend the most time on them.
  Brief, and with impact: the stakes or the doubt, never a description.
- **Motion and colour.** A still picture should feel as if it is moving, and colour is
  used on purpose: one striking colour, such as red for the arrow, so that it stands out.
  So: catch the subject in the middle of an action (splitting, falling, about to touch),
  with a tilt, flying fragments or motion lines, and use the accent colour once.

### How to write the brief

Google's guidance for Nano Banana [10][11] is to be specific about what the picture is
for, to describe what you want instead of listing what you do not want, and to state the
canvas. The studio states the canvas and the rules. The brief supplies what only you know:
the video.

The finished prompt stands by itself. The person pastes it into a new, empty chat with the
image model and adds nothing: no reference picture, no earlier message, no note about the
channel. So the brief never says "the character" or "as before" as if the model knew them,
never names a file, a component or a scene, and never points at anything outside its own
words.

Write 60 to 150 words of plain sentences, beginning "The video is about":

1. The subject, in plain words. A thing the model may not know is said by what it is and
   does, not by its name alone.
2. The question the video answers, and why it matters to the viewer: the stakes.
3. What the video shows in its first ten seconds, the outline's key visual, so that the
   thumbnail can show something the viewer then sees at once.
4. Who it is for.
5. The feeling the thumbnail should leave: alarm, wonder, doubt.
6. What must stay true. Where the video's honest answer is "no" or "not yet", say so, and
   say that the thumbnail may ask but may not claim.

Leave out the design: no words to put on the image, no colours, no hex values, no layout,
no sizes. Those are the model's to choose, and the studio refuses a brief that fixes them.
Leave out the rules and the title too; they are added for you.

Tell the person in the "idea" what to check on the result: one subject, at most three
words, none of them from the title, spelled right, and readable at phone size. An image
model can misspell, and it can break a rule it was given.

## The stamp test

You are shown the thumbnail three times: full size, at 320 by 180, and at 160 by 90, which
is how it looks on a phone. Judge the two small ones, and let the one that is 160 pixels
wide decide: a thumbnail that only works larger does not work.

1. In one second, can you say what the video is about and why you would click?
2. Can you read every word?
3. Is there one obvious thing to look at first?
4. Does the subject separate from the background?
5. Is anything in it that you would not miss if it were gone?
6. Does it avoid repeating the title?
7. Is the bottom-right corner free of anything important, and is the subject on a third
   line with the words in the open side, not in the dead centre?
8. Would it stand out in a row of other thumbnails on the same topic, which are probably
   dark blue with white text?
9. At 160 by 90, can you still say what it is about in one second?
10. Is the question still open, with the answer not shown?
11. Will the viewer see this subject in the first seconds of the video?
12. Is the accent colour used once?
13. Does the brief say what the video is about, its hook and the feeling to leave, so that
    someone who has never heard of the video or the channel could design the thumbnail
    from it?
14. Does the brief leave the design open, with no words, colours or layout fixed?
15. Cover the words. Does the picture alone still tell you what the video is about?
16. Does the still feel as if it is moving, and is there nothing left that could be
    removed?

When the thumbnail is not drawn, there is no picture to judge here: questions 13 and 14
are yours, and the rest are the person's to ask of the picture the image model makes.

If any answer is no, change the design and look again. Two or three rounds are normal.

## What not to do

- No more than three words, no word from the title, no tiny text, no sentences, no bullet points, no logos, no channel name.
- No screenshot of the video with a caption on it.
- No more than three colours, no rainbow gradients, no thin lines.
- No promise the video does not keep, no fake "play" button, no red circle around nothing.
- No motion: it is one still picture. Do not use entrances, cues or anything that depends
  on the frame number.

## Sources

Read in December 2026. [2], [3] and [6] are studies by companies that sell tools to video
makers; they describe what thumbnails that did well have in common and do not show cause.

1. Netflix, "The Power of a Picture", 2016. https://about.netflix.com/en/news/the-power-of-a-picture
2. vidIQ Research, a study of 500 breakout thumbnails in 30 subjects, July 2026. https://vidiq.com/research/youtube-thumbnail-study/
3. Search Engine Journal, "Do Faces Help YouTube Thumbnails? Here's What The Data Says", on 1of10 Media's report on more than 300,000 videos, with YouTube's statements on watch time. https://www.searchenginejournal.com/do-faces-help-youtube-thumbnails-heres-what-the-data-says/563944/
4. Kim and others, "Towards Visualization Thumbnail Designs that Entice Reading Data-driven Articles", IEEE Transactions on Visualization and Computer Graphics, 2023. https://arxiv.org/abs/2305.17051
5. Leiva and others, "Understanding Visual Saliency in Mobile User Interfaces", MobileHCI 2020, an eye-tracking study with 30 people. https://arxiv.org/pdf/2101.09176
6. TubeAnalytics, "Thumbnail CTR Patterns Study 2026". It gives no sample size. https://www.tubeanalytics.net/resources/research/thumbnail-ctr-patterns-study-2026
7. Aubin Le Quéré and Matias, "When curiosity gaps backfire: effects of headline concreteness on information selection decisions", Scientific Reports, 2025. https://pmc.ncbi.nlm.nih.gov/articles/PMC11704130/
8. YouTube Help, "A/B test titles & thumbnails". https://support.google.com/youtube/answer/16391400?hl=en
9. YouTube Help, "Thumbnail & title tips". https://support.google.com/youtube/answer/12340300?hl=en
10. Google Cloud, "The ultimate prompting guide for Nano Banana". https://cloud.google.com/blog/products/ai-machine-learning/ultimate-prompting-guide-for-nano-banana
11. Google, "7 tips to get the most out of Nano Banana Pro". https://blog.google/products/gemini/prompting-tips-nano-banana-pro/
12. YouTube Help, "Add video thumbnails on YouTube". https://support.google.com/youtube/answer/72431?hl=en
