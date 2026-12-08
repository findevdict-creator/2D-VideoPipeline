# Story guide

How this studio plans and writes a cartoon story that people watch to the end. It is for
every step of a story video: the outline, the story bible, the screenplay, the shots.

A story is not an explainer with characters in it. An explainer holds a viewer with a
question about the world. A story holds a viewer with one question about a person:
**will they get what they want?** Everything below serves that.

## 1. What a story needs

Five things, and the outline names each in a sentence:

1. **Someone.** One main character the viewer is with from the first shot.
2. **A want.** Something they want now, that can be seen: a kite out of a tree, a seat at
   the table, a friend to stop being cross. Not a feeling, a thing.
3. **Something in the way.** A person, a rule, a fear, the weather. Without it there is
   no story, only an event.
4. **Tries that go wrong.** At least two. Each fails for a reason, and each failure makes
   things worse or teaches something. The second try must not be the first one again.
5. **A change.** They get it, or do not, or find they wanted something else. The last
   shot shows what is different from the first.

Check the outline with one sentence: *"<Someone> wants <want>, but <in the way>, so they
<try>, until <change>."* If the sentence cannot be written, the story is not ready.

## 2. Only the cast there is

The person's drawings are the cast. `cast_list` says who exists, what each one looks
like, and what each can do: its looks (poses and expressions) and its animations.

- Write for the characters, sets and props that exist. A story that needs a dragon and
  has no dragon cannot be made. When the story truly needs something that is missing,
  say so plainly in the outline's open questions, and write a version that works without.
- Write for what they can do. A character with no walk animation does not cross a
  field on screen: it is found already there after a cut. A character with three
  expressions has three ways to feel on screen, so build the turning points on them.
- Few characters, used well. Two characters and one set carry a three minute story.
  Every extra character needs a reason to be there and a line worth saying.

## 3. Shape

| Part | Share | What happens |
| --- | --- | --- |
| Opening | first 10 seconds | The main character, already wanting something, already in trouble. No title card, no "once upon a time", no introduction of who everyone is. |
| Set-up | to about a quarter | What they want, what is in the way, and why it matters to them. One clear try begins. |
| Middle | half the story | The tries. Each one changes the situation. The worst moment comes at about three quarters: it looks lost. |
| Ending | the last fifth | One last try that uses something set up earlier. The change. Then stop. |

- **Open in the middle of something.** The first shot has someone doing or wanting
  something. A viewer who does not know who to watch within three seconds leaves.
- **Set up what you pay off.** Whatever saves the day in the ending was seen in the first
  half: the long scarf, the loud sneeze, the friend who is good at knots.
- **End on a picture.** The last shot shows the change. A last line that explains the
  moral is a line too many.
- A Short is one try and one turn: a want in the first two seconds, a surprise at the
  end, and nothing else.

## 4. Sequences and shots

The outline's chapters are **sequences**: a stretch of story in one place with one aim,
that ends when something has changed. Three to six for a story of a few minutes.

Each scene is a **shot**: one camera set-up. A new shot whenever the place, the time or
what the viewer should look at changes.

- A shot runs 2 to 8 seconds. A shot of one line is normal. A shot with more than three
  lines is two shots.
- Change the size of the view between neighbouring shots: wide to show where everyone
  is, medium for talk, close for the moment a face matters. Two shots in a row of the
  same size on the same character look like a mistake.
- Start a sequence with a wide shot, so the viewer knows where everyone stands. Keep each
  character on their side of the picture all the way through a conversation.
- A shot with no words is good. A look, a pause, a failed jump: give it a narrator-free
  shot of two or three seconds with a plain description of what happens.

## 5. Dialogue

- **Short.** One thought to a line, six to twelve words. People in cartoons do not make
  speeches.
- **Wants, not facts.** A line is someone trying to get something: asking, refusing,
  teasing, hiding. A line that only tells the viewer a fact belongs to no one.
- **Each voice its own.** Cover the names and the lines should still say who is talking.
  One is blunt, one asks questions, one never finishes a sentence.
- **Show first.** If the picture can say it, cut the line. "I am so sad" is an
  expression, not a line.
- **The narrator is rare.** A narrator may open a story, jump over time or close it. A
  narrator who describes what the picture shows is noise. Many good stories have none.
- Write for the ear: contractions, plain words, nothing that needs to be seen to be
  understood. Numbers and odd names as they are said.

### The screenplay's form

The screenplay is written so a person can read it and the studio can check it:

```
## Sequence title

(The meadow. Pip stands under the tall tree, looking up. A kite is stuck at the top.)

Pip: Oh no. Not again.

Bo: Again?

(Bo walks up beside Pip.)

Narrator: It was the third kite that week.
```

- A spoken line is `Name: words`, with the name exactly as on the cast card.
- A line in round brackets on its own is what is seen: it is never spoken.
- `Narrator:` is the storyteller's voice.
- Only spoken lines count toward the length. A story is spoken at about 110 words a
  minute over its whole running time, because pictures need room.

## 6. The story bible

The bible is what every later step keeps to, so that the story is one story:

- **The line**: the one-sentence story from section 1.
- **The cast**: for each character in the story, who they are in a phrase, what they
  want, how they talk (with one sample line), and which looks and animations of theirs
  the story leans on.
- **The world**: which set is which place, the time of day, the two or three rules of
  this world that the story depends on.
- **Tone**: gentle, dry, slapstick. One word, and an example of a joke that fits and one
  that does not.
- **Running things**: a repeated line, a prop that comes back, a gesture. Where each is
  set up and where it pays off.

## 7. Before you finish

Ask of the plan, the screenplay or the shots:

1. Does the first shot show someone who wants something?
2. Can the story be said in the one sentence of section 1?
3. Does every try fail differently, and do things get worse before the ending?
4. Was whatever solves it seen earlier?
5. Does every shot use only characters, looks and animations that `cast_list` gives?
6. Is every line under about twelve words, and could its speaker be guessed without the
   name?
7. Could any line be cut because the picture says it?
8. Does the last shot show a change, without a line explaining it?
