/**
 * The film-style presets, generated data. Each is one look a video can be made in:
 * what its surfaces, lines, colour, type, motion and cuts should be, as the stages that
 * plan and build a video are told it, with a six-colour palette taken from the style's
 * own reference film.
 *
 * Adapted from the style guides of Lemo-Opuscar by Lemomo (LemoLab)
 * (https://github.com/lemomo-ai/lemo-opuscar), CC BY-NC 4.0
 * (https://creativecommons.org/licenses/by-nc/4.0/); changed for this studio, where every
 * scene is drawn in code. See STYLE-CREDITS.md. Written by scripts/film-styles/build.mjs;
 * do not edit by hand.
 */
import type { FilmStyle } from "./filmStyle.js";

export const FILM_STYLE_DATA: FilmStyle[] = [
  {
    "id": "brick-toy",
    "name": "Brick Toy",
    "nameCn": "积木玩具",
    "group": "3D & Miniature",
    "logline": "A world built from interlocking plastic toy bricks on a real desk, posed a step at a time like stop motion.",
    "suits": [
      "Toys & kids",
      "Product builds",
      "Space"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#B8B7B5",
      "surface": "#A7A5A3",
      "primary": "#BA1A06",
      "secondary": "#3D382D",
      "accent": "#655F57",
      "text": "#2B2820"
    },
    "guide": {
      "essence": "Everything is built from interlocking plastic toy bricks with studs on top, standing on a real desk and posed a step at a time. The charm is the toy scale clashing with the real room. It is not a glossy toy product render, and not clay: bricks are rigid and never bend or squash.",
      "surfaceAndLine": "Make objects from blocks, plates and round pieces with crisp edges and one hard rectangular highlight per face. Darken every seam and contact point or the bricks look pasted on. Build fire, water and smoke from small translucent pieces, never from gradients or particles.",
      "colour": "Background is the muted room of wood, paper and daylight; surface is the baseplate. Primary and secondary are the build's two strong brick colours, accent is the translucent effect colour, and text stays neutral like a printed tile. Keep whites slightly cool.",
      "typography": "Set short lines in a rounded friendly face, upper and lower case. Put subtitles on a dark rounded pill low in the frame, white, two lines at most.",
      "motion": "Step bricks and characters in held poses every second frame while the camera moves smoothly every frame. Fly pieces in on an arc and snap them home with a tiny overshoot. Hold big readable poses instead of in-betweening, and let falls tumble and settle as rigid bodies.",
      "transitions": "Join scenes inside the world: a brick crossing the lens, a whip along the desk, a pull out of one build into the next. Cut on a snap, never a dissolve.",
      "camera": "Shoot it like macro photography, with the room soft behind: extreme close-ups, low angles at figure eye level, and a high wide view for the reveal that it was a toy.",
      "avoid": "Flat even light with no seam shadows, warm interior light that turns white bricks cream, and a baseplate glossy enough to mirror the lights. Never bend a brick, and never let saturated colour leak into the room."
    }
  },
  {
    "id": "crayon-world",
    "name": "Crayon World 3D",
    "nameCn": "蜡笔立体世界",
    "group": "3D & Miniature",
    "logline": "A real 3D place redrawn every frame in wax crayon on one sheet of paper, travelled through in first person.",
    "suits": [
      "Short stories",
      "Tributes",
      "Journeys"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#C5C0AB",
      "surface": "#B7B195",
      "primary": "#A14D39",
      "secondary": "#6F7355",
      "accent": "#2D6D76",
      "text": "#3B302C"
    },
    "guide": {
      "essence": "Build a world from simple solids, move a camera through it, and draw every frame in wax crayon: outlines, scribbled hatching, colour past the line. Depth is overlap, size and parallax, never shading or fog. Not a flat picture book with a wash, and not a toon render under paper.",
      "surfaceAndLine": "The paper is the screen and never moves while the world turns behind it. Outline each shape once in dark crayon, never along the frame edge, and fill it with leaning, unevenly spaced scribble rows anchored to the object. Keep shapes childlike: squashed spheres for hills and treetops, big round heads, tube limbs.",
      "colour": "Background is bare paper, surface the pale sky and ground, primary the local colour of the place, secondary the earths beside it, accent one colour that belongs to the story, text the dark outline colour, indigo or plum, never black. Value comes from pressure, not more hues, and white things stay uncoloured.",
      "typography": "Print words on the page in a handwriting face in the outline colour, a character at a time. Thin the colour out beforehand to leave bare paper, and keep it short.",
      "motion": "Replace the drawing twelve times a second while the camera moves smoothly, so motion carries a faint step. A still object keeps its strokes until it or the camera moves. Animate living things on two or three held poses, and keep held frames alive with wind.",
      "transitions": "Join scenes with a cut or the camera's own travel, never a dissolve or a blurred whip. A hard cut to another pair of eyes is the strongest turn here.",
      "camera": "First person is native: where someone looks is the shot. Lead with the gaze, smoothed with a lag, and keep a held subject at least a quarter of frame height.",
      "avoid": "Never let the camera pass inside a hill or a roof. Hatching recomputed each frame reads as boil, and anything a few pixels across flickers, so draw small far things as flat doodles."
    }
  },
  {
    "id": "glass-product",
    "name": "Glass Product Render",
    "nameCn": "玻璃质感产品",
    "group": "3D & Miniature",
    "logline": "One invented object of glass, metal and light in a black studio, drawn by strip-light sweeps, caustics and beat-locked pulses.",
    "suits": [
      "Product launches",
      "Consumer tech",
      "Beauty"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#020408",
      "surface": "#0B152D",
      "primary": "#7E899E",
      "secondary": "#4B535E",
      "accent": "#C05988",
      "text": "#8F99AB"
    },
    "guide": {
      "essence": "A single hero object of transparent and frosted glass, metal and travelling light, floating in an endless black studio. Long strips behind and beside it turn clear glass into a thin bright outline with rainbow edges, and the internals show through like a display case. Keep the object invented: never rebuild a real product's silhouette, brand or interface. Not a white catalogue shot and not a wireframe interface.",
      "surfaceAndLine": "Light it with real glowing strips, not a photographed environment: tall strips behind for the silhouette, a wide far strip for the rim, a soft box above, and the sweep on an arc behind the camera. Give clear glass full transmission, very low roughness and real dispersion, and let thickness do the lensing; frosted glass needs something bright inside or behind it or it goes black. Make the floor a blurred black mirror with caustic rings and no horizon.",
      "colour": "The world is neutral: background black, surface the greys and metal tints, primary the white of strip reflections on an edge, text near-white. Give the accent to light alone, as emission, pulses and caustic rings, and leave secondary as the dim cool white of lamps that only illuminate.",
      "typography": "Set titles in an ultra-thin grotesk, very large and widely tracked, centred in the upper third, with a glint crossing the letters as the sweep crosses the object. Keep the name and the claim on title cards.",
      "motion": "Move slowly and on every frame, eased, and let the camera always drift rather than lock off. In an exploded view, spread parts along an axis with a small tilt and spin, hover, then snap back on a downbeat. Pulses and sweeps sit on the beat grid, not on free animation.",
      "transitions": "Cut on the beat, or let the sweep carry the frame through black; no dissolves or wipes. Shots need no spatial continuity, so treat each as its own stage.",
      "camera": "Sweep across a dark object and push in for contour before content, orbit high in three-quarter view for the whole object, rack focus in macro from shell to the part within, and pull back into empty space when words are coming.",
      "avoid": "Never paint a highlight on glass; the sweep must be real geometry so refraction moves with it. Do not tint a frosted shell with a coloured lamp inside, and do not view an exploded set down its own axis."
    }
  },
  {
    "id": "isometric-picture-book",
    "name": "Isometric People Scene",
    "nameCn": "等距小人场景",
    "group": "3D & Miniature",
    "logline": "One real place in flat isometric colour, where small faceless people obey a rule in order and words lie painted on the floor.",
    "suits": [
      "Everyday rules",
      "Queues",
      "Comparisons"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#EAE2D3",
      "surface": "#DED3BB",
      "primary": "#4C6B5C",
      "secondary": "#888C7D",
      "accent": "#3B839B",
      "text": "#374D42"
    },
    "guide": {
      "essence": "One real place drawn in true isometric, full bleed, the ground running off every edge: a platform, a gate, a cabin, a counter. Slim people seen from behind, without faces or hands, move only when the rule says so, and the order in which they move is the explanation. Cut low or lift off whatever stands between the camera and the action. Not a floating board with icon pins, and not a cartoon.",
      "surfaceAndLine": "Set the axes at thirty degrees and flat-shade every solid in three tones of its own colour, the top warmed toward paper and one side dropped toward umber. Facet curved bodies into the same tones, and use no outlines, shadows, textures or highlights. Give the ground only its functional markings, and sort everything by its floor footprint so furniture never draws over people.",
      "colour": "Background is a warm paper neutral for the ground, surface the hue the place carries in its seats and trim, text one dark ink. Primary and secondary are the muted tops the people wear, kept clearly apart in hue and value from the place. Keep the accent for the rule alone, and shade toward umber, never grey.",
      "typography": "Paint one key word or number per beat flat on the ground, reading along the up-right axis, in a book serif at two sizes with one accented character. Land it a character at a time and keep the ground around it clear.",
      "motion": "People move only in the order the rule sets, at a walking pace, and nobody outruns a believable speed. Everything eases and nothing pops. One beat is one floor phrase, one diagram mark and one action.",
      "transitions": "Join scenes with a continuous move, a lid opening, a run back along the same path, or a cut on the beat at the same angle. No page turns, wipes or blank frames.",
      "camera": "The angle never changes, so move only by translation and zoom: a slow drift and push for attention, a follow along the head of a line for order, a rise to wide while a lid opens. Keep text and subject in frame at both ends of a move.",
      "avoid": "Anything raised hides what lies behind it, so keep type and the people who matter on the camera side of tall objects. Do not route a walk toward the camera, and do not fold a crowd into a zigzag when a straight line reads as order."
    }
  },
  {
    "id": "lowpoly-island",
    "name": "Low-poly Isometric Island",
    "nameCn": "低多边形等距",
    "group": "3D & Miniature",
    "logline": "A faceted miniature world under an isometric lens, where every piece arrives with a bounce and a note.",
    "suits": [
      "Game trailers",
      "World building",
      "Calm content"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#040F39",
      "surface": "#071B64",
      "primary": "#766252",
      "secondary": "#B19E98",
      "accent": "#59C070",
      "text": "#B19E98"
    },
    "guide": {
      "essence": "Build a tiny world from flat-shaded low-poly geometry: hex tile columns, box buildings with prism roofs, cone and icosahedron trees. Hold an orthographic camera at an isometric angle, so without perspective or horizon it reads as a model suspended in colour. Let light rather than texture tell the time, and after dark let only emissive blocks keep colour. It is not a voxel world and not a smooth-shaded cartoon.",
      "surfaceAndLine": "Model from primitives, flat-shaded, rough and untextured, jittering each tile's lightness a little. Leave a small gap between tiles and lean on ambient occlusion for the seams. Dissolve distance into a vertical sky gradient, then finish with gentle bloom and a pastel grade.",
      "colour": "Stay pastel and low in contrast, with a few wall and roof colours repeated across the buildings. Background is the sky gradient, surface the ground and sea, primary and secondary the repeated walls and roofs, text a warm off-white. Accent is the warm emissive of windows and lamps, the only bright thing at night. Keyframe the whole set for time of day.",
      "typography": "Use a geometric sans, rounded for captions and tracked caps for titles. Let titles behave like tiles, letters rising one by one and settling, and set captions with no box in warm white.",
      "motion": "The charm is in the arrival curve, not in stepping. A tile rises and settles with a damped overshoot, splashing as it breaks the surface, and trees pop on with a quarter overshoot. Schedule growth on the music grid, one piece per slot, and keep mills turning between arrivals.",
      "transitions": "Cut hard on the beat between a wide and a close view, change the time of day, or zoom out through the sky band. Never dissolve and never whip-pan.",
      "camera": "Zoom by changing the frustum height, a few units for a close-up and dozens for the whole world. Sweep the azimuth for a turntable, raise the elevation to read as a map, and intercut wide for growth with close for the bounce.",
      "avoid": "Smooth shading, visible textures, outlines and pure black all pull the look apart. Keep two pieces out of one grid slot, or the melody turns to mud. Add no film grain, because flat colour shimmers under it."
    }
  },
  {
    "id": "memphis-diorama",
    "name": "Memphis Diorama",
    "nameCn": "孟菲斯微缩景观",
    "group": "3D & Miniature",
    "logline": "A place built as a tabletop model in flat Memphis colour: ink outlines, hard purple shadows and hundreds of small motions.",
    "suits": [
      "Web heroes",
      "Ambient loops",
      "Seasons"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#FFFCF4",
      "surface": "#FDF1D2",
      "primary": "#C87C26",
      "secondary": "#5BA1DB",
      "accent": "#A38AAA",
      "text": "#445860"
    },
    "guide": {
      "essence": "Look at a place, never at a person: a small world seen from high three-quarter or cut open, alive with water, swaying trees and lights coming on one by one. Keep it calm, bright and warm. It is not character animation, and not a photographic miniature: nothing is ever out of focus.",
      "surfaceAndLine": "Set the picture inside a rounded, organic frame on warm white paper, which grows open to start and draws in to end. Shade with three tones only, top faces brightest and faces turned away stepped down, always hard-edged. Fill hard shadows with lighter dots so they read as print texture.",
      "colour": "Use five to seven saturated hues plus a few pastels, all flat. Make the background the warm white paper outside the frame, the surface the ground inside it, the primary and secondary the two hues covering the largest areas, the text the deep indigo ink, and the accent the warm yellow every lit window shares.",
      "typography": "Set three short centred lines under the frame: a title, one sentence, and small data such as a time or a place. Either lower line may be left empty, and the others never move up.",
      "motion": "Move every frame: everything eases, and vehicles accelerate, brake and nod along smooth curves. Make natural motion procedural and looping, each object on its own phase, and let things grow or bounce in rather than pop.",
      "transitions": "Only three things change a scene: the frame draws in and grows open again, a ring sweeps across so everything it passes takes its next state, or the ground is cut open.",
      "camera": "Prefer one continuous take, slow enough to study any corner: a high orbit for time passing, a turning top-down, a slow push onto one detail.",
      "avoid": "Never bring people close enough to need acting, and never let daylight go grey; warm it and push the shadows purple. Do not sprinkle hues at random or crowd out the quiet areas."
    }
  },
  {
    "id": "paper-popup",
    "name": "Paper Pop-up Book",
    "nameCn": "纸片立体书",
    "group": "3D & Miniature",
    "logline": "Flat cut-paper actors perform on sets that spring up from a pop-up book, under real lamp light and a macro lens.",
    "suits": [
      "Children's books",
      "Game trailers",
      "Story films"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#D9DBC1",
      "surface": "#CBCEAA",
      "primary": "#CA4621",
      "secondary": "#56771F",
      "accent": "#417F90",
      "text": "#334612"
    },
    "guide": {
      "essence": "Put two worlds in one frame: a real warm-lit desk, and a book that opens into a paper stage. Make every set piece a flat cut-paper card that pops up around its bottom edge, characters included. Flat paper under real light, casting cut-out shadows and softened by lens blur, is the trick; this is not a silhouette film and not a rounded 3D cartoon.",
      "surfaceAndLine": "Draw the art flat with one dark brown ink line, wobbly rather than geometric, shaded with a single hard crescent. Give each card a grey cardboard edge, an off-white border and paper grain, and a shadow of its own shape.",
      "colour": "Use saturated children's-book colour, never neon, and keep the room warm so paper pops against it. Give each spread one hue family: background the backdrop, surface the page, primary and secondary its pair, accent a recurring red or gold.",
      "typography": "Set narration at the bottom centre in a rounded face, cream with a thick brown outline. Keep in-world words on paper: bubbles as white cards with a tail, titles as signs on strings.",
      "motion": "Let paper move stiffly and put the life in the easing: overshoot for pop-ups, springs on strings, squash on characters. Raise pop-ups back to front, then fold them down in the same order. Turn a character by mirroring the card, and never move the room.",
      "transitions": "Change scene by turning the page: old pieces fold down as new ones spring up. Close the book for a bigger break, or cut hard on a paper sound.",
      "camera": "Use one macro camera with shallow focus, tracking at the actors' eye level. Pull up for the mechanism, descend from human height into the book's scale, and rack focus between paper and a real thing.",
      "avoid": "Do not rotate a card to turn a character; mirror it. Do not let a near piece blur the frame, or give a card a rectangular shadow. Keep the paper graphic and the light real."
    }
  },
  {
    "id": "tilt-shift",
    "name": "Tilt-Shift Miniature",
    "nameCn": "移轴微缩",
    "group": "3D & Miniature",
    "logline": "A real-looking place seen from high above, only a thin strip in focus and time running fast, so the world reads as a model.",
    "suits": [
      "City promos",
      "Real estate",
      "Transport"
    ],
    "look": "clean",
    "fontFamily": "Verdana",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#222537",
      "surface": "#343854",
      "primary": "#B5521D",
      "secondary": "#DB8D5F",
      "accent": "#5B719E",
      "text": "#E2A481"
    },
    "guide": {
      "essence": "Build a believable place, look down from high up, and keep only a thin horizontal strip sharp; the eye reads that blur as a close-up of something small. Saturated colour and stepping time finish the trick. It is not a toy render: the world stays photoreal, and only the lens and the clock shrink it.",
      "surfaceAndLine": "Stay high, at roughly fifty degrees, or straight down for the most board-game reading. Put the sharp band on the subject and slide it as the subject moves. Light with a hard sun, cheating its direction per shot so the facades you see are front-lit. Buildings need several window types, grime and roof clutter.",
      "colour": "Grade it saturated and warm, with a light vignette. Make the background the sky, the surface the pale warm walls and ground, the primary the saturated greens and waters, the secondary the dark roads, the text the off-white of signage, and the accent a candy colour on the one thing to find.",
      "typography": "Let the words belong to the place: captions on a signage panel in a plain gothic face, inside the lower blur band. Put titles in the world, on a roof or a field.",
      "motion": "The stutter is the soul of the style: in fast forward, update the world at a low rate and hold each position for several frames, on the musical grid. The camera stays smooth throughout, so a drop to real time hits hard.",
      "transitions": "Cut on the beat, or join two shots with a speed ramp or a dive to actor height. Avoid dissolves, which give the fake lens away.",
      "camera": "Stay high and slow: a slide across a high oblique wide, the band following one subject or racking to another, a vertical rise for scale.",
      "avoid": "Never pair tall buildings with a shallow pitch, or route the subject where a facade hides it. Do not run the whole film on one sun direction, which leaves half of it grey."
    }
  },
  {
    "id": "rubber-hose",
    "name": "1930s Rubber Hose Cartoon",
    "nameCn": "1930s 橡皮管卡通",
    "group": "Cartoons",
    "logline": "Hand-inked black-and-white cartoons with noodle limbs, pie eyes and gloves, where every object breathes in time with a jazz band.",
    "suits": [
      "Food & drink",
      "Retro ads",
      "Kids"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#010100",
      "surface": "#1B1914",
      "primary": "#9C9991",
      "secondary": "#605E58",
      "accent": "#DDDCD9",
      "text": "#DDDCD9"
    },
    "guide": {
      "essence": "Draw early sound-era cartoons: rubber-hose limbs without elbows or knees, four-finger gloves, pie eyes, huge shoes, bodies that squash like balloons. Keep characters flat white, grey and ink over soft grey painted backgrounds, and make the whole world breathe with the music. Show it as a worn print in a squarish gate, never a retro filter.",
      "surfaceAndLine": "Fill characters flat with one hard light-grey shadow band, and keep the ink outline the same screen thickness at any zoom, wobbling on three cycling drawings. Paint backgrounds once as flat washes that never wobble, under flicker, scratches, dust and a vignette.",
      "colour": "Stay strictly greyscale, about six grey steps plus a character white, with no hue anywhere. Background and surface sit in the middle greys, text and primary ink near-black, and the accent is the bright character white that nothing behind may reach.",
      "typography": "Set captions as a period title card: a near-black plate with a white double-rule border, words in a serif, popping on with no fades. Draw it in the picture so it weaves with the film.",
      "motion": "Step characters at twelve frames a second, keep camera moves smooth, and let each beat fall on a drawing. Let every idle object squash and stretch a few percent, in phase, on the beat. Before a big move crouch, hold, then snap; when the music stops, freeze everything.",
      "transitions": "Join scenes with an iris closing and opening, a hard cut on a beat, or a title card rolling up like a shade. Never dissolve.",
      "camera": "Keep the camera mostly locked at eye level, as if the set were a stage, moving only to follow a runner or tilt with a fall. Never play a gag in a far wide shot.",
      "avoid": "Do not let the frame go flat grey: keep pure white and ink for the characters. Do not draw joints or rendered shading. Define brows by their inner and outer ends, so sad does not read as angry."
    }
  },
  {
    "id": "cel-anime-80s",
    "name": "80s Cel Anime",
    "nameCn": "80 年代赛璐璐动画",
    "group": "Cartoons",
    "logline": "Flat two-tone characters over airbrushed painted backgrounds, neon glowing through the frame, played back like an old videotape.",
    "suits": [
      "Music videos",
      "Game trailers",
      "Nostalgia"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#050313",
      "surface": "#100A3B",
      "primary": "#D74B8B",
      "secondary": "#ECD7F1",
      "accent": "#6D528A",
      "text": "#ECD7F1"
    },
    "guide": {
      "essence": "Build each frame from four layers: a soft airbrushed background painting, flat figures with hard-edged shadow and highlight shapes, glowing lights, and a videotape finish. The contrast between painted ground and flat figure is the look. It is not modern digital anime, and not a scratched film print: this is tape.",
      "surfaceAndLine": "Fill a figure flat, add one hard shadow crescent, one hard highlight crescent and a saturated rim light, then outline it in a dark version of its own fill, never black. Paint backgrounds as smooth gradients with lit clouds and wet reflections, under chroma bleed, scanlines and phosphor glow.",
      "colour": "Give each time of day its own set of flat saturated colours instead of filtering the frame. Background carries the sky or city gradient, surface the buildings, text cream-white with a dark outline; keep the accent for the hero, secondary for the neon, primary for the main costume.",
      "typography": "Set captions in a semi-condensed sans, cream-yellow with a thick dark outline, well above the bottom edge. Give titles heavy italics with banded metallic colour, flickering on with a light sweep.",
      "motion": "Step characters at twelve frames a second and blinks at eight, while camera, light sweeps and rain stay smooth. Drive hair and cloth as ribbons on a travelling wave. Move the light rather than the drawing, and hold a peak as a painted still.",
      "transitions": "Cut hard on the music. Land an impact with a white flash or two frames of inverted silhouette over radial lines, and never dissolve or wipe.",
      "camera": "Crane over tall painted plates, track sideways through parallax layers, and push through a window to enter another world. Keep figures readable against the painting and the lower strip clear for captions.",
      "avoid": "Do not let whites bloom pink or glow bleed through a character. Avoid uniform black outlines, gradient shading, round moe eyes and tentacle hair. Give skin its own colour in every lighting set rather than tinting faces."
    }
  },
  {
    "id": "comic-history",
    "name": "Comic History Cartoon",
    "nameCn": "搞笑历史卡通",
    "group": "Cartoons",
    "logline": "Paper puppets squabble over a printed map, and every change of land is a scrap cut, slapped down or torn off.",
    "suits": [
      "Territorial changes in history",
      "Light explainers on geopolitics",
      "Market share and turf-war stories"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#5A616C",
      "surface": "#6F7885",
      "primary": "#D6B06E",
      "secondary": "#96AED9",
      "accent": "#A9BAAD",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Lay the video out as one comic page on a table, a panel per moment. The sides are pinned paper puppets with big round heads on an old printed map. Land changes hands only by a paper action: cut, slapped down, torn off, peeled or covered over. Keep it slapstick, but go darker and quieter when the history turns violent.",
      "surfaceAndLine": "Draw the map as print: coastal ripple lines, a dashed graticule, thin ink borders and small-caps names. Cut puppets as card parts with pale cut edges, torn fibres and peeled corners, turning on visible pins. Height is shadow: big and soft in the air, a thin edge once it lands.",
      "colour": "Hold each side to one printed colour, and keep neighbours in quiet print tones. Make a new patch one step lighter or deeper than its owner. Background is cream paper, surface the printed sea, primary and secondary the two sides, accent one warm red, text a warm near-black.",
      "typography": "Keep place names small, tracked out and in ink, and set years as bold lining digits. Put speech in jagged card bubbles above the speaker, narration in a caption card below.",
      "motion": "Pose the puppets on twos while the camera and shadows move every frame. Key wind-up, strike and settle, with a spring overshoot on every joint. Carry a big blow on one in-between frame of ink arcs, then shake the camera and fling scraps.",
      "transitions": "Use page moves only: slide into the next panel, whip across a gutter for a jump in time, or pull back to the whole page. Never dissolve or flip.",
      "camera": "A slow push inside a panel gathers attention, a shake carries landing paper, a pull back shows the whole page. Tilt down until the map reads as a tabletop when the point is the layers underneath.",
      "avoid": "Recolouring a country with no paper action kills the style. Never show two bubbles at once, and keep place names out of the caption band. Use no real flags with political symbols and no likeness of a real person."
    }
  },
  {
    "id": "manga-panels",
    "name": "Manga Panels",
    "nameCn": "黑白漫画分格",
    "group": "Cartoons",
    "logline": "A black-and-white manga page that moves: inked line, screentone dots, one spot colour, panels that open on the beat.",
    "suits": [
      "Music videos",
      "Product launches",
      "Anime openings"
    ],
    "look": "hand-drawn",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#EFECE3",
      "surface": "#E2DDCD",
      "primary": "#D63F27",
      "secondary": "#898682",
      "accent": "#1A1A1A",
      "text": "#1A1A1A"
    },
    "guide": {
      "essence": "Build the video as a printed manga page: inked line, dot screens for every grey, panels opening on the beat. Lettering is drawn, not typed, and no smooth grey exists, so this is no colour comic. The art must come from the person's own drawings or model-made stills; code prints, tones and moves them.",
      "surfaceAndLine": "Put everything on warm off-white paper under faint noise, never pure white. Keep the line crisp and inked, tapering at both ends, with solid blacks in hair and shadow. Make every grey a pattern of dots or lines, screened at the size it will be shown.",
      "colour": "Background is paper and text is ink, and those two carry the frame. Surface takes panel rules and boxes; primary and secondary are the two tone densities. Spend the accent as one flat spot colour on a single subject, and draw light by removing tone.",
      "typography": "Slam sound effects in letter by letter, big and rotated, paper stroke inside a wider ink stroke. Set narration in bordered boxes and speech in balloons, planned per panel and never over a face.",
      "motion": "Open a panel with a fast wipe in the reading direction, slamming its content in. Boil the effect lines and lettering ten times a second while the drawings hold still. Perform with pose frames, not tweens: a new pose is a new panel.",
      "transitions": "The panel is the cut, one per beat. Split a panel along a slanted gutter, push into a point and cut on an inverted impact frame, or shrink the gutters into one spread.",
      "camera": "Pan along the reading direction across a page wider than the frame, or glide through the gutters. Pull back to the whole page for an ending, or hold still while the panels change.",
      "avoid": "Do not let grey creep in through alpha or gradients; fade by wiping. Do not let the spot colour spread beyond its subject, and do not show a toned drawing smaller than it was screened for."
    }
  },
  {
    "id": "midcentury-toon",
    "name": "Mid-century Cartoon",
    "nameCn": "50s 扁平卡通",
    "group": "Cartoons",
    "logline": "Flat 1950s colour printed a few pixels off its ink line: a calm classroom how-to in which only the hands move.",
    "suits": [
      "Set-up guides",
      "Help centres",
      "How-to"
    ],
    "look": "hand-drawn",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#F5EAD6",
      "surface": "#EEDBB9",
      "primary": "#978361",
      "secondary": "#4C453A",
      "accent": "#38946F",
      "text": "#4C453A"
    },
    "guide": {
      "essence": "Flat 1950s printed colour with a thin breathing ink line that never quite closes, built for follow-along videos: a set-up guide, a how-to, a safety card. Bodies hold still while hands do the work, and a room is one colour plane, a floor band and a prop. It is not a whiteboard explainer; the pictures are printed, not written on.",
      "surfaceAndLine": "Draw every fill as a separate cel printed a few pixels down and right of its own ink line, jittering that offset on alternate drawings so the picture shimmers. Lines are ink ribbons with the width breathing, and shading is one flat darker plane, never a gradient.",
      "colour": "A warm paper ground, a warm near-black ink and soft atomic-age complements, nothing neon. Background is the scene's colour plane, surface a lighter wall tint and darker floor, text the ink. Primary belongs to the subject throughout, secondary to the presenter, accent to medallions.",
      "typography": "Use one family, heavy for titles and step headers and lighter for labels and captions, set in ink over an offset colour plate. The spoken line sits in a paper-coloured rounded slab at the bottom centre, and data lands inside a call-out.",
      "motion": "Step the drawing at half rate while the camera glides: poses, hand shapes and the cel jitter change on twos, and the camera and wipes move every frame. A hand action pulls back, moves fast, then recoils onto a beat. Medallions pop in with a strong overshoot.",
      "transitions": "Turn the page with circles and colour blocks: an iris through a numbered medallion into the next step, a colour-block wipe, or a cut on the beat. Never dissolve.",
      "camera": "The camera is a stand, never handheld: a slow push of a few percent, a tilt led by a pointing finger, a pull-back from a detail to a whole plan, a dead-still hold on a summary.",
      "avoid": "Never zoom the world for a close-up, because the ink triples in weight; put close-ups in round call-outs drawn at their own scale. Build arms as thick ink ribbons from the torso corners, and give detail text its reading time."
    }
  },
  {
    "id": "scifi-toon",
    "name": "Sci-Fi Sitcom Toon",
    "nameCn": "科幻情景喜剧卡通",
    "group": "Cartoons",
    "logline": "A boiling-line adult sci-fi sitcom: flat colour, a mismatched duo, a glowing portal and one palette per world.",
    "suits": [
      "Comedy",
      "Tech brands",
      "Social shorts"
    ],
    "look": "hand-drawn",
    "fontFamily": "Verdana",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#A0C8A6",
      "surface": "#89BA91",
      "primary": "#A44A38",
      "secondary": "#5A735E",
      "accent": "#3B4F41",
      "text": "#263229"
    },
    "guide": {
      "essence": "An adult sci-fi sitcom cartoon: thick dark outlines that boil, flat fills with hard-edged shadow shapes, big white eyes with tiny pupils, sci-fi hardware treated like household junk. Its engine is a tiny, mundane goal pursued with absurdly oversized means, carried by dialogue. It is not a children's cartoon and not a clean vector explainer.",
      "surfaceAndLine": "Stroke every outline in a near-black that leans slightly purple, and keep that width constant on screen, so a close-up is redrawn rather than scaled up. Displace each outline with low-frequency noise and cycle three drawings, so a held pose is never dead. Fills are flat.",
      "colour": "Give each world three to five colours, as far from the previous world in hue and value as you can, so the jump reads from colour alone. Background and surface change at every jump, while primary and secondary belong to the two leads. Accent belongs to the device alone.",
      "typography": "Set spoken lines at the bottom centre in one rounded heavy family, white with a thick black outline, with a small pill in the speaker's colour in front. Clear them before a silent beat, and pop the title in on a musical hit.",
      "motion": "Step the characters at half the frame rate, poses, mouths, blinks and the boil together, while the camera, the swirl and the wipes move every frame. Act rather than move: hold a pose and change something small. In a cold pause let nothing move but the boil.",
      "transitions": "Go through the device: rush-zoom into it and let its swirl wipe into the next world. Otherwise hard-cut, usually onto a reaction close-up, and repeat the same framing so only the world changes.",
      "camera": "Work from a medium two-shot that shows the relationship, then hard-cut to a close-up for an interruption and an extreme close-up for the absurd object. Follow every absurd image with a reaction close-up, because the laugh lives on a face.",
      "avoid": "Never scale lines up in close-ups, and never let the boil stop on a held drawing. Keep the glow exclusive to the travel device, and invent your own duo, hardware and portal rather than copying an existing show."
    }
  },
  {
    "id": "map-explainer",
    "name": "3D Map Explainer",
    "nameCn": "立体地图解说",
    "group": "Data & Maps",
    "logline": "A three-dimensional map of a real place under a low sun, with routes and quantities glowing along true geography.",
    "suits": [
      "News and geopolitics",
      "Energy, trade and shipping",
      "Rivers, borders and terrain"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#262A28",
      "surface": "#3C433E",
      "primary": "#BCA97E",
      "secondary": "#796748",
      "accent": "#59C098",
      "text": "#C7B792"
    },
    "guide": {
      "essence": "A real place as a three-dimensional map, relief pushed up and lit by one low warm sun, with a glowing layer of routes, lanes and quantities over it. The terrain says what the place is like, the glowing layer what happens there. It is not a diagram, a diorama or a deck laid over a map. Without the person's own satellite imagery and height data, draw plain shaded relief and call it schematic.",
      "surfaceAndLine": "Ground is the place's own imagery, warmed, with relief exaggerated about threefold and the factor on screen. Bake the sun's long shadows into the surface, and shade the sea by real depth, teal to navy. Draw data as additive ribbons that keep a minimum pixel width at any height, and quantities as stacked slabs.",
      "colour": "Background is the deep sea, surface the warmed land. Primary is amber and means data; secondary a teal, only for a quantity compared on the same scale; accent warm white for whatever moves or measures; and text dark ink on land, pale blue on water.",
      "typography": "Set a condensed grotesk: place names small and pale, data numbers very large with a small unit and a source line. Labels sit where the thing is.",
      "motion": "Never let the camera stop dead: interpolate distance in log space and leave a drift in every hold. Bring data in by drawing it, so lines grow from their source and a lane ignites with a bright head running its true course.",
      "transitions": "Dissolve through the atmosphere between globe and map with the cameras matched, and sweep one side of the ground away to open a cross-section.",
      "camera": "Push in from space to find the place, then dive and level out from steep to oblique. Track low along a line, then pull back to the globe.",
      "avoid": "Never invent ground: mark a missing island with a dot and label any route you draw as schematic. Give every number a named source and basis."
    }
  },
  {
    "id": "pip-simulation",
    "name": "Blob Simulation",
    "nameCn": "小人模拟实验",
    "group": "Data & Maps",
    "logline": "A crowd of small flocked characters runs a real simulation on a paper lab board, then lines up to become the chart.",
    "suits": [
      "Evolution and natural selection",
      "Game theory and agent-based models",
      "Epidemics, queues and markets"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#F3EADB",
      "surface": "#EADAC0",
      "primary": "#E15C54",
      "secondary": "#6876CF",
      "accent": "#917C90",
      "text": "#33429E"
    },
    "guide": {
      "essence": "Write the rules in code, run them, and show the outcome with the characters themselves: one character is one individual, a crowd is a count, a distribution is a crowd in printed bars. Everything lives on one paper board, a bench rather than a screen. It is not an isometric diagram and not a floating dashboard.",
      "surfaceAndLine": "The board is a slab of warm matte paper with a crisp grid and a thin ink edge. The characters are soft, round-bellied, opaque flocked bodies with a faint edge glow that separates them in a crowd; only the eyes are glossy. Bars and labels are printed flat on it.",
      "colour": "One palette, and every colour comes from it: background and surface the warm haze and paper board, primary and secondary the first two team colours, text a dark ink for faces, type and marks. Accent is the resource and never falls inside a trait ramp.",
      "typography": "A rounded sans for titles and the one big number per frame, lighter for explanations. Each frame has one largest piece of type, the result, and type goes only on clean ground.",
      "motion": "Hop phase comes from distance travelled, so feet never slide and nobody freezes mid-air. Give each action anticipation and follow-through: a crouch before a run, a bulge while eating, a slump when energy runs out.",
      "transitions": "Keep the camera as one continuous move and cut hard only on a rhythm point. When a verdict or final chart lands, stop everything and hold for a few seconds.",
      "camera": "Go from one to all: a low close-up at body height, then a rise to a board-wide view, swung round a sliding look point so it never pans across bare paper.",
      "avoid": "Never make the bodies translucent, jelly-like or glossy; they are opaque flock. Keep the key light fixed, or shadows swim as the camera moves. Do not float charts on cards, and never place individuals by hand: change the rules instead."
    }
  },
  {
    "id": "data-physical",
    "name": "Data Physicalization",
    "nameCn": "数据实物化",
    "group": "Data & Maps",
    "logline": "Statistics built as countable objects, stacked to exact scale on a crafted base and lit like a product in a studio.",
    "suits": [
      "Annual reports",
      "Investor decks",
      "Energy data"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#E8DAC9",
      "surface": "#DEC8B0",
      "primary": "#A47129",
      "secondary": "#493523",
      "accent": "#907561",
      "text": "#493523"
    },
    "guide": {
      "essence": "Every quantity is an object: one plate, block or coin equals one stated amount, and the rule is said on screen once. Compute heights and counts from the data, and mark every tenth piece in another material so the stack is its own ruler. Data grows by pieces being placed, never by a bar scaling. Not a flat icon infographic and not a neon keynote.",
      "surfaceAndLine": "Build stacks from thin boxes or discs, each slightly offset, turned and resized, with a hairline gap, so a stack reads as stacked and not as one bar. Give each series its own material, separable at thumbnail size, on a real-grained slab with ticks and labels cut into it. Light with a warm low key, long soft shadows and real depth of field; no outlines, no glow.",
      "colour": "Keep it warm and neutral: background a pale greige sweep, surface the natural material of the base, text near-black ink. Primary and secondary are the two series' materials, separated by tone and finish rather than paint. Reserve the accent for the one reading that matters now.",
      "typography": "Use light numerals, the hero figure very large and stack readings much smaller. Pin each reading to its object with a dot and a thin leader, one at a time.",
      "motion": "Keep the camera creeping even on holds. Assemble a stack bottom to top in under a second, each piece dropping a short way with an ease-out, and feed an increase in piece by piece from off frame. Roll the counter on landings, never on time, and never move the base or a landed piece again.",
      "transitions": "Stay inside one set and let camera moves do the joining, in one continuous take where you can. Never cut to a chart, and never wipe.",
      "camera": "Dolly along a stack's edge in macro to prove the unit is countable, track low along the series for growth, then pull back until the chart reads as a made object.",
      "avoid": "Do not let two materials look alike, and do not colour-code the pieces with a ramp. A counter driven by time lies about the count. Say so on screen when two values are within one unit."
    }
  },
  {
    "id": "dataviz",
    "name": "Data Storytelling",
    "nameCn": "数据叙事",
    "group": "Data & Maps",
    "logline": "Real data drawn mark by mark on cream paper by a red-and-blue pencil, where the chart itself is the story.",
    "suits": [
      "Data journalism",
      "Reports",
      "Climate & science"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#F5F2EB",
      "surface": "#E9E3D3",
      "primary": "#908883",
      "secondary": "#3B9B61",
      "accent": "#5F3B9B",
      "text": "#56504D"
    },
    "guide": {
      "essence": "The chart is the whole video: every mark is a real number and every move is a chart operation. A drawn pencil lays each mark down, and handwritten notes are pinned to the values they belong to. Change the framing, never the numbers. It is not a dashboard and not slides with charts.",
      "surfaceAndLine": "Draw warm cream paper with fibre noise and a faint dot grid, axes in dark warm ink, grid lines in pale grey. Ring each dot thinly so pale values read, and keep handwriting in jittery pencil with a wobbly leader.",
      "colour": "Colour encodes one thing, the value. Background is the paper, text and primary the ink, surface the pale grid, and a ramp from secondary to primary carries the values. Pale values stay pale, and accent belongs to the one mark that is not data.",
      "typography": "Set the spoken line like a figure caption: a serif in ink, left-aligned with the chart, two lines at most. The title is the chart's own headline, and every other word is handwriting pinned beside its mark.",
      "motion": "Let the rhythm of the data be the rhythm of the video, and accelerate by subdividing the beat. The pencil lifts before a tap, lands with a rebound, hesitates, and hurries as the data thickens. A rescale is stepped like ratchet teeth, and nothing fades to blank.",
      "transitions": "One scene becomes the next through a chart operation: an axis grows, the camera pulls back, the scale ratchets, an encoding morphs. Keep it one continuous take on one sheet.",
      "camera": "Move a flat camera over the sheet: close on one mark and its leader, then pull back as the axes grow. Pin tick labels to a strip at the frame edge when an axis scrolls away.",
      "avoid": "Pin notes to values, not to places on screen. Never decorate with colour that means nothing, and never adjust a number to improve the picture."
    }
  },
  {
    "id": "white-model",
    "name": "Projection-Mapped Model",
    "nameCn": "白模投影",
    "group": "Data & Maps",
    "logline": "A white massing model on a plinth in a dark room, while a projector paints data onto it as light, one layer at a time.",
    "suits": [
      "Urban planning",
      "Exhibitions",
      "City data"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#4E4A4F",
      "surface": "#656167",
      "primary": "#D6BCA4",
      "secondary": "#8892B0",
      "accent": "#A29A97",
      "text": "#F0E6DD"
    },
    "guide": {
      "essence": "Stand a plain white massing model of a real place in a dark room, and let a projector paint data onto it as light. The model never changes; only the light does, one layer at a time, each layer answering the last one's question. Build it from real footprints and heights, so this needs real data, never a hologram or invented diorama.",
      "surfaceAndLine": "Make the model matte white with crisp edges, on a thin plate over a dark plinth. Light the room with one soft key, then add the projection as light: brightest on surfaces facing the projector, fading on walls turned away, soft-edged and stopping at the throw's edge.",
      "colour": "Background is the near-black room and surface the white model. Give each layer one hue family: primary a ramp across heights or years, secondary the exception, accent the sun or the building picked out. Reuse a colour only with the same meaning.",
      "typography": "Set the one big figure per layer in a light grotesk, with a smaller weight for its name and source. Keep the readout in the left third and pin labels to roofs.",
      "motion": "Let light be the actor: move the camera slowly and continuously, never stopping dead. Bring each layer in as a gesture of light, a wash from the projector, buildings switching on one at a time, a level climbing the facades. Cut the house lights fast, and bring them back slowly.",
      "transitions": "Stay on one take and change the light instead of cutting: lights out, one layer replacing another, the projector going dark. Reset between topics as the house lights return.",
      "camera": "Glide in macro at rooftop height, and crane up and back when a pattern only reads from above. Orbit slowly with a rise as layers accumulate, and boom down for height.",
      "avoid": "Do not let a warm environment turn the white model beige, or tint it in the house light. Do not invent a layer the data lacks; substitute heights, floor counts or shadow. Never show a number without its source."
    }
  },
  {
    "id": "transit-map",
    "name": "Transit Map",
    "nameCn": "地铁线路图",
    "group": "Data & Maps",
    "logline": "A metro schematic printed on paper, lines held to eight directions, drawn on by glowing pen tips as a camera moves over the sheet.",
    "suits": [
      "Transport",
      "Growth over time",
      "Networks"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#EBE7DE",
      "surface": "#DED7C8",
      "primary": "#CB6351",
      "secondary": "#64615E",
      "accent": "#7B827D",
      "text": "#1C1C1D"
    },
    "guide": {
      "essence": "Hold every line, river edge and coastline to horizontal, vertical or forty-five degrees, one radius per corner. Make growth into drawing: a line reaches only as far as its glowing pen tip has gone, and an interchange lands only when a second line arrives. Treat the map as a printed sheet on a dark table, in perspective with depth of field, never a blueprint.",
      "surfaceAndLine": "Size everything in one grid step: fixed-width lines with round caps, white ringed stops, stadium capsules, water a pale band with a darker edge, tunnels dashed in casings. Carry mode by line form, never by hue, on warm paper under one fixed raking light.",
      "colour": "Keep paper the ground, near-black ink for text, one pale blue for water, surface its bands and panels. Let line colours carry identity alone, primary and secondary the story's two lines, the accent a red for the verdict.",
      "typography": "Print every word in one neutral grotesk, hub names largest, haloed in paper colour, placed once against the finished network. Fade minor names in by zoom, and print the title on a cartouche.",
      "motion": "Move pen tips on smooth keys, slowing at stations, never stopping dead mid-segment. Pop each stop up with an overshoot and a fading ring; drop a major interchange from above with a sharpening shadow. Nothing already built ever moves.",
      "transitions": "Glide across the sheet to another part or panel, or cut hard to a new panel. Match-cut on round shapes, and never fade to black mid-film.",
      "camera": "Ride just ahead of a pen tip at a shallow tilt, drop low where a line crosses water, and pull back as detail falls away. Close on the finished network entire.",
      "avoid": "Never let a segment sit off the eight directions, and offset parallel lines sharing a corridor. Place labels against the finished network, or they hop as lines arrive. Do not hold a flat top view throughout, or push the paper texture past a few percent."
    }
  },
  {
    "id": "newsreel",
    "name": "1920s Newsreel",
    "nameCn": "1920s 新闻影片",
    "group": "Edit & Documentary",
    "logline": "A late-1920s sound newsreel: archive in a projected gate, spinning papers, place cards and a fast, cheerful announcer.",
    "suits": [
      "History stories",
      "Fads & eras",
      "Anniversaries"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "footage",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#56524A",
      "surface": "#6F6A60",
      "primary": "#BAB4A6",
      "secondary": "#A19681",
      "accent": "#A5A3A5",
      "text": "#F9F8F7"
    },
    "guide": {
      "essence": "This is an edit style: the look is in how real material is arranged, cut, captioned and carried by sound. It needs the person's own clips, photographs, pages and documents, or clearly licensed archive, and no picture may be faked as archive. Code draws only the packaging: the ident, the place cards, the maps, the end card. News objects explain, papers and telegrams and maps, handled rather than typeset as slides.",
      "surfaceAndLine": "Put the whole picture inside a projected gate, four by three with rounded corners and black outside. Grade every source into warm monochrome silver, one level set per clip, not per frame. Add vignette, a little flicker, a pixel of weave and a brief scratch, and keep the type layer steady.",
      "colour": "Monochrome throughout: values do all the work, so check every shot as a thumbnail. Background is the black surround, surface the caption strip, primary the silver picture, secondary its dimmer grey, text cream. Accent is the warm white of a grease-pencil ring, the only hand on the screen.",
      "typography": "Set titles in a heavy deco face with a black outline, and labels in condensed caps, place over date. Keep the place card small at the top left, and never retype print already in shot.",
      "motion": "The band is the clock: sit every cut, slam and label entrance on a beat. Keep archive shots short, give print long enough to be read, and never hold a frame with nothing moving. Give stills a move with a purpose, spun and slammed, panned, or played as a flip-book.",
      "transitions": "Use the newsreel's own punctuation and spend each once: an iris, a diagonal wipe, a flip, turning slats, a spinning paper, a freeze. No cross-dissolves, whip pans or zoom blur.",
      "camera": "There is no camera, only moves made on stills and print: punch in to a detail, pan across a wide photograph, or freeze and jolt on the telling frame. Split the gate into labelled panels when two places belong side by side.",
      "avoid": "A jaunty treatment of deaths, disasters or persecution is simply wrong: drop the comedy and slow down. Do not auto-level per frame, which makes the picture pump, and do not let a caption fade before it is read. Keep archive slates, watermarks and logos out of the cut."
    }
  },
  {
    "id": "news-package",
    "name": "Broadcast News Package",
    "nameCn": "电视新闻包装",
    "group": "Edit & Documentary",
    "logline": "A television bulletin built from one graphics kit: a rundown, a headline strap that never leaves, one fact per screen.",
    "suits": [
      "News round-ups",
      "Bulletins",
      "Market updates"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "illustration",
      "footage"
    ],
    "palette": {
      "background": "#202017",
      "surface": "#3B3B2A",
      "primary": "#DCCF8D",
      "secondary": "#A3944C",
      "accent": "#756D4E",
      "text": "#DCCF8D"
    },
    "guide": {
      "essence": "One package of parts used everywhere: a brand plate, a category tab, a paper strap, dark cards with an accent top edge, stamps. The running order is the story: sting, rundown, items, the rundown ticked off, sign-off. One fact per screen, and the strap carries the headline while the picture above stays free. It is not a captions-first social video and not a dashboard.",
      "surfaceAndLine": "Flat graphics over ink, hard-edged, with no grain on the package itself. Keep the strap along the bottom and shift content down, so no dead band is left above it. Grade any clips or plates the person supplies to one duotone look, tagged as illustration while shown.",
      "colour": "One accent plus a gold-like secondary over paper and ink. Background and surface are two ink values for panels and cards, primary the accent on plates, tabs and stamps, secondary the gold for thresholds and source lines, text a paper white. Reserve one alarm colour for breaking items.",
      "typography": "One sans at several weights: heavy for numbers, names and headlines, small capitals with wide tracking for datelines and sources. Every label is one line and never wraps.",
      "motion": "Something acts every half-second: a tile flips, a value rolls, a stamp lands, a row is ticked, the strap's words change. Cuts and wipes land on a steady beat. The chrome itself never moves.",
      "transitions": "A vertical band wipe in the accent between items, a hard cut inside one, nothing else. Draw strap, tab, source line and tags per picture inside the wipe, so each side carries its own words.",
      "camera": "No camera move: the frame is locked and the graphics do the work. Push and pan only on a long map take, the bulletin's one breath.",
      "avoid": "Drawing the strap once on top of everything makes it lag behind the picture under a wipe. Never let a stamp or sound effect land on a spoken name. Never let a schematic chart pose as real data."
    }
  },
  {
    "id": "caption-news",
    "name": "Caption News",
    "nameCn": "字幕新闻",
    "group": "Edit & Documentary",
    "logline": "Feed-ready news: giant slammed captions over real pictures, rolling numbers and a source named with every figure.",
    "suits": [
      "Social news",
      "Report explainers",
      "Data shorts"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "footage",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#4C3B33",
      "surface": "#675146",
      "primary": "#AC855C",
      "secondary": "#BFB49D",
      "accent": "#9F8A74",
      "text": "#DBD5C8"
    },
    "guide": {
      "essence": "A news short that reads with the sound off: the caption is the shot, and the voice only sets the pace. It needs the person's own clips, photos or documents; with none, draw a document page or a flat data card and say what it stands for. It is not a dashboard film and not a studio news package: no anchor, no ticker.",
      "surfaceAndLine": "Let the picture fill the frame, with a dark gradient up from the bottom under the words. Draw the graphics over it as crisp vector: hairline rules, square blocks, a ruled ledger sheet under every chart.",
      "colour": "Make the background near-black, the surface that ruled card, the text and primary one off-white for words and the strokes that carry the point, and the secondary a flat grey for labels and minor bars. Spend the accent, one hot highlight, on the keyword and the film's key figure, once per frame.",
      "typography": "Set the caption huge, heavy and left aligned near the bottom, one line only, with at most one word knocked out dark on an accent block. Put the spoken sentence smaller underneath, numbers as digits.",
      "motion": "Nothing fades in: slam each caption in two or three chunks a tenth of a second apart, down from oversize with a short overshoot. Roll counters to their value, draw chart lines segment by segment, and cut on a steady half-beat grid.",
      "transitions": "Cut hard, and let a caption run across the cut so the picture changes while the words stay. Flash a frame of white on the turn, or slide a card in from the right; never dissolve.",
      "camera": "Frames are full-bleed and nearly still, kept alive by a very slow push. Punch in sharply on the thing being named.",
      "avoid": "Never wrap a caption to two lines; split the sentence instead. Never show a number without naming its source, or word it more strongly than the source does."
    }
  },
  {
    "id": "city-symphony",
    "name": "City Symphony",
    "nameCn": "城市交响曲",
    "group": "Edit & Documentary",
    "logline": "A place cut to minimalist music: time stretched until traffic becomes rivers of light, every cut on a beat, a hard stop at the end.",
    "suits": [
      "City films",
      "Music montages",
      "Openers"
    ],
    "look": "clean",
    "fontFamily": "Verdana",
    "sceneTypes": [
      "footage",
      "illustration",
      "remotion-2d"
    ],
    "palette": {
      "background": "#BFC1C2",
      "surface": "#ADB0B1",
      "primary": "#61686F",
      "secondary": "#120F11",
      "accent": "#1E1A1C",
      "text": "#020202"
    },
    "guide": {
      "essence": "Cut a place to minimalist music, with no narrator. The style is in how time is bent and where the cuts fall: traffic runs until it is a line, one fragile thing slows almost to a stop, people read only as crowds or ghosts. It needs the person's own clips or stills; without them, draw light trails and crowd tracks on a dark ground. It is not a travel reel.",
      "surfaceAndLine": "One warm film-print look throughout: a wide matte with black bars, lifted blacks, warm highlights, soft bloom, clumped grain, a faint vignette and half a pixel of weave. Grade black-and-white material the same way.",
      "colour": "Hold to black, warm white and grey. Background is the matte black, surface the lifted shadows, text a warm off-white, secondary the grey of labels and sources. Accent, a sodium orange, marks a number's rule and the crowd tracks, and primary is a cool comparison tone.",
      "typography": "Set type left-aligned on a wide margin, capitals, generously tracked, never centred and never boxed. A number card is one huge figure with a thin accent rule growing under it and one small line saying what it counts.",
      "motion": "Speed is the instrument: run from a third of real time to dozens of times faster, blending the skipped frames so headlights become lines and crowds become fog. Ramp smoothly, always for a reason, and brake into slow motion where the music stops.",
      "transitions": "Cut hard on a beat, never dissolve. Match on shape between scenes: clock to clock, arch to arch, streets to a grid of cells. End on a hard cut to black.",
      "camera": "Return three or four times to one locked frame from the same position as the film's clock, so the time of day reads without a caption. Otherwise go top-down for traffic and low and wide for streets.",
      "avoid": "Blend too much and noon cloud turns to mush. Neutralise a night shot and its sodium light washes out. Never make an identifiable ordinary person the slowed hero. Do not end on dead black."
    }
  },
  {
    "id": "kino-montage",
    "name": "Constructivist Montage",
    "nameCn": "构成主义蒙太奇",
    "group": "Edit & Documentary",
    "logline": "Your own archive clips, photos and documents printed as one ink-and-paper poster with a single red, cut on a machine beat.",
    "suits": [
      "Industry histories",
      "Milestones",
      "Collective effort"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "footage",
      "illustration",
      "remotion-2d"
    ],
    "palette": {
      "background": "#E8DDC7",
      "surface": "#DECEAE",
      "primary": "#D12F22",
      "secondary": "#918372",
      "accent": "#2C2621",
      "text": "#2C2621"
    },
    "guide": {
      "essence": "Real film, photographs and documents about the subject, printed as one ink-and-paper poster with a single red and cut on a machine beat. Diagonal bands carry the type, windows hold the pictures, and people are scissored out of photographs and stacked into what they built. The style needs the person's own clips, photographs and scans; with none, code can draw cut-paper shapes, counters and marked pages in the same print.",
      "surfaceAndLine": "Use four elements only: bands along the tilted axis, windows holding pictures, photo cut-outs with a paper-white border, and solid type blocks, under one paper-fibre texture. Put every picture through the same ink-to-paper grade, so film, photographs and scans share one surface.",
      "colour": "Three values only: paper, ink and one red. Background is paper and surface is ink, swapped scene to scene so the cuts land, and text is ink on paper or reversed out of it. Accent is the red, and it is never laid on red.",
      "typography": "Type is structure, not caption: heavy condensed capitals in solid blocks, along the axis or stacked vertically, with numbers allowed to dwarf the words. Never centre a line or run a header bar, and keep spoken captions bottom left on an ink bar.",
      "motion": "The beat is the editor: every cut, slam and count lands on a beat, and a section accelerates by halving shot length. Shots run half a second to two seconds, and inside a hold a counter or a window still moves.",
      "transitions": "Join scenes with a red band wiping across the frame, a marker circle on a document opening into a picture, or a hard cut between grounds of opposite value. Make adjacent shots conflict in direction, value or geometry, and never dissolve.",
      "avoid": "Never blow archive material up to fill the frame; window it or split it into strips. Never show found material plainly, because it has to be cut, windowed, stacked or marked. Avoid making one face the hero, and never let a running counter read as a fact."
    }
  },
  {
    "id": "countdown",
    "name": "Live Countdown Split-screen",
    "nameCn": "实时倒计时分屏",
    "group": "Edit & Documentary",
    "logline": "Real time, uncut: a ticking clock leads and the screen splits into more and more cells of the same second until zero.",
    "suits": [
      "Launches",
      "Countdowns",
      "Live events"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "footage",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#525656",
      "surface": "#686D6E",
      "primary": "#98A8C2",
      "secondary": "#B8BAB5",
      "accent": "#ACA5A7",
      "text": "#F9FAF9"
    },
    "guide": {
      "essence": "Show one unbroken stretch of a real event with a known zero: screen time equals event time, and a ticking clock leads. Every cell shows the same second, and the layout is the edit. It needs the person's own clips, photographs and documents, because code can draw the clock and the data but not the footage.",
      "surfaceAndLine": "Set hard-edged rectangles on a near-black ground with even gutters and a hairline border, and no rounded corners, shadows or depth. Give each cell a corner chip with its code and a synced dot, and grade every clip alike.",
      "colour": "Background is near-black, surface one step above it for panels. Text is near-white, secondary a cool grey for anything pending or unsynced. The accent means now or done, and at zero the clock block inverts to accent with dark digits.",
      "typography": "Set the clock huge in fixed-width digits so it never jitters. Use the running transcript as the caption, one unwrapped line per language, arriving at the spoken times.",
      "motion": "Re-lay the grid in about a third of a second, eased: cells that stay interpolate their rectangles, new ones open from an edge and flash on landing. Drop the new digits a few pixels on each whole second. Never fake motion with push-ins, speed ramps or page turns.",
      "transitions": "Every layout change is the cut, and it lands on a real spoken call or a visible event, never on the music. At zero the cells merge into one picture instead of cutting.",
      "camera": "There is no camera of your own; the clips bring their framing and the grid is fixed. Punch in hard on a detail when the sound names it.",
      "avoid": "Never re-order or speed up the event, and never pass an unsynced clip off as synced; label it. Do not let a layout sit unchanged for ten seconds, or fill cells with slides and centred titles."
    }
  },
  {
    "id": "telestrator",
    "name": "Sports Telestrator",
    "nameCn": "体育战术板",
    "group": "Edit & Documentary",
    "logline": "The TV analysis segment: play it, rewind, freeze, and draw rings and arrows onto the real picture, then play on.",
    "suits": [
      "Sports analysis",
      "Match recaps",
      "Coaching"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "footage",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#323E1D",
      "surface": "#4B5E2C",
      "primary": "#BAAA4C",
      "secondary": "#6D8040",
      "accent": "#788B98",
      "text": "#D6CD96"
    },
    "guide": {
      "essence": "Show the action at speed, then rewind, freeze and draw on the picture itself: rings under the feet, arrows along the real path, a patch over the space nobody covered. Each freeze says one thing, with one label and two groups of lines at most. It needs the person's own footage; code draws only the lines and the packaging.",
      "surfaceAndLine": "Keep the clip full frame and put the packaging in the corners from the first frame: a show bug, a score bar, a source clock. Draw marker lines as a dark outline under a glowing core, revealed along their length, with a wobble and an arrowhead. Ring players with flat perspective ellipses.",
      "colour": "Accent is the side we follow, the ball and the main lines; primary is the opposition's rings and arrows; secondary the space nobody covered. Surface is a chalk white for traced pitch lines, background the near-black summary board, text the white on cards.",
      "typography": "Use printed type only, never a handwriting face: short heavy labels with a small spaced line beneath, condensed numerals for scores and clocks. Keep captions to one line on a dark bar.",
      "motion": "Enter a freeze with a short white flash, a small punch in and a drop in saturation. Draw in order: ring for who, area or link for what happened, then the label. Keep every overlay under the picture's transform, or the lines slide off the players.",
      "transitions": "Between segments use one packaging wipe, a slanted bright band crossing the frame. Inside a segment cut hard, and reach the summary board by flattening the real picture into it.",
      "camera": "There is no camera of your own; the clips bring the framing, and you choose the angle and the seconds. Pair two angles side by side when one view cannot show it all.",
      "avoid": "Do not explain anything before the viewer has seen it move. Do not state a number the footage cannot support. Never let the packaging fade in over a clip, or freeze on a spectator."
    }
  },
  {
    "id": "visual-investigation",
    "name": "Visual Investigation",
    "nameCn": "视觉调查",
    "group": "Edit & Documentary",
    "logline": "A cold evidence desk: clips, photos, documents and data from one event laid on a single clock so they check each other.",
    "suits": [
      "Reconstructions",
      "Fact-checks",
      "Incident reports"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "footage",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#0C0C0E",
      "surface": "#202328",
      "primary": "#605F5F",
      "secondary": "#C0C0BF",
      "accent": "#8A8A8A",
      "text": "#C0C0BF"
    },
    "guide": {
      "essence": "This style is made of real material: it needs the person's own clips, photographs, documents and data, or archival ones they supply, while code draws the board, annotations, plans and charts. Each section pays off when two independent sources point at the same second. Uncertainty is drawn, not apologised for. It is not a newsreel package and not a keynote.",
      "surfaceAndLine": "Hard-edged rectangular panels with hairline frames on a near-black ground, each keeping its source's aspect. Grade everything to one look: sources greyscale with added contrast, pages pressed to light grey, maps inverted into dark line drawings. Grain goes on sources only, never on type or lines.",
      "colour": "Background and surface are the near-black ground and slightly lighter panels. Primary is an off-white for readouts and headings, secondary the grey of ticks and uncertain marks, text the same off-white. Accent is a single red that only points.",
      "typography": "Few words per frame: the main readout or heading, the quoted line, one short source tag per piece of evidence. Headings are part of the layout, never a page header.",
      "motion": "Elements cut in with a three-frame white flash; nothing flies, bounces or pops. Only drawn things are progressive: a circle drawn clockwise in half a second, links, a plan stroke by stroke, a highlight wiped across a line. Something changes every second, and holds are for verdicts.",
      "transitions": "Hard cuts on a half-second grid, white flashes, and a rewind in which footage runs backwards. Layouts change on the cut, never by sliding or dissolving.",
      "camera": "There is no camera: the frame is fixed and layouts change on cuts. A slow push inside a panel is allowed, a little on a map, barely any on a photograph.",
      "avoid": "Never pass an inference off as a fact; mark estimates and inferred positions on screen. A grey placeholder panel for missing material reads as a broken render. Keep at most five sources on a board, and never treat catastrophe as spectacle."
    }
  },
  {
    "id": "silent-film",
    "name": "1920s Silent Film",
    "nameCn": "1920s 默片",
    "group": "Film & Tape",
    "logline": "A one-reel silent film as projected: inked drawing in silver greys, a flickering 4:3 print, title cards instead of voices.",
    "suits": [
      "Comedy",
      "Retro brands",
      "Silent storytelling"
    ],
    "look": "hand-drawn",
    "fontFamily": "Times New Roman",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#E1E0DE",
      "surface": "#D0CFCB",
      "primary": "#0A0504",
      "secondary": "#7D7873",
      "accent": "#302D2A",
      "text": "#0A0504"
    },
    "guide": {
      "essence": "Show the piece as a print running in a picture house: a four-by-three frame between curtains, ink drawing in washed greys, a flickering scratched surface. Nobody speaks, so beats come from action in wide shots and title cards, the body doing the acting. It is not noir and not a sepia filter.",
      "surfaceAndLine": "Build each scene in grey values, then ink it: contours on the dark side of each edge, a few wash steps, angled hatching. Lay the print over that: halation, uneven density, flicker, weave, scratches and silver grain. Hold the picture in a rounded aperture, with lit drapes at the sides.",
      "colour": "Work in monochrome silver and let the tint carry the mood, one tint per section. Background and surface are the greys of sets and cloth, primary and secondary the pale faces and linens. Allow at most one accent, for the thing the piece is about.",
      "typography": "Put the words on painted cards with a border that follows the feeling, a few words each. Use a period serif, small caps for titles and italics for narration, and never explain the picture.",
      "motion": "Sample the figures and camera at about sixteen steps a second while flicker, weave and grain change every output frame. Use speed as emotion: undercrank a chase, then settle back for a tender scene. Act with the body, crouching before effort and holding poses.",
      "transitions": "Iris in and out to open or close a thought, cut straight inside a scene, fade to black between sections. Part the curtain for the biggest breaks, and never dissolve.",
      "camera": "Keep the camera heavy and mostly locked: an extreme wide for cause and effect, a full shot for the premise, a track for a chase. Keep close-ups small or inside an iris.",
      "avoid": "Do not crowd a silent reel with steps; one legible chain with a pause beats three busy ones. Do not let raised arms cross the face or props float between the hands. Add no voice-over and no whip pans."
    }
  },
  {
    "id": "ascii-crt",
    "name": "CRT ASCII Terminal",
    "nameCn": "CRT 字符终端",
    "group": "Film & Tape",
    "logline": "Everything on screen is a real character on a monospace grid, glowing on the dark curved glass of an old amber terminal.",
    "suits": [
      "Developer tools",
      "Sci-fi",
      "Tech brands"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#1E1305",
      "surface": "#452C0C",
      "primary": "#B1941E",
      "secondary": "#7C510E",
      "accent": "#81949F",
      "text": "#C2A221"
    },
    "guide": {
      "essence": "Every image is real characters on a monospace grid, glowing amber on dark curved glass. Titles, faces and landscapes are all glyphs picked by ink density, cold and machine-calm. It is not green hacker rain, not pixel art, not a floating sci-fi interface.",
      "surfaceAndLine": "Draw the ground as near-black glass with fine scanlines and a slight curve. Fill cells with glyphs whose ink matches the brightness, and leave low values blank, because the gaps are what make a picture read. Keep far things sparse and dim, near things dense and bold, with bloom and a short afterglow.",
      "colour": "One phosphor carries everything, so brightness does the work: dim, normal, bold, inverse. Background is unlit glass, surface the dim sparse fill, primary the normal glyph, secondary the bold near-white, text the same phosphor. Keep accent for one soft second colour, on one thing, switched on once.",
      "typography": "Use one monospace family, in capitals, on a cell twice as tall as it is wide. Type titles as a filename or a command, and keep spoken lines in a reserved strip at the bottom, outside the zooming grid.",
      "motion": "Nothing moves off the grid: typing, scrolling and counters jump cell to cell. Only the grid scale, the glass physics and transformation particles move continuously. Typing speed is the performance, even for a machine, uneven for a person. Never fade anything in.",
      "transitions": "Join scenes on the screen: clear and redraw, scroll the buffer away, power the tube off and on. Never crossfade between two screens.",
      "camera": "Grid size is the camera: bigger cells push in, smaller cells pull out, and a push can end inside one glyph made of smaller text. Keep text inside the curved safe area.",
      "avoid": "Never lay a character filter over a picture; the glyphs must really sit on the grid. Threshold the darks, or every cell becomes punctuation. Avoid a decorative second hue and free-floating vector panels."
    }
  },
  {
    "id": "double-exposure",
    "name": "Double Exposure",
    "nameCn": "双重曝光",
    "group": "Film & Tape",
    "logline": "A dark silhouette is a window: inside it a monochrome photograph of the place it carries, sliding slower than its outline.",
    "suits": [
      "Brand and city films",
      "Documentary and series openings",
      "Music video intros"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "illustration",
      "remotion-2d"
    ],
    "palette": {
      "background": "#303032",
      "surface": "#47474A",
      "primary": "#B4AF9F",
      "secondary": "#787673",
      "accent": "#59C09B",
      "text": "#C2BEB1"
    },
    "guide": {
      "essence": "A recognisable silhouette is filled with a monochrome photograph of the place it carries; outside it is where the subject is now. The fill always moves slower than the outline, and the shape is alive. It is not paper collage and not a flat graphic cut-out, because the fill is always a photograph.",
      "surfaceAndLine": "This style needs photographs the person supplies; code draws only the simpler outside, a high-key sky, mist or sea. Give the mask a sharp edge, a darkened inner rim and a faint halo, or the shape reads as a sticker. Lay the photograph's most legible band across the body.",
      "colour": "Background is the pale sky or water, surface the mid greys outside, primary a near-black silhouette, secondary the lighter greys inside the fill, text a pale warm white. Accent is one warm hue, kept for lamplight inside the window. Everything else stays neutral.",
      "typography": "Very little type, quiet and serif, one line per cue, in an empty part of the outside world and never across the fill. Titles develop like a print, blurred then sharpening.",
      "motion": "Everything is a smooth function of time. The subject breathes and shifts weight, bending along its own axis so the photograph inside bends with it. Alignments ease out, and the inner photograph never cuts on its own.",
      "transitions": "Blend scenes so the brights add, never by a plain crossfade. Push into a silhouette until its fill becomes the next scene, or pull back out of a fill. To change subject, fade one whole silhouette in over another.",
      "camera": "Track with the subject and let the fill lag behind the outline. Keep the silhouette at least a third of frame height whenever its fill must be read.",
      "avoid": "Two busy photographs over each other turn to grey mush: keep one side simple and the outside lighter. Never interpolate one outline into another, which gives a shapeless loaf. A warm sky dilutes the accent."
    }
  },
  {
    "id": "backrooms",
    "name": "Liminal Found Footage",
    "nameCn": "后室录像带",
    "group": "Film & Tape",
    "logline": "One long handheld tape through an empty, endless, fluorescent interior, where the rules on the wall are the only story.",
    "suits": [
      "Horror",
      "Mystery & ARG",
      "Game teasers"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "r3f",
      "remotion-2d",
      "footage"
    ],
    "palette": {
      "background": "#000000",
      "surface": "#1A1814",
      "primary": "#8E8040",
      "secondary": "#605529",
      "accent": "#DADAC2",
      "text": "#DADAC2"
    },
    "guide": {
      "essence": "Draw one unbroken first-person recording of an interior that is familiar but wrong and keeps repeating: an office floor, a corridor, a parking level. The dread is emptiness, repetition and printed rules; nothing gives chase. It is not a monster film and not a terminal style.",
      "surfaceAndLine": "Put the picture in a 4:3 panel and keep every edge soft, so no clean vector line shows. Light it only from recessed ceiling panels, flat and shadowless, a few of them dead, and let haze follow the nearby light so a dead patch reads as a hole. Tape damage never touches the captions.",
      "colour": "One sickly institutional hue rules everything: background that hue at its dimmest, surface the wall and floor family, primary the warm near-white ceiling panels, secondary the dark trim. Accent is the only saturated colour, an alarm lamp or exit sign, and the only thing that blooms.",
      "typography": "Set captions as monospace, white on a solid black box per row, short lines, centred low in the panel. Printed notices are the picture, not text: numbered rules on yellowed paper, held uncovered.",
      "motion": "Handheld means a walking bob, slow breathing and a tremor that grows with fear; freeze all of it on a held breath. Focus hunts instead of locking: blur, lock, slip, lock. Nothing in the world ever snaps.",
      "transitions": "The only cuts are ones the tape makes: a roll-in, a tracking tear, the recording stopping. Everywhere else the camera continues; after a tear match the framing exactly and change only the clock.",
      "camera": "Walk corridors at eye height, pan off a detail to the space, glance down at shoe toes, crouch to read. Keep the lens parallel to a notice; pitching down shears the words.",
      "avoid": "A fully lit scene reads as a hospital corridor, so break the space up and let distance fall dark; never end a corridor on a bright rectangle. Keep any figure organic, small and distant; boxes and tubes read as a toy."
    }
  },
  {
    "id": "scratch-film",
    "name": "Scratch Film",
    "nameCn": "胶片直刻",
    "group": "Film & Tape",
    "logline": "Every picture scratched through black emulsion with a needle and tinted with dye, redrawn by hand fifteen times a second.",
    "suits": [
      "Things that happen in the dark",
      "One mark to a whole system",
      "Small adventures told in light and shadow"
    ],
    "look": "hand-drawn",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#171413",
      "surface": "#302928",
      "primary": "#53AFAC",
      "secondary": "#405E5B",
      "accent": "#B259C0",
      "text": "#53AFAC"
    },
    "guide": {
      "essence": "Treat the frame as warm black emulsion and make everything bright a cut through it. Light is one cream colour scratched in, colour is transparent dye in and beside the cuts, and a bright area is dense hatching, never a flat fill. The line boils, redrawn with a fresh tremble fifteen times a second, so even a held frame moves. It is not a clean-stroke board explainer.",
      "surfaceAndLine": "A mottled warm-black plate under everything, with brown and blue blotches, never grey. Draw each line in two or three near-parallel passes offset by the tremble, with skips, chips and an overshoot tail, trembling in screen pixels, and fill with zigzag hatching that overshoots the outline.",
      "colour": "Black dominates, at least half of most frames. Background is the warm black emulsion, surface and text the one cream every cut is made in, and primary, secondary and accent three translucent dyes with cream lines on top, each fixed to one meaning all film.",
      "typography": "Words belong to the drawing, cut into the dark with thin skips through them, with no boxes or shadows. Render a word once, tremble it less than a pixel, and reveal it left to right behind the hot point.",
      "motion": "Step everything on twos, fifteen drawings a second, reseeding the tremble each drawing, and step the camera the same way on an eased path. Reveal cuts behind a hot point with a white core, a glow and chips flying.",
      "transitions": "Change scene inside the medium: let a cut line become a divider, push into a point of light, or pull from one mark out to a whole place in one move, keeping the subject's place and size across the cut.",
      "camera": "Hold still while a mark is cut live, and otherwise travel: a long pull from one mark to a whole place, a descent past a scratched ruler, a track alongside with specks streaming past.",
      "avoid": "Flat bright areas look digital, so always hatch and stack sparse layers for a gradient. Tremble scaled with the zoom shakes a macro and blurs a wide shot, text that boils becomes unreadable, and overlapping characters turn the frame to noise."
    }
  },
  {
    "id": "pixel-rpg",
    "name": "16-bit Pixel RPG",
    "nameCn": "16-bit 像素 RPG",
    "group": "Games",
    "logline": "A story told the way a mid-90s console role-playing game tells one: coarse pixels, typing text boxes and menus.",
    "suits": [
      "Game trailers",
      "Recaps",
      "Nostalgia"
    ],
    "look": "clean",
    "fontFamily": "Verdana",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#262A42",
      "surface": "#373D5F",
      "primary": "#F4C970",
      "secondary": "#1670BC",
      "accent": "#C25051",
      "text": "#FBF9ED"
    },
    "guide": {
      "essence": "Work at a tiny native resolution, about three hundred and twenty by one hundred and eighty pixels, scaled up with hard edges. Keep everything inside that grid, text included, and use a small fixed palette so a gradient is a dither. Tell the story as a game tells one, through dialog boxes, portraits, menus, status bars and save files. It is not a modern pixel look with bloom, and not CRT nostalgia with scanlines.",
      "surfaceAndLine": "Keep the whole frame on the grid, moving the camera and each parallax layer by whole pixels. Make light a step along a colour ramp, not a brightness multiply. Build sprites two dozen pixels tall with three tones and a one-pixel outline, and act with the face in larger portraits.",
      "colour": "Palette is feeling: change the look by swapping the whole table, never by fading opacity. Background is the sky or room fill, surface the dialog box, primary and secondary the characters and the world, text the near-white lettering. Keep the accent as a protected colour no palette effect touches, one thread through the video.",
      "typography": "The dialog box is the caption: a layered border, a dithered dark fill, a portrait at the left, a small pixel face. Let it type along with the voice, and cut the previous box when the next opens.",
      "motion": "Step the sprites at eight to twelve frames a second while the camera moves on whole pixels. Act in game poses: hop forward to speak, a cast pose, a knockback recoil, a blink out. Slide windows in quickly, and fade only in palette steps.",
      "transitions": "Transitions belong to the hardware: a thumbnail expanding through a mosaic, two scenes crossed with the palette switching at the peak, or a swirl into an encounter. A protected colour in the same screen position carries a match cut between eras.",
      "camera": "Keep camera work simple: side-scroll with parallax for a journey, or lock off with the interface on one third for a choice. Keep characters above the dialog box, with the floor line above its top edge.",
      "avoid": "Opacity fades, fractional-pixel scrolling and any blend instead of a dither break the illusion. Do not quantise a full-colour scene afterwards; draw the low-colour version natively. Use no existing game's names, characters, interface frames, fonts or melodies."
    }
  },
  {
    "id": "hd-2d",
    "name": "2.5D Pixel Art",
    "nameCn": "2.5D 像素",
    "group": "Games",
    "logline": "Flat pixel sprites stand in a lit 3D diorama, seen from high above through a tilt-shift band, so the world reads as a toy.",
    "suits": [
      "Game trailers",
      "Fantasy",
      "Story films"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#0B0307",
      "surface": "#2E0E1D",
      "primary": "#BB4F0E",
      "secondary": "#E0A952",
      "accent": "#6E575F",
      "text": "#E0A952"
    },
    "guide": {
      "essence": "A miniature 3D set of boxes and cylinders wrapped in pixel-art textures, with flat pixel sprites that catch light and cast shadows. Shoot it high and far through a narrow band of focus, so it reads as a tabletop model. Light is the subject: practicals swing sprite shadows. It is not a voxel world and not a flat pixel game.",
      "surfaceAndLine": "Keep one texel density everywhere, sampled nearest-neighbour, so a character is a few dozen pixels tall. Pick colours from a ramp of a few swatches through a narrow dither, and outline sprites one pixel towards the ink. Finish with tilt-shift blur, bloom and vignette, and no grain.",
      "colour": "Two temperatures: a large cool ambient against small warm practicals. Background is the set's fog, surface the lit ground, primary the ambient key, secondary a warm dark ink instead of black, accent the practical light, text a paper white. Give the hero the one saturated colour no set uses.",
      "typography": "A serif throughout: wide-tracked capitals for chapter and title cards, italics for narration low in the frame. A spoken line gets a bordered dialogue box with a name plate and typed text.",
      "motion": "Sprites step and everything else glides: four-drawing walk cycles, two-drawing idles, instant pose changes, while camera, lights and focus update every frame. Every flame flickers, one value driving its drawing, its light and its glow.",
      "transitions": "Cut, or take a short fade to black, between sets, and nothing else. Inside a set the camera carries you from one framing to the next.",
      "camera": "Always look down on the world, never at eye level, along smooth splines with no overshoot. Characters sit about a twelfth of frame height, and the sharp band follows the subject.",
      "avoid": "Too wide a dither checkerboards everything. A practical inside a sprite burns it out, so nudge it toward the camera and cap how bright a sprite can get. Lift the mid-tones of dark scenes, or they read as mud."
    }
  },
  {
    "id": "microgame",
    "name": "Microgame Frenzy",
    "nameCn": "微游戏快闪",
    "group": "Games",
    "logline": "A rapid-fire party-game film: one shouted command, a few seconds, one action, each round drawn in a different medium.",
    "suits": [
      "Game trailers",
      "Onboarding",
      "Social shorts"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#3F1466",
      "surface": "#571C8D",
      "primary": "#F08163",
      "secondary": "#8552DD",
      "accent": "#818E65",
      "text": "#E1DDCF"
    },
    "guide": {
      "essence": "Build the film from tiny games: one command word, a few seconds, one action, one result. Draw each game in a different medium, so every switch is the joke and the beat. Return between games to one home stage with a host and a lives board, and keep accelerating.",
      "surfaceAndLine": "Draw the home stage flat: thick near-black outline, flat fills, one hard offset shadow, and a frame within the frame where games play. Build each medium around one trick that reads at a glance, keeping two or three of the hero's marks throughout.",
      "colour": "Give the home stage a loud party palette: background the deep ground, surface its furniture, primary and secondary its two loud hues, plus fixed success and failure colours. Let each medium keep its own palette, with the accent as the mark that follows the hero.",
      "typography": "Make the command word the title: a heavy display face in white with a thick ink outline, slammed in, then shrunk to a corner tag before the action. Let text inside a game use that medium's own lettering.",
      "motion": "Step characters at eight frames a second early, smooth at the climax. At each speed-up raise tempo, game length, stage dwell, command hold and frame rate together, the timer marking every beat. Freeze into a slow replay when a failure needs explaining.",
      "transitions": "Push into the frame within the frame to start a game, and shrink the game back into it, stamping a tick or a cross. Use spinning strips of earlier frames for a speed-up, never a fade.",
      "camera": "Keep the home frame locked and frontal, so only the scoreboard changes. Throw the viewer into a game with the command already slamming in, then snap wide on one beat.",
      "avoid": "Do not let a failure at high tempo go unread: hit something, or replay it. Do not let command tags pile up, and do not flash to full white. Never lose the hero's marks after a switch."
    }
  },
  {
    "id": "game-show",
    "name": "Rhythm Game Show",
    "nameCn": "节奏综艺",
    "group": "Games",
    "logline": "A flat-vector variety game show: toy mascots on candy stripes, every pop on the beat, a big word when a round is won.",
    "suits": [
      "Tech timelines",
      "Year in review",
      "Variety shows"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#6B50B9",
      "surface": "#5B42A5",
      "primary": "#F9A095",
      "secondary": "#6FBBE1",
      "accent": "#BEB6D9",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Split the topic into rounds, each with one repeating action and a verdict read at a glance, on one fixed fast tempo grid. The cast are toys built from one body shape, told apart by colour. It is not a microgame reel, and not a keynote: no slow reveals, no gradients.",
      "surfaceAndLine": "Draw flat vector only: solid fills and one near-black ink outline. Depth is a hard offset shadow, the same shape in ink shifted under the colour shape; no blur, no texture. A set is one saturated background with a same-hue pattern a step lighter.",
      "colour": "Each round has one hue, never repeated in the next. Make the background that hue, the surface a warm cream, the primary the outlining ink, the secondary the lighter pattern tone, the text white or cream, and the accent a bright hue for judgement words. A character's colour never matches its set.",
      "typography": "Set everything heavy and rounded, with a thick ink stroke painted under the fill. The plates on screen are the subtitles, so keep them very short, and build titles letter by letter so each glyph pops in.",
      "motion": "Idle is a hop per beat, neighbours hopping off-beat so a crowd ripples, and every hit squashes and wobbles out. Entrances drop from above and land on their beat, anything appearing pops with a back-ease, and nothing fades in.",
      "transitions": "Cut hard on the bar line with a short white flash when a new round begins. Shrink a finished bit into a slot to recap; no dissolves.",
      "camera": "The stage is a frontal proscenium and the frame does the moving: a small zoom punch on each accent, a locked wide for a scoreboard, a split stage for two sides.",
      "avoid": "Never let an event drift off the grid, and compute every position from the time rather than the previous frame. Do not let a character vanish into its set, and keep real brands out of the cast."
    }
  },
  {
    "id": "spy-titles",
    "name": "60s Spy Title Sequence",
    "nameCn": "60s 间谍片头",
    "group": "Graphic & Type",
    "logline": "Cut-paper silhouettes chasing each other through sets built out of the credits, in four flat inks, cut by brass stabs.",
    "suits": [
      "Title sequences",
      "Event openers",
      "Trailers"
    ],
    "look": "hand-drawn",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#C73A22",
      "surface": "#DD513A",
      "primary": "#E2BFAF",
      "secondary": "#DFADA2",
      "accent": "#1C1714",
      "text": "#F6F8F8"
    },
    "guide": {
      "essence": "Flat opaque inks on paper, four colours and no gradients, with hand-cut edges on every shape. Abstract the cast down to profile silhouettes that act through outline and timing alone. Build each location out of its own line of credits, so the type is the architecture, the props and the vehicles. Not flat vector motion graphics and not a gadget parody.",
      "surfaceAndLine": "Cut every outline by resampling it and pushing each point along its normal by slow noise, and cut that edge once in the shape's own space so a moving piece keeps the same edge instead of crawling. Separate pieces by a narrow gap of the ground colour and a small offset paper shadow, and give a whole figure that gap as its outline so black reads against black. Multiply one mottled paper texture over the frame and re-cut each letter of the credits.",
      "colour": "Four inks only. Background is the dominant ground of the scene, changing with the location, and surface a darker version of it for props so they never read as letters. Primary is ink black and text the paper cream. Keep the hot accent for one mark on the hero and for danger, and give secondary to the object everyone chases, on a black backing so it reads anywhere.",
      "typography": "Set credits in a condensed display face inside the set itself, one line per location, fully readable at some point in the shot. Keep captions on a narrow tilted paper strip at the bottom left.",
      "motion": "Step figures, vehicles and landing letters at twelve frames a second, and keep the camera and the credit slides smooth. Slide credits in along the grid and stop them dead on the beat, with a strong lean and the accent streaming back on a run. At a stab, freeze the whole picture for a couple of beats of silence, then resume.",
      "transitions": "Cut hard on a brass stab, match one shape to the identical shape in the same place next scene, or split the frame diagonally into a grid whose pieces fly back later to assemble something. Never dissolve.",
      "camera": "Work in strong diagonals, with big flat grounds and figures small against the type. Open wide on a full credit line and then truck in, track laterally in one direction for a chase, and push into a letter until it becomes a door.",
      "avoid": "Do not outline every internal piece of a figure, which turns it into a mannequin diagram; merge the pieces and cut only the joint slits. Do not hide a figure completely behind a letter, and do not put a prop in the same ink as its ground."
    }
  },
  {
    "id": "art-deco",
    "name": "Art Deco",
    "nameCn": "装饰艺术",
    "group": "Graphic & Type",
    "logline": "Gold engraved line and airbrushed geometry on lacquer black, every composition opening symmetrically from one centre axis.",
    "suits": [
      "Luxury & hospitality",
      "Galas",
      "Invitations"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#18140A",
      "surface": "#382E18",
      "primary": "#9A824C",
      "secondary": "#6A5731",
      "accent": "#59C09C",
      "text": "#B6A06D"
    },
    "guide": {
      "essence": "Draw gold keylines and airbrushed volumes on warm lacquer black, hung on one vertical axis. Ornament does the work of illustration: a sunburst is a background, a stepped arch a frame, a dial a progress bar. It is not a flat vector poster and not Art Nouveau, so keep the curves geometric and the shapes solid.",
      "surfaceAndLine": "Keep the ground warm black, never grey. Draw each line three times over: a wider dark engraved underlay, the banded gold line, then a hairline highlight. Fill shapes hard-edged, lit from one direction throughout, with a thin gold rim on the lit side.",
      "colour": "Background is lacquer black, surface the panels and arches a step above it, primary the gold of every line and metal, text ivory. Give the accent to the one thing the story follows, the only large saturated area, and let secondary hold a cooler jewel tone over smaller areas.",
      "typography": "Tracked capitals, few words, very large, centred on the axis on a stepped bar. Let numbers on dials and plaques carry information instead of sentences.",
      "motion": "Open everything from the centre: a point becomes a hairline, bars part, text rises. Move doors, dials and hands with firm ease-in-out and a small settle, like machinery. Step figures at twelve frames a second and keep camera, light and the gold drawing itself on smooth.",
      "transitions": "Split the frame along its centre seam like two door leaves, open an arch, or match a shape to the same shape in the next scene. Cut only on a hit, and never dissolve or slide.",
      "camera": "Use extreme low angles for scale, a mirrored overhead pattern for a group, and a push onto a dial when the number is the point. Resolve any asymmetric frame back onto the centre axis.",
      "avoid": "No black cartoon outlines, no flat unlit shapes and no drift off the axis. Keep the accent rare, or the eye has nothing to find. Lift the black slightly so the gold has something to sit against."
    }
  },
  {
    "id": "bauhaus-shapes",
    "name": "Bauhaus Shapes",
    "nameCn": "包豪斯几何",
    "group": "Graphic & Type",
    "logline": "An explainer told only in circles, squares, triangles and arcs, where every shape is a quantity drawn to scale.",
    "suits": [
      "Finance and economics explainers",
      "Mechanisms and principles",
      "Titles and chapter cards"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#F8F7F2",
      "surface": "#EAE8DC",
      "primary": "#2339C9",
      "secondary": "#35856F",
      "accent": "#191D3B",
      "text": "#191D3B"
    },
    "guide": {
      "essence": "Explain everything with circles, squares, triangles and arcs on pale matte paper, drawn to scale so area is the amount. Hold one meaning per shape: circle grows, square weighs, triangle is slope or pivot. A thin construction grid draws first, shapes land on it, then it retracts. It is not a slide deck and not a chart with axes.",
      "surfaceAndLine": "Fill flat, opaque and hard-edged: no gradients, shadows, glows or rounded corners. Keep a faint static paper tooth under the moving shapes. Use two weights only, heavier for paths and thin for construction lines.",
      "colour": "Assign the colours by role, not by hue. Background is the paper and most of the frame, surface the one large field per scene, primary the protagonist dot, secondary swept wedges and rings, accent pivots and the square behind a title. Text is a deep blue-black for type and thin bars only.",
      "typography": "Set a geometric sans large and sparingly: one number, one short line per scene. Put the number on the line it measures, with a small caps caption under it.",
      "motion": "Roll, grow, land, sweep, retract. Rings land outside a growing disc, squares lock with a small overshoot, slopes swing up about one corner. Retract construction lines from one end and never fade anything out.",
      "transitions": "Let a scene's pieces fall out of frame while its construction lines stay and re-form as the next layout. Or push into a colour field and continue out of the same colour.",
      "camera": "Build on a locked frame, then push in slowly once the composition is complete. Move the group of shapes rather than the camera, so a slope swings flat into a ruler.",
      "avoid": "Never use a dark ground or large dark areas; the ink is for line and type. Never bend a proportion for looks, because the areas are the numbers. Keep labels off the construction lines, and draw no objects or faces."
    }
  },
  {
    "id": "pictogram-motion",
    "name": "Pictogram Motion",
    "nameCn": "象形运动图形",
    "group": "Graphic & Type",
    "logline": "Beat-locked cards of geometric pictograms over a sliding grid pattern, with huge type: a broadcast identity in flat colour.",
    "suits": [
      "Public services and city stories",
      "Brand and event identity films",
      "Explainers told through signs and objects"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#1D7467",
      "surface": "#269888",
      "primary": "#A8C7B0",
      "secondary": "#F0F1E7",
      "accent": "#85CAD1",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Build the film from three things: a square-grid pattern whose whole rows slide sideways, geometric pictograms of round-capped bars and discs, and very large type sliding up out of masks. A card is one pictogram doing one action, a huge title and a small index; cards group into chapters that each own one hue. It is not an isometric infographic and not a cartoon.",
      "surfaceAndLine": "Everything flat, no outlines, no highlights, no depth, on one square grid about a sixth of the frame height. Build the pattern from cell-sized discs on the grid nodes, a fraction of the cells carrying one piece of generic geometry, and cut any pictogram unreadable at icon size.",
      "colour": "One set of five hues plus a dark neutral, each in five tones, one hue per chapter: background and surface two tones of that hue, primary the pictogram's tone, secondary the sun disc it stands on, accent one warm hue for the index ticks, text a single cream or ink.",
      "typography": "Set the title in a very heavy grotesk, enormous and tightly tracked, with a heavy second line beneath and small meta text in the corners. Add a progress bar of one tick per item, and keep type and pictogram in separate columns.",
      "motion": "Pick one tempo and keep it: every shot starts on a beat, and every release, contact or landing lands on a whole beat. Type enters by mask slide-up on an exponential ease-out, pictograms assemble as bands sliding into register, and a second speed comes from dividing the beat.",
      "transitions": "Snap every transition to the grid: sliding rows, dropping columns, a push, quarter-discs from cell corners, an iris, a tile flip. Keep each a few frames around the cut, and never dissolve.",
      "camera": "Keep the frame locked most of the time and let row shifts and pictogram actions carry the energy. When it moves, move along the grid: a lateral track whipping a screen per beat, or a pull back to a wall of items.",
      "avoid": "A pictogram's environment spreading into the text column kills the card, and cream on a light hue fails to read. The sun disc vanishes on the dark neutral unless you lighten it, and imitating a real event's identity is the biggest trap."
    }
  },
  {
    "id": "flat-space-explainer",
    "name": "Scale Zoom Explainer",
    "nameCn": "扁平尺度漫游",
    "group": "Graphic & Type",
    "logline": "Solid flat shapes on deep night blue, drawn true to scale, as one continuous zoom carries you through orders of magnitude.",
    "suits": [
      "Science explainers",
      "Scale and size",
      "Classroom"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#1D2053",
      "surface": "#292D75",
      "primary": "#5874D3",
      "secondary": "#DEC9A6",
      "accent": "#58C198",
      "text": "#DEC9A6"
    },
    "guide": {
      "essence": "Solid flat shapes on deep night blue, each one colour plus a single shade step, with brightness shown as two hard rings instead of a glow. Everything in a frame shares one scale, a corner instrument reads the field of view, and a guide character whose eye is a zoom lens points where the camera goes. It is not a soft lit render with bloom and depth of field, nor a glowing wireframe interface.",
      "surfaceAndLine": "Build from circles, ellipses, rounded rectangles and smooth curves, with no outlines, gradients, transparency, shadows or grain. Make the shade step by clipping the lighter tone to a copy of the shape shifted toward the upper left, leaving a crescent at the lower right. Keep star dots still.",
      "colour": "Background is deep night blue, surface its next step lighter for halo rings and dim shapes. Primary and secondary are two subject hues with their shade steps, accent is a sun yellow that means look here and is never a background, and text is warm cream with lavender for secondary labels.",
      "typography": "Set a geometric sans: bold titles, semibold labels, small caps tags with wide letter-spacing. Keep one label per screen, on a thin leader.",
      "motion": "Move every frame and interpolate zooms in log space. Give each move anticipation, overshoot and a settle, blending poses by easing rather than switching. Words rise from below their own baseline through a clip and leave backwards; nothing fades.",
      "transitions": "Dive through a ring, a lens or an iris so the next level grows inside it from a point. Never crossfade or cut inside a zoom.",
      "camera": "Keep one camera with parallax layers taking different fractions of the zoom. Push a few percent when something must be read, and pull back from a close-up to place us.",
      "avoid": "Never enlarge a true-scale thing to fit the composition: change level, and mark what is too small with a dot and a label. Avoid pure black, white or grey, per-frame twinkle, and cream text on a light ground."
    }
  },
  {
    "id": "silhouette-rhythm",
    "name": "Silhouette Rhythm",
    "nameCn": "剪影律动",
    "group": "Graphic & Type",
    "logline": "Flat black silhouettes against a sinking sunset, changing pose on every beat, with the water as a second canvas.",
    "suits": [
      "Music videos",
      "Sports and team films",
      "Nature and festival openers"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#D22841",
      "surface": "#DC4C61",
      "primary": "#FCBB89",
      "secondary": "#FBAAAA",
      "accent": "#FEFCE8",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Flat black shapes acting in profile against a saturated sunset, always with light behind them: the sun disc, the lit horizon, the glitter on the water. Poses land on the beat and hold, and on the key beat everything stops except the sky's colour and the sinking sun. It is not shadow puppetry or a sunset photograph: the figures act on a grid.",
      "surfaceAndLine": "Keep each figure one solid shape with nothing inside it, so everything readable lives in the contour. Paint the sky as two vertical ramps blended by one story value, with lit cloud streaks, a sun disc and soft rays occluded by the figures. Reflect the sky in wobbling water, mirror each figure below the waterline, and make droplets bright beads.",
      "colour": "Two values carry every frame, a near-black figure and a bright ground: background is the sky, surface the water, primary the figure's near-black, secondary the warm horizon band, and accent and text the sun's cream. Keep the sky warm only, gold through magenta to violet, since the sinking sun is the clock.",
      "typography": "Set a heavy condensed sans in cream, left-aligned in the lower third over dark water, never centred or inside the sun, landing one word per beat.",
      "motion": "Everything moves every frame. Poses snap in about an eighth of a second with a small overshoot and hold until the next beat. Plant feet in the world, and on the freeze stop figures, droplets and ripples while the sky keeps sinking.",
      "transitions": "A near figure crossing the lens is a black wipe; otherwise match cut on a pose, whip pan, or cut into a freeze. No dissolves; cut on sections, not on every beat.",
      "camera": "Keep the camera level, horizon fixed, no tilt. Use a long lens so the sun fills the frame, track low for a group, and orbit inside a freeze.",
      "avoid": "A black shape over dark water vanishes, so keep it in the glitter column or against the sun. Overlapping figures merge into a blob, so stay in profile."
    }
  },
  {
    "id": "swiss-motion",
    "name": "Swiss Motion Graphics",
    "nameCn": "瑞士动态排版",
    "group": "Graphic & Type",
    "logline": "A modular grid, one typeface, one signal colour, and every move landing exactly on the beat.",
    "suits": [
      "Brand identity",
      "Events",
      "Design education"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#EAE8E5",
      "surface": "#DAD8D1",
      "primary": "#6A1116",
      "secondary": "#968E8C",
      "accent": "#389446",
      "text": "#6A1116"
    },
    "guide": {
      "essence": "Flat graphic design animated on a grid: paper, black type and bars, light greys, one saturated signal colour. Every element snaps to the grid, every move lands on a beat, nothing bounces. The rigour earns one exception, the element that disobeys and so becomes the character. It is not a keynote, and not a lyric video where words fly and spin.",
      "surfaceAndLine": "Twelve columns, generous margins, even gutters, a baseline grid; treat the frame as a spread when a rule on the left needs its result on the right. Choose few, wide modules so elements have mass. Bars are flat rectangles with no gradients, shadows or grain.",
      "colour": "Paper, ink, light greys, one signal colour. Background is the page, surface the brighter paper of an artifact, primary the ink, secondary a light grey that gives depth without a second hue, text the ink again. Only one thing at a time carries the accent, which makes it the protagonist.",
      "typography": "One neo-grotesque family throughout, several weights, flush left and ragged right on a grid line. Captions belong to the composition, never a bar at the bottom.",
      "motion": "Two curves only: a precise ease for snaps, linear for lines being drawn and for the exception. A snap starts one note early and lands on the beat. Entrances are wipes and clip reveals, never fades: words rise out of a clip rectangle, numerals climb a module at a time.",
      "transitions": "Join scenes with a wipe, a knife cut, a hard pan by one column, or a re-flow in which everything rearranges around the change, nearest first. Never dissolve.",
      "camera": "Move the frame only on a beat and only with the precise ease: a locked spread, a hard pan of one column, a push into one module.",
      "avoid": "Many thin columns read as a chart, so use fewer and wider ones. Do not rotate and label at once: rotate, hold, then label. Never add overshoot, spring or bounce."
    }
  },
  {
    "id": "text-flash-cuts",
    "name": "Text Flash Cuts",
    "nameCn": "文字闪切",
    "group": "Graphic & Type",
    "logline": "Full-screen heavy type slammed in for a few frames, symbolic geometry and flat figures, in red, black and paper white.",
    "suits": [
      "Suspense & drama trailers",
      "Title sequences",
      "Manifesto films"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#D2162A",
      "surface": "#E92D41",
      "primary": "#E6B7BC",
      "secondary": "#ECD9CC",
      "accent": "#F7F7EF",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Three layers collide: giant heavy type as picture, architecture reduced to flat symbolic geometry, and figures seen only as silhouettes, flat colour or a frame-filling fragment. The cutting is the animation, with cards of a few frames and nothing static for a second. It is not a lyric video or a horror film; the dread comes from cutting and stillness.",
      "surfaceAndLine": "Draw everything in hard-edged flat polygons with no blur, glow or grain: endless stairs, window grids, a one-point street, no props. Keep figures to thin uniform lines with flat fills and one hard shadow tone, and make a silhouette by filling the same art with one colour. Without still figure art the person supplies or a model makes, keep them as silhouettes and fragments.",
      "colour": "Four values only: crimson red, near-black, paper white and a grey for secondary lines. Background is near-black, surface paper white, primary the red for rails and the hero object, secondary the grey, text whichever value the field is not. Accent is a brief inversion where white becomes black and black becomes red.",
      "typography": "Set a very heavy serif for cards and titles, with glyphs big enough to bleed off the frame. Never centre type on a plain field: corner it, rail it, or let it bleed.",
      "motion": "Cut on a beat grid: flash cards of two to nine frames against architecture shots under two seconds. Slam each card in with a whole-pixel jitter and no motion blur. Move characters by layers and steps, and accelerate by shortening shots.",
      "transitions": "Transitions are cuts, a few frames of red-black inversion, a tunnel rush, or a red slit opening on black. Never dissolve or cut to a black frame.",
      "camera": "Push fast and symmetrically into a corridor or staircase, offset the subject to one edge with half the frame empty, and hold a frame-filling insert.",
      "avoid": "Centred type on a plain field reads as a slide. Inverting colour channels turns the red cyan, so swap red and black instead."
    }
  },
  {
    "id": "archive-lighttable",
    "name": "Archive Light Table",
    "nameCn": "档案看片台",
    "group": "Instruments & Evidence",
    "logline": "Real archive objects on a glowing light table, read through a loupe, with catalogue numbers pinned to each one.",
    "suits": [
      "Brand history",
      "Archive stories",
      "Museums"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "illustration",
      "footage"
    ],
    "palette": {
      "background": "#B5B4B0",
      "surface": "#A4A29D",
      "primary": "#2F2E2C",
      "secondary": "#676663",
      "accent": "#276859",
      "text": "#2A2927"
    },
    "guide": {
      "essence": "This style needs the person's own scans: archive negatives, letters and clippings on a backlit table, a magnifier landing on one, the object changing state inside the lens. Keep it clean, modern and quiet, never sepia nostalgia and never a chart film. Where no scan exists, draw the nearest plain document in vectors.",
      "surfaceAndLine": "Draw the ground as one near-white, slightly cool sheet of light, with a dark desk beyond it. Lay objects flat at true proportions, torn corners and folds kept, and mark them only with hairlines, rings and leader lines over faint grain.",
      "colour": "Let the archive's own greys and paper tones hold the frame. Background is the lit table, surface the desk and caption plates, text near-black ink, primary and secondary neutral for rules and labels; spend the accent only on marks, readings and the verdict.",
      "typography": "Set identifiers and readings in a monospace and labels in a plain sans, letting one reading run large. Attach every label to its object with a dot, a leader, then the words.",
      "motion": "Glide across the table, slow, drop the magnifier with a fast ease-out, then push in. Draw lines on in half a second and count numbers up to the voice; the objects and the table themselves never move.",
      "transitions": "Join scenes with the magnifier: land, push, rise, lift, then glide to the next object. Match on a round shape, and never cut to black.",
      "camera": "Use three moves: the glide, the push into the lens, and the pull back to the whole table as an index. Let the subject fill a third of the frame height while it is read.",
      "avoid": "Do not over-magnify a weak scan, and do not sweep over empty table. Do not let a label leave frame unread, and never pass a generated image off as a record."
    }
  },
  {
    "id": "briefing-board",
    "name": "Engineering Briefing Board",
    "nameCn": "工程简报板",
    "group": "Instruments & Evidence",
    "logline": "One enamel briefing wall where marker ink, pinned pictures and a stamped verdict test options against a hard limit.",
    "suits": [
      "Engineering",
      "Option comparisons",
      "Briefings"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#EEEAE0",
      "surface": "#E1DBC9",
      "primary": "#87817B",
      "secondary": "#67655F",
      "accent": "#38947C",
      "text": "#4C4B46"
    },
    "guide": {
      "essence": "One enamel briefing wall in a room: marker ink with three fixed meanings, pinned pictures of real things, tags, magnets and a stamped verdict. Every shot is a crop of that wall, seen whole only in the last pull-back. Not a flat page, and not a keynote with headers and bullets.",
      "surfaceAndLine": "Draw the ground as wiped enamel with window falloff, ghost strokes, a frame and a tray. Ink is one thick marker weight, written glyph by glyph with a slight tilt, and erasing leaves a faint ghost. The objects examined need the person's own photographs, pinned proud of the wall with one soft shadow; with none, draw the thing in marker instead.",
      "colour": "Colour is a code. Background is the enamel, surface the warm wall and neutral props, primary the graphite ink of names and facts, secondary a blue only for measurement, accent a red only for the decision, text the same graphite. Supplied pictures carry the only full colour.",
      "typography": "One marker face, large: board words near a tenth of frame height, a verdict three times that. Tags hold one to three words, and sentences stay with the narrator.",
      "motion": "Ink draws at the speed of a hand, and a dimension line lands with a tap. Cards drop in from the viewer's side and settle, magnets clack on, and something lands or swings every beat or two. Move the camera in long eased arcs, and never fade anything in.",
      "transitions": "Continue the camera along a line or a leader instead of cutting. Hold each item against its limit for two and a half seconds before the verdict lands.",
      "camera": "Frame off-centre, cropped and close, every shot a crop of the finished wall. Keep one zone unseen until the long pull-back.",
      "avoid": "Text glimpsed in passing cannot be read, so put words where the camera rests. Show each object whole against its limit, not only in close-up. Mismatched or over-enlarged pictures break the wall apart, and red must never decorate."
    }
  },
  {
    "id": "lidar-survey",
    "name": "LiDAR Survey",
    "nameCn": "点云测绘",
    "group": "Instruments & Evidence",
    "logline": "A measured point cloud of a real place in the dark, condensed into lit ground by a passing front, then measured in hairlines.",
    "suits": [
      "Heritage",
      "Environment",
      "Site surveys"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#1A2220",
      "surface": "#2F3B38",
      "primary": "#96A69D",
      "secondary": "#58675F",
      "accent": "#8759C0",
      "text": "#A1B0A7"
    },
    "guide": {
      "essence": "Float a measured cloud of survey points in near-black space and fly through it rather than look at it. A front passes through, the points condense behind it into a solid raking-lit surface, and that surface is then measured with hairline instruments, one reading at a time. It stands on real data, so ask for the person's own scan, and say so when a cloud is built from a known terrain instead.",
      "surfaceAndLine": "Points are small soft discs sized in world units, coloured by height above ground or by class, with fog thinning the far cloud. One shared front rules both layers: points ahead of it brighten, a seam glows behind it, and a coarse lit surface fills in.",
      "colour": "Near-black background with a cold tint, never pure black. Primary and secondary are the two ends of one desaturated point ramp, surface the warm neutral of the lit ground, text the cool near-white of the front, and accent an amber for what was found and measured.",
      "typography": "Set readings very large in light condensed numerals in the right third, beside what they measure, with a small line naming the source. Keep instruments in one corner in a monospaced face, and set nothing small.",
      "motion": "Twenty-four frames a second, and the camera never stops. Ease the front, slowest where the subject is, step a cutting plane on the beat, and bring points in behind a front or by height, never fading in across the frame.",
      "transitions": "Join scenes with fronts and planes, not cuts: the scan line or the condensing surface carries you from one state of the place to the next.",
      "camera": "Open locked and straight down, then crane down and tilt to oblique to enter the data. Go low and close for volume, orbit slowly while a plane works, and rise to reveal the scale of what was found.",
      "avoid": "A dense cloud seen from far away reads as a flat carpet, so go close and low. Never displace points to make a shape, say when a feature is traced rather than measured, and keep the survey window off houses and yards."
    }
  },
  {
    "id": "dark-documentary",
    "name": "Radar Sweep Documentary",
    "nameCn": "雷达扫描纪录片",
    "group": "Instruments & Evidence",
    "logline": "Black until a sweep of light passes: what it touches exists, then settles into contour lines and rings that slowly fade.",
    "suits": [
      "History of science and engineering",
      "Archaeology, sites and reconstructions",
      "Astronomy, deep space and survey"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#040506",
      "surface": "#141A24",
      "primary": "#C0597E",
      "secondary": "#80C059",
      "accent": "#5982C0",
      "text": "#95989F"
    },
    "guide": {
      "essence": "Nothing is lit by ambient light: a plane of light sweeps across terrain and machines, and a thing exists only once the sweep reaches it. A bright front edge, a short glow, then echoes that linger and decay; black means not yet seen, not shadow. It is not measured scan data, and not a science-fiction interface.",
      "surfaceAndLine": "Surfaces are almost black and the sweep is their only light. Behind the front, resolve shape into line: contour lines, rings around the subject, a survey grid, structure edges, wireframe after-images trailing whatever moves. Give the hero object a thin cold rim so it never sinks into the ground.",
      "colour": "Make the background black, the surface the near-black ground, the primary a cold blue-white for echo lines and rings, the text a grey-white and the secondary a dimmer step for minor labels. Spend the accent, one warm tone, on the target or the signal alone, once per frame.",
      "typography": "Set titles thin, sentence case, never centred, and readings in small tracked capitals. Put each label beside its object on a hairline leader.",
      "motion": "Let the sweep surge on the beat over a steady drift so it never stops dead; its speed is the film's pulse. Echoes decay smoothly, nothing blinks, machines leave a wireframe trail, and stars never move.",
      "transitions": "Join scenes with a second sweep that rewrites the scene in place, or a bright edge wiping across with the next view behind it. Otherwise cut hard on an impact; never cross-dissolve.",
      "camera": "Move slowly, holding orientation: a long dolly across the landscape, a low push onto a machine, a slow orbit when the angle is the point. Keep the horizon and the object's base in frame.",
      "avoid": "Never leave a daytime scene as black as night: lift it to a lit grey and keep the cold rim. Do not let labels sink into the dark, fade the sweep front near the lens, and never label an invented number."
    }
  },
  {
    "id": "satellite-briefing",
    "name": "Satellite Briefing",
    "nameCn": "卫星简报",
    "group": "Instruments & Evidence",
    "logline": "Real satellite imagery graded to an analyst's grey, with thin white measurement lines on the ground and one finding per screen.",
    "suits": [
      "Climate",
      "News explainers",
      "Geography"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "illustration",
      "remotion-2d",
      "footage"
    ],
    "palette": {
      "background": "#020304",
      "surface": "#111D23",
      "primary": "#655A49",
      "secondary": "#59C094",
      "accent": "#9259C0",
      "text": "#A19585"
    },
    "guide": {
      "essence": "The ground is a photograph, so this style needs the person's own licence-clean satellite or aerial pictures of the real place. Two layers carry two truths: the imagery is what the satellite saw, the thin white hairlines what the analyst measured. Scale is the camera, in one zoom from orbit to the ground, with one finding on screen at a time. Not a chart on paper, and not an invented science-fiction interface.",
      "surfaceAndLine": "Stack the supplied pictures as plates nested by resolution and feathered at their edges, so finer ones dissolve in as the camera descends. Grade the analysis layer to grey, with a shoulder that keeps snow and cloud below white, because white belongs to the marks. Draw marks sparingly and anchored to real ground positions: haloed hairlines, dashes for claims, brackets, ticks and leaders. Keep only the instruments and the caption strip in screen space.",
      "colour": "Background and surface are the grey ground, from near-black to a light silver, and primary is the white of the measurement lines, which means measured and nothing else. Give the warm accent to the single reading on screen, and keep secondary for the claim the imagery tests, a flat cartographic hue never used on anything measured. Let true colour return only at orbit and where the story turns.",
      "typography": "Set the reading in a light condensed grotesk, very large, with instruments and dates in a small monospace. Attach labels to the ground with a leader, and put the reading beside what it measures.",
      "motion": "Never stop the camera: interpolate distance in log space, ease each segment and keep a slow creep on holds. Make every mark arrive by being made, a line growing, an outline printing behind a scan, a counter rolling up and landing with a small pop. Change dates with a soft scan front crossing the frame, never a dissolve, and never move the ground under its annotations.",
      "transitions": "Join scenes by swapping plates behind a scan, by switching a map layer off, by zooming through the plates, or by a whip pan at the same altitude. Never crossfade between unrelated places, and never cut inside a zoom.",
      "camera": "Open on an oblique orbit, dive with a tilt to straight down to check a claim, hold a locked overhead frame while time runs, track along a line to travel it, and climb back to orbit for the consequence.",
      "avoid": "Never fill a gap with a drawn picture presented as evidence, and never mix dates in one view without saying so. Do not use false-colour ramps, and do not let grey go to mush at close range. State how each number was measured and when."
    }
  },
  {
    "id": "security-xray",
    "name": "Security X-ray",
    "nameCn": "安检 X 光",
    "group": "Instruments & Evidence",
    "logline": "Everything is seen through a baggage scanner: objects appear only as their X-ray image, coloured by what they are made of.",
    "suits": [
      "Airport and customs screening",
      "Parcel and cargo inspection",
      "Product internals"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#050A14",
      "surface": "#0F1D38",
      "primary": "#885D26",
      "secondary": "#4B6976",
      "accent": "#9CA4A8",
      "text": "#9CA4A8"
    },
    "guide": {
      "essence": "Nothing is shown as a solid object, only as its transmission image: brightness is how much matter the rays crossed, colour is which material. The colour code is the language. A plain console frames it, and any voice is the operator's. It is not a glowing science-fiction interface and not an exploded teardown.",
      "surfaceAndLine": "Draw each pixel as path length through matter, so overlaps shift the colour, walls glow at their edges and thick dense metal goes dark. Every solid must be closed, or a gap shows as a fleck. Add edge enhancement, a fine detector grain and scanlines.",
      "colour": "Four material colours are reserved for matter and never decoration: orange organic, green mixed, blue metal, black where nothing got through. Background is near-black navy, surface the lighter navy of the empty belt, primary and secondary the organic and metal hues, text near-white. Accent is the operator's state colour.",
      "typography": "Two voices, never mixed. The machine speaks in monospace capitals, English only: legend, status word, clock, counter. The operator's labels, rules and verdicts are larger and bolder beside the image with a leader line.",
      "motion": "The belt runs at constant speed and decelerates with a small settle. Operator actions are fast and exact: a box dragged open in a quarter-second, an eased zoom, a measuring line that ticks. Chrome, legend and view frames never move.",
      "transitions": "Every change comes from the machine: the new picture arrives behind a thin scan line moving the belt's way, the old one held on the other side. Filters and rescans are wipes of the same kind.",
      "camera": "Two cameras: one outside over the booth and monitor, one inside the image, zooming or orbiting slowly. A judged subject fills a third of the view, and wide to close is a push, not a cut.",
      "avoid": "Give every prop the right material class; a black area must be genuinely thick and dense. Keep four to eight readable objects, or the image turns to mud."
    }
  },
  {
    "id": "thermal-camera",
    "name": "Thermal Camera",
    "nameCn": "热成像",
    "group": "Instruments & Evidence",
    "logline": "Everything seen through a thermal camera, where brightness is temperature and the instrument's own meters read the picture.",
    "suits": [
      "Building and energy inspection",
      "Wildlife at night",
      "Machines and electrics"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#0B0A0F",
      "surface": "#1F1C2B",
      "primary": "#A71F9F",
      "secondary": "#AC7F60",
      "accent": "#785653",
      "text": "#BA957B"
    },
    "guide": {
      "essence": "The picture is temperature: every pixel is a value mapped through one palette, and brighter always means warmer. Build the place in three dimensions, with an ordinary picture that holds up on its own. Nothing is coloured for drama, and the meters belong to the camera, not to a slide.",
      "surfaceAndLine": "It must look like a sensor: a coarse grid blown up to the frame, optical softness, faint noise, column stripes. Give surfaces temperatures from how heat flows, with bodies and engines as local sources. Let reflection decide what the camera reads, so glass and bare metal look cold.",
      "colour": "Background is the coldest end, near-black, surface the indigo of cool ground, secondary the magenta of mid warmth, primary the orange and yellow of warm surfaces, text white with a dark halo. Accent is one saturated colour kept for meaning alone, an isotherm meaning only above the threshold. An ordinary picture keeps its natural colour.",
      "typography": "Set readings, scale ends and the time stamp in the monospace. A value sits beside its crosshair, never as a centred caption.",
      "motion": "Noise is new every frame while readouts refresh a few times a second. Heat behaves as heat does: plumes waver, breath flickers, cooling is slow. A scan line crosses at a steady mechanical pace, and the scale bar never moves.",
      "transitions": "Every join is something the instrument does: a scan line, a travelling split, a change of level and span. Cut on a beat if you must, but never cross-dissolve between picture and heat.",
      "camera": "Lock or push slowly while a scan crosses, or hold a fixed split and truck past, so the world slides from heat into plain sight. Push onto one reading, and lock a twin frame on the same scale to judge.",
      "avoid": "Infrared does not see through glass, so never show a warm interior through a window. Shiny metal shows what it reflects, so measure on matte surfaces. Comparisons on different scales mean nothing, and too clean an image reads as computer graphics."
    }
  },
  {
    "id": "microscope",
    "name": "Under the Microscope",
    "nameCn": "显微镜下",
    "group": "Instruments & Evidence",
    "logline": "One continuous dive from a glass slide to a single cell, with every scale bar and reading measured off the image itself.",
    "suits": [
      "Biomedicine",
      "Materials science",
      "Skincare science"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "illustration",
      "remotion-2d",
      "footage"
    ],
    "palette": {
      "background": "#F3F0EB",
      "surface": "#E6E0D5",
      "primary": "#7E5F71",
      "secondary": "#979194",
      "accent": "#679438",
      "text": "#594555"
    },
    "guide": {
      "essence": "The specimen is a real photograph, so this style needs the person's own micrographs or licence-clean scans, and nothing on it is drawn. Scale is the camera: one logarithmic dive from the slide in the hand to a single structure, the scale bar shortening and the magnification stepping. Every number is measured off the image, and the screen says how. Do not grade the stain away, and add no glowing wireframes.",
      "surfaceAndLine": "Stack the supplied pictures as plates in one frame, always drawing the finest that is not being enlarged and blending the next in as the camera descends, so no seam shows. Everything code draws is the instrument layer: haloed hairlines, ticked arcs, dimension lines, counted pixels revealed behind a scanning front. Set readings, instruments and captions on dark frosted panels, and rest the slide on a graphite bench.",
      "colour": "Background is the bench, surface the warm paper white of the glass and the frosted panels, text near-black on glass or warm white on a panel. Primary and secondary are the specimen's own stain colours, which are evidence and keep their true hue. Give the accent one cool colour away from the stain, for the measured reading alone.",
      "typography": "Set readings in a light condensed grotesk, large, with instruments and raw counts in a small monospace. Keep one reading per screen, in a panel beside what it measures and joined by a leader.",
      "motion": "Interpolate the camera's zoom, roll and shift in log space, so every push is a true dive toward one point. Breathe the focus at each change of magnification and sweep a tilted sharp front across the frame on landing. Make every mark arrive by being made, a circle drawn as an arc, a reading rolling up and landing with a small spring.",
      "transitions": "Join scenes by changing scale, by trucking sideways at one magnification, or by a breath of focus. Never cut or crossfade between two specimens; keep one continuous image set and move through it.",
      "camera": "Dive, hold locked on the evidence while it is measured, truck to a second region at the same magnification for a counter-example, then pull back to frame both marks for the verdict.",
      "avoid": "Never let two different samples zoom into one another, and never stand a drawn picture in for a specimen. Do not push past the real resolution of the image, where it turns to mush. Describe what was measured rather than diagnosing anything."
    }
  },
  {
    "id": "circuit-board",
    "name": "Circuit Board",
    "nameCn": "电路板",
    "group": "Light & Lines",
    "logline": "The subject becomes a circuit board seen from straight above, where light running along copper traces is the explanation.",
    "suits": [
      "Energy",
      "Supply chains",
      "Devices"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#316D4F",
      "surface": "#408D66",
      "primary": "#69CB9B",
      "secondary": "#BCD4BF",
      "accent": "#B7BAAC",
      "text": "#F7F7F7"
    },
    "guide": {
      "essence": "Draw the subject as a circuit board seen straight down: copper under green mask, traces at 0, 45 and 90 degrees, gold pads, white monoline lettering. Whatever flows is light on the copper, and the way that light moves is the explanation. Nothing is in perspective; this is not a blueprint and not a glass interface with floating panels.",
      "surfaceAndLine": "Pour copper over dark laminate and punch every channel out of the metal, each copper edge keeping a lighter rim and each trace a bare channel either side. Fill empty copper with stitching vias, fences and mask mottling, never with invented routing.",
      "colour": "Green is the ground and never changes: background laminate, surface the pour, a lighter value on rims and traces, one off-white for all lettering. Light is the only saturated colour, primary amber for current, secondary silver-cyan for a second flow, accent red for a single fault.",
      "typography": "Set labels in capitals as if routed like traces, plotted where they belong on the board. Print only the key words and numbers the narrator says, held fully in frame long enough to read.",
      "motion": "The board never moves; only the camera and the light. Rocking dashes mean alternating current, a stream behind a travelling head means one-way flow, parallel streamlines mean water or goods. Pads flash on arrival, copper never pops in, and lettering only ever plots.",
      "transitions": "Carry motion into motion: ride a pulse onward, whip along a trace, or plunge through a hole into a smaller world. No fades and no wipes.",
      "camera": "Keep the camera straight down, riding the light or rising until both ends are in frame. Show the board's edge only when the whole board is the subject.",
      "avoid": "Flat mid-green reads as an empty slide, so give it real board texture, and never cross two traces on one layer. Cap the glow so a lit trace never becomes a white bar."
    }
  },
  {
    "id": "firefly-pointillism",
    "name": "Firefly Pointillism",
    "nameCn": "萤火光点",
    "group": "Light & Lines",
    "logline": "Soft points of light on black that scatter and gather to become people, grass, rain and words; nothing else draws the picture.",
    "suits": [
      "Picture-book stories",
      "Many becoming one",
      "Night and nature lyric"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#070808",
      "surface": "#1B2221",
      "primary": "#9D9782",
      "secondary": "#666754",
      "accent": "#59BCC0",
      "text": "#A19C88"
    },
    "guide": {
      "essence": "Draw everything from one pool of soft light points on black, mostly dark; characters, grass, moon, rain and titles are all the same point, differing only in colour, density and focus. Points are never destroyed but scatter and gather elsewhere as something new, and this is no hologram look and no particle logo reel.",
      "surfaceAndLine": "All light comes from the points, so add no sky gradient, ambient wash or solid fill. Depth is size and blur: sharp small points are in focus, faint large discs are not. Build a figure as a dotted silhouette, dense on the outline and sparse inside.",
      "colour": "Background is black, surface the barely lit depth behind. Primary is the lead and secondary the companion, never swapped, because colour tells us who is who. Accent is the fireflies and lamps, text pale cream, cold colour rare.",
      "typography": "Build titles from the same points on a jittered grid, dense enough to read, then freeze them. Place them in empty dark, aligned to one side, never over a figure.",
      "motion": "Move on every frame, never stepped, and curve every path with a little rotation or scatter. Let brightness breathe constantly, with a few points much brighter than the rest. Work in three speeds: fast scatters, medium at one pose change per beat, and still, where only brightness moves.",
      "transitions": "Never cut: a stream pours in, a swirl gathers the new form, a gust blows the scene away. It re-forms elsewhere from the same points, so every change stays inside the medium.",
      "camera": "Move a flat camera with parallax by depth: push slowly for closeness, track sideways for travel. Lock off wide for quiet, and pull focus from blur to sharp to make something real.",
      "avoid": "Do not let blur and lamps add up into a haze; the black must stay black, and distant points on one height read as a lit wall. At a hero moment move the pose rather than scattering the figure."
    }
  },
  {
    "id": "flow-field",
    "name": "Flow-field Wind Lines",
    "nameCn": "流场风线",
    "group": "Light & Lines",
    "logline": "An invisible flow drawn as thousands of thin ink streamlines engraved on warm paper, coloured by how strong it is.",
    "suits": [
      "Storms, monsoons and other weather",
      "Ocean currents and river floods",
      "Any flow measured against a threshold"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "r3f",
      "manim"
    ],
    "palette": {
      "background": "#DCCBAE",
      "surface": "#D1BC95",
      "primary": "#826F55",
      "secondary": "#328562",
      "accent": "#703B9B",
      "text": "#3E3528"
    },
    "guide": {
      "essence": "Make an invisible flow visible as thousands of thin ink lines that never cross, with tapered strokes running along them faster where the flow is stronger. Compute them from data or a model, so the pattern is the information: a vortex, a jet, a wake. Not a particle effect, and not a weather app with a rainbow ramp.",
      "surfaceAndLine": "Warm paper is the ground, and the world beneath the lines is printed on it, with a double coastline and dotted contours. Keep the lines evenly spaced, fading at both ends and in calm cores. Let coasts, relief and objects push them aside, because where lines bend is where the story is.",
      "colour": "Background is warm paper, surface the umber land wash, text the blue-black ink. Primary, secondary and accent are one warm ramp stepped at thresholds that mean something: slate and umber, then ochre and orange, with vermilion kept for the extreme band and the single verdict. Never glow, and never coloured paper.",
      "typography": "Print place names on the ground itself, italic and letter-spaced, hang readings on short leaders, and put legends in printed cartouches. Give text over busy lines a paper halo.",
      "motion": "Lines never pop, flicker or reorder: field, fades and camera all change continuously. Run the strokes fast enough to read as flow but under their own length per frame. During a hold keep a slow creep and keep the strokes running, while the printed ground never moves.",
      "transitions": "Join scenes with camera moves only, blending one shot's path into the next. No cuts to black, no dissolves between places, no page turns.",
      "camera": "Travel over the printed world: a high oblique push, an orbit round a centre as it organises, a dive to a grazing pass. Keep rotations slow, and lock overhead when something is read.",
      "avoid": "Fix the line seeds in the world and vary only weights and fades, or it flickers. Convergent flows pile lines into black knots: shorten them and fade them. A field placed by eye reads as decoration."
    }
  },
  {
    "id": "neon-tubes",
    "name": "Neon Tubes",
    "nameCn": "霓虹灯管",
    "group": "Light & Lines",
    "logline": "Bent glass tubes on painted boards strike over a rainy night street, doubling in every puddle, with figures that switch pose.",
    "suits": [
      "Shop openings and mascot stories",
      "Nightlife and city-pop music videos",
      "City and festival night idents"
    ],
    "look": "clean",
    "fontFamily": "Arial",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#1F2626",
      "surface": "#343F3F",
      "primary": "#4F787F",
      "secondary": "#A1BCB3",
      "accent": "#9E59C0",
      "text": "#A1BCB3"
    },
    "guide": {
      "essence": "Build a rainy night street out of neon signs: bent glass tubes on painted boards, striking with a flicker, tinting the walls and doubling in every puddle. A lit tube is a cylinder, not a line, and an unlit one is still clear or milky glass. Figures are tubes too, one outline tube per pose, switching on the beat rather than tweening.",
      "surfaceAndLine": "Draw each tube from a centreline with filleted corners, painted double-backs joining the strokes and a blacked-out electrode at each end. Render the cross-section as glass, a saturated gas column in the bore, a thin wall, a highlight along the top and a halo spilling onto what is behind.",
      "colour": "The ground is dark and neutral, and every hue comes from the tubes: background the night facade, surface the deep desaturated boards, text the pale core of a lit tube, primary the hero's hue and secondary whoever it meets, cool against warm. Accent is the sign the scene turns on.",
      "typography": "Every word the viewer reads is bent glass on a sign, monoline capitals set large. Use printed type only where the world has paint or paper, and let a sign settle after its strike before it chases.",
      "motion": "Thirty frames a second, every switch on the music grid. Strike a tube as a full flash, dark, a dimmer flash, then a ramp to full; switch figures pose to pose with no in-betweens, and fail a tube by flicker, a gap and a pale column.",
      "transitions": "Cut on beats and match cut on shapes of the same size, a round clock to a round eye. Keep screen direction as story, one way out and the other way home.",
      "camera": "Face signs straight on so verticals stay vertical, and set a macro's eye at the subject's height. Whip along the facade to show what a character wants, crane down to puddle level for urgency, and close on the whole street.",
      "avoid": "Flat glowing strokes look like vector art, so always render the cross-section and the board behind. Only the red-orange and the blue may be clear glass, and never tween or morph a figure or let afterglow double it."
    }
  },
  {
    "id": "oscilloscope-math",
    "name": "Oscilloscope Math",
    "nameCn": "示波器数学",
    "group": "Light & Lines",
    "logline": "Mathematics drawn by a glowing beam on a dark phosphor screen, with a graticule, live readouts and a camera inside the maths.",
    "suits": [
      "Maths and physics lessons",
      "Signals and electronics",
      "Science explainers"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "manim",
      "remotion-2d"
    ],
    "palette": {
      "background": "#020D04",
      "surface": "#0A3311",
      "primary": "#2D6B44",
      "secondary": "#6AA986",
      "accent": "#8459C0",
      "text": "#6AA986"
    },
    "guide": {
      "essence": "Thin glowing lines on near-black draw real mathematics, and every number comes from the values that draw the picture. The screen is glass in front of a world larger than the frame, and the camera moves through it. Not a sci-fi hologram, and not a terminal with scanlines.",
      "surfaceAndLine": "Everything is emitted light: a sharp core of constant pixel width, a soft bloom, a white-hot centre where the beam is new. Lay a dotted graticule under it with a solid centre axis, refining as the camera zooms. Keep the ground near-black with a vignette, and draw afterglow as a few fading ghosts.",
      "colour": "Background is the near-black screen, surface its faint ambient glow, primary the beam green of anything the signal draws, text a paler green, secondary a white-hot core where something is made. Accent is amber, used only for measurement and never for the signal itself.",
      "typography": "Set readouts and labels in the monospace, small and live, with the equals signs in a column. Put the formula top left and light its glyphs one by one with the beam, never fading them in.",
      "motion": "Rotation is uniform and real, because the frequencies are the mathematics. A new element grows from nothing where it attaches, flashing white as it arrives. Add things in accelerating order, and show live values at a precision that holds still.",
      "transitions": "Transitions come from the instrument: letters morphing into the next subject, a freeze followed by a dive, a picture collapsing to a dot. Match-cut between two curves of the same shape to say that one is the other.",
      "camera": "The camera lives in the world with a centre and a logarithmic zoom, while line widths never scale. Fly to a point so it stays put while zooming, then pull back over the whole curve.",
      "avoid": "Never type a number the picture does not produce. Keep glow on the beams and off the type. Sample curves densely enough that a thin spike survives, and keep a value's last digit still."
    }
  },
  {
    "id": "assembly-line-diagram",
    "name": "Assembly-Line Diagram",
    "nameCn": "流水线图解",
    "group": "Line Diagrams",
    "logline": "A process drawn as a factory cut open in flat elevation: numbered stations in a silhouette, coloured pipes carrying the goods.",
    "suits": [
      "How a process works",
      "Biology and medicine",
      "Supply chains and pipelines"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#E7DFD3",
      "surface": "#DACFBC",
      "primary": "#A47337",
      "secondary": "#26314B",
      "accent": "#696E6F",
      "text": "#26314B"
    },
    "guide": {
      "essence": "Explain a process as a factory cut open in flat elevation: a silhouette sliced into rooms, each room a station with a machine, a numbered plaque and tiny faceless workers, with one piece of cargo riding the line in order. It is never isometric, never 3D and never a slide deck.",
      "surfaceAndLine": "Flat vector shapes, clean outlines, round caps, no gradients. Set rooms in a dark silhouette behind a thick body wall, keeping dark ground between them and the outer wall. Build pipes as ink edge, colour, then a highlight stripe, each shape with one flat offset shadow.",
      "colour": "Colour is the legend: one hue per output, held on its pipe, its parts and its tag all film. Background is the paper outside the silhouette, surface the pale walls and cream plaques, primary the deep indigo ground inside the cut, text the near-black ink. Secondary and accent are the outputs.",
      "typography": "Set plaques, tags and the title in heavy condensed capitals, two to four words each. Hang the title on an object in the picture, never centred. Keep to about seven pieces of text a frame.",
      "motion": "Keep the belt at constant speed and ease cargo into each station. A station starts as the cargo lands: the machine runs, the worker repeats one action, the number circle fills and pops. Spin clock hands to compress time, never a card saying later.",
      "transitions": "Join scenes inside the drawing: continue with the cargo, wipe the frame with floor slabs, match cut on the same cargo, or follow one colour out of a sorting floor.",
      "camera": "Stay in flat elevation: pan, tilt, push and pull in the plane of the drawing, never into perspective. Thin the line weight as you pull back, and drop small workers and small text below a set scale.",
      "avoid": "A station walk with no hook is a flowchart, so give it a reversal and a payoff. Watch text creep. Rooms filling the cut edge to edge kill the silhouette. Without camera-dependent line weight the pull-back becomes a grey mesh."
    }
  },
  {
    "id": "blueprint",
    "name": "Blueprint",
    "nameCn": "工程蓝图",
    "group": "Line Diagrams",
    "logline": "White technical line work drawn onto one sheet of blue drafting paper, built in drafting order, with annotations that move.",
    "suits": [
      "Engineering",
      "Hardware launches",
      "Tech explainers"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#1E3D78",
      "surface": "#27509D",
      "primary": "#768AB0",
      "secondary": "#C36085",
      "accent": "#81C059",
      "text": "#CFD6E2"
    },
    "guide": {
      "essence": "Build everything on one sheet of blue drafting paper: white line work, dimensions, balloons, a title block, a notes column. The drawing stays exact; the notes carry the warmth. Keep it flat line language, never a shaded render and never a glowing wireframe.",
      "surfaceAndLine": "Draw an even blue field with faint unevenness, and put everything on it in pale near-white strokes. Use four line weights only and scale them with zoom, so close-ups do not fatten and wide shots do not vanish. Fill solids with the paper colour before stroking their outline, and hatch sections instead of shading them.",
      "colour": "Background is the blue sheet, surface a second blue for stains, folds and the table. Primary and secondary are the two weights of white line, and text is that same white. Spend the accent once only, as a stamped verdict in red or green.",
      "typography": "Letter everything in one technical face, in caps, with a short leader tick to whatever it names. Put words in the empty parts of the sheet, never along the bottom edge.",
      "motion": "Draw lines on along their length with a bright nib at the head, each layer starting on a beat. Follow drafting order: centre lines, outlines, detail, hatching, dimensions, labels. Step mechanisms one notch per beat and explode parts in sequence; the sheet itself never moves.",
      "transitions": "Hold one continuous move inside a section and cut hard on the beat between sections. Pass on by striking out the figure number and lettering a new one, and never dissolve.",
      "camera": "Keep the frame close, medium on the thing being drawn with empty sheet beside it. Track along a path of force, push in on a mechanism, lock off for a decision.",
      "avoid": "Do not shade into volume or add gradients, glows or perspective, and do not leave line weights fixed while the frame zooms. Do not crowd the sheet with more words than a note column holds."
    }
  },
  {
    "id": "precise-mechanism",
    "name": "Color-Coded Mechanism",
    "nameCn": "分色机械图解",
    "group": "Line Diagrams",
    "logline": "A real mechanism in 3D coloured like an anatomy plate: one flat colour per system, cut open, exploded and followed.",
    "suits": [
      "How machines work",
      "Product and engineering explainers",
      "Science teaching"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#F3F0E9",
      "surface": "#E6E0D2",
      "primary": "#A78228",
      "secondary": "#7A9292",
      "accent": "#9A3B9B",
      "text": "#425050"
    },
    "guide": {
      "essence": "A working mechanism in three dimensions, coloured like an anatomy plate: a pale ground, one flat colour per subsystem, everything else a light neutral. The machine is true, and the camera opens it with section cuts, exploded layers and a path along the force. It is not product photography or a shiny render: no reflections or transparency.",
      "surfaceAndLine": "Build geometry like an engineer: real tooth counts, extruded profiles, plain cylinders, no bevels. Shade each part in two or three flat tones with no shadows between parts, and ring it in a darker shade of its own colour, never black. Hatch a cut face at forty-five degrees in world units.",
      "colour": "Background is a flat warm off-white, surface one light neutral for housings and explained parts. Primary, secondary and accent hold fixed roles: warm yellow for the energy source, grey-green for transmission, grey-violet for control, and one red-orange for the part being explained; text is near-black ink.",
      "typography": "Set titles and labels in a neutral grotesk and readings in caps mono. Keep three levels only: the part being explained, what was explained in mid grey, and a small figure line on a leader.",
      "motion": "Drive everything from one clock whose speed runs from real time to deep slow motion and a stop, never jumping. Keep ratios exact through tooth counts. Things appear by taking colour from where energy enters them, by being cut, lifted or drawn on, never by fading in.",
      "transitions": "Make the join inside the object: a cut opening, a lid lifting, layers exploding, or a match cut on a mechanical event, never a dissolve or a page turn.",
      "camera": "Pull back fast from a detail to open, crane down through a cut, track low to follow the force, and lock overhead when a ratio must be read.",
      "avoid": "Colour by system, never by part, or the machine turns into a rainbow. Never spin fine teeth fast; slow the time and say so. Don't lift a housing through the parts it encloses."
    }
  },
  {
    "id": "teardown",
    "name": "Exploded Teardown",
    "nameCn": "产品拆解",
    "group": "Line Diagrams",
    "logline": "A real product lit like a packshot comes apart layer by layer, every part named with numbers from its own files.",
    "suits": [
      "Hardware launches",
      "Product pages",
      "Spec explainers"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#09090B",
      "surface": "#1C1F25",
      "primary": "#B7B1AC",
      "secondary": "#7B7D82",
      "accent": "#616160",
      "text": "#B7B1AC"
    },
    "guide": {
      "essence": "A real object, exact to its own engineering files, lit like a packshot and taken apart in front of the camera. Layers float on one axis with even readable gaps, then close again into one thing. It needs the person's own drawings, board layouts and spec sheets; with only published dimensions, say on screen that it is a model.",
      "surfaceAndLine": "Render physically, with occlusion, a blur that grows as the camera closes in, and bloom only on real emitters. Give each material its character: plastic sheen, board traces standing proud, matte rubber. Light with a warm key from above and a cool rim behind, on a dark sweep where the floor is only a shadow.",
      "colour": "The product brings its own colours and stays the brightest thing in a neutral dark frame. Background is the graphite sweep, surface the dark plate under a number, primary and secondary the product's body colours, text one warm white at two strengths. Reserve the accent for measured things: dimension lines, label indices, one detail on the product.",
      "typography": "Set names in a clean sans and specs in tabular digits, so they read as measurement. Fix the label: a two-digit index in the accent, the name, one spec line, units written. Keep numbers on the object, on a thin leader from a dot on the part.",
      "motion": "Separate with a smooth start, a fast middle and a long settle, layers leaving from the top. Fan repeated parts out in a wave from one corner, then close from the bottom up and quicker. Draw each label in with an anchor dot and a growing leader.",
      "transitions": "The camera move through the object is the transition: rise through the stack, or dive between two lifted layers. Never cut to black, slide a scene in, or split the screen.",
      "camera": "Keep the camera travelling in one or a few continuous moves, orbiting outside and holding close inside. Interpolate without overshoot so a held close-up really holds, with labels in a column on the free side.",
      "avoid": "Never invent a dimension: measure it from the geometry, or leave it out. Do not mix parts from different revisions. Keep black parts from vanishing into the dark ground, and leave trademarks off."
    }
  },
  {
    "id": "instruction-manual",
    "name": "Instruction Manual Art",
    "nameCn": "说明书插画",
    "group": "Line Diagrams",
    "logline": "A printed assembly manual: black line art in true isometric on one sheet, with yellow marking the part added this step.",
    "suits": [
      "Assembly and set-up guides",
      "Safety instructions",
      "Product onboarding"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#F4F1EA",
      "surface": "#E8E1D3",
      "primary": "#8F8A82",
      "secondary": "#797672",
      "accent": "#3B9B75",
      "text": "#4F4D4B"
    },
    "guide": {
      "essence": "The film is one printed sheet carrying black line art in true isometric, flat white parts and faceless people at real proportions. The view never turns and nothing shrinks with distance; the camera only travels over the page. Not a coloured isometric diorama with data panels, and not a slide deck.",
      "surfaceAndLine": "Keep one angle throughout: edges at thirty degrees, verticals vertical, no perspective. Draw the page square-on as printed stock whose fibres pan with it and hold their size on a zoom. Use one ink weight, fill each part flat, then outline it, so no part has lines inside itself. Sort parts back to front, and never draw one floating.",
      "colour": "Background is the paper and text is the near-black ink. Primary is white for a fitted part, with surface and secondary its two darker flat shades for the side faces, and no gradients or cast shadows anywhere. Accent is one safety yellow, meaning only the part added or acted on this step, and it turns white once fitted.",
      "typography": "Print only step numbers, large and bold above each step, and counts in the parts boxes. The drawings and the narrator say everything else.",
      "motion": "Parts fly along straight dotted guides, ease in and stop with a small settle. Draw the arrow first, then let the part follow it once and hold. Keep the angle, the page and the step numbers fixed.",
      "transitions": "Cut or pan along the page to the next step, the step number entering first. Push through a drawn shape, a tick cell or a magnifier circle, and come out in the next picture.",
      "camera": "The camera is flat over one long sheet: pan, tilt, push and pull, never rotating. Hold each step long enough to read its count, and end on a pull back to the whole page.",
      "avoid": "Draw every picture of the object from one model with a state table, or parts drift and counts stop adding up. No perspective, no orbiting the paper, no brands, logos or faces."
    }
  },
  {
    "id": "iso-infographic",
    "name": "Isometric Infographic",
    "nameCn": "等距信息图",
    "group": "Line Diagrams",
    "logline": "A system drawn as an isometric diorama of flat three-tone blocks, with label pins, cutaways and counts made of repeated icons.",
    "suits": [
      "Process explainers",
      "Supply chains",
      "Annual reports"
    ],
    "look": "clean",
    "fontFamily": "Trebuchet MS",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#F1E6D0",
      "surface": "#E9D7B4",
      "primary": "#4289BD",
      "secondary": "#788E56",
      "accent": "#85815F",
      "text": "#424E30"
    },
    "guide": {
      "essence": "Stand the system on a floating board as a true isometric diorama, open it up to show its insides, and draw the numbers rather than stating them. Keep the diagram furniture in the world: leaders, pins, cut lines, hatched sections. It is not low-poly 3D and not a flat explainer: the projection never rotates.",
      "surfaceAndLine": "Project on axes at thirty degrees and sort everything by depth. Give each solid three tones by which way its face points, lightest on top and darkest on one side, with no outline on solids. Keep thin ink lines for diagram parts, and show strata at the board's cut edge.",
      "colour": "Use a pale ground, five to seven flat hues in three tones, and one ink colour. Let colour code meaning as a legend does: one hue per role, never reused. Background is the ground, surface the board, text the ink, primary and secondary the materials, accent the subject.",
      "typography": "Set one geometric sans, titles in tracked caps, numbers large, every word haloed in the ground colour. Build a label pin as a ringed dot, a leader, a rule, then words, pointing away from the subject.",
      "motion": "Let nothing move without a line leading it: draw the route ahead, grow the leader before an inset opens, draw the cut line before the skin slides away. Pop count icons in with a small overshoot, one per beat subdivision, and bring solids in by movement alone.",
      "transitions": "Hold one continuous take where you can, the camera carrying you between stations. Otherwise cut to a second board, or open a circular inset off a leader line.",
      "camera": "Keep a world centre and a log-interpolated zoom, never changing the projection. Follow a route, hold wide while things accumulate, push through cutaways, then pull out to the whole board.",
      "avoid": "Do not fade semi-transparent solids; they read as ghosts. Leave visible clearance so nothing looks embedded in another surface, and drop small detail above a zoom threshold."
    }
  },
  {
    "id": "hardcore-info",
    "name": "Line-Art Cutaway",
    "nameCn": "线稿剖面图解",
    "group": "Line Diagrams",
    "logline": "A real-sized object traced into black-line technical drawing on warm paper, turned, cut open and measured, with one accent path.",
    "suits": [
      "Hardware explainers",
      "Product engineering",
      "Science education"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#F4F3EE",
      "surface": "#E6E4D9",
      "primary": "#6B574F",
      "secondary": "#A09189",
      "accent": "#3B9B5C",
      "text": "#5F4D46"
    },
    "guide": {
      "essence": "Model a real object at its true size and trace it into a black-line technical drawing on warm white paper, turning it, taking it apart, cutting it open and flying into it. Labels and dimension lines stay attached to its parts in its own perspective, and one saturated accent belongs to the single path the film explains. It is not a lit studio teardown, and not a blueprint.",
      "surfaceAndLine": "Trace three tiers of line on warm paper: the silhouette thickest, occluding edges medium, creases thinnest and greyest, all in screen pixels so they never scale with the camera. Shade in light greys only to separate planes, and hatch a cut face at forty-five degrees.",
      "colour": "Paper, ink and grey only: background the paper, surface the light part greys, primary the darkest greys, text the near-black of outlines, secondary the graphite of inner lines. Accent is reserved for the explained path and the leaders that point at it.",
      "typography": "Part names in technical capitals, specs smaller and monospaced, titles large with one accent word. Hang a label from a dot on a visible face, take it away before the camera leaves, and write type on and off left to right.",
      "motion": "Twenty-four frames a second, deterministic, so nothing boils. Lift layers one per beat with a long settle and a tiny overshoot, reverse bottom first with a click, and run the accent along its path with a brighter head before it floods the end part.",
      "transitions": "Long takes by default. To change place, push into a part until its material fills the frame, then open a circle there in the next view, between narrated sentences and never mid-word.",
      "camera": "Keep the subject a third of the frame height at key moments, above the subtitle band. Earn each move: a section sweep to open, a slow push to the part that matters, a locked top-down to measure.",
      "avoid": "Uniform line width looks like a mesh preview, and a dot anchored on a hidden part floats on top of what is in front. A second use of the accent makes the path unreadable, and labels that outlive their part crowd the frame."
    }
  },
  {
    "id": "pen-plotter",
    "name": "Pen Plotter",
    "nameCn": "笔式绘图仪",
    "group": "Line Diagrams",
    "logline": "A pen plotter draws the whole thing one stroke at a time on cream paper, at honest machine speed under a desk lamp.",
    "suits": [
      "Maps and terrain",
      "Measurements and records",
      "Generative and data drawings"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "r3f",
      "manim"
    ],
    "palette": {
      "background": "#C5A385",
      "surface": "#BA916C",
      "primary": "#A90213",
      "secondary": "#735844",
      "accent": "#130D0A",
      "text": "#130D0A"
    },
    "guide": {
      "essence": "A pen plotter on a desk draws the subject one stroke at a time, with trips to a rack for a pen change. Every mark is something a pen could have drawn, so no fills, no gradients, no type set as a font. The machine is in the shot and machine time is honest. It is not a blueprint, and not a chart that grows by tweening.",
      "surfaceAndLine": "Treat every mark as a polyline in plotting order, tagged with its pen, moving at real speed that ramps and brakes. Draw on cream paper with visible tooth in semi-opaque ink; tone is hatching and letters are single-line strokes.",
      "colour": "Three or four inks at most, each with a job, on cream paper under one warm lamp while the room falls away. Background is the paper, surface the dim desk, text and primary the dark ink, secondary the ink carrying the data. Keep accent for the finding alone.",
      "typography": "Set labels on the sheet beside what they name, never floating over the frame, as single-line strokes with key values traced twice for weight. Keep anything that must be read large enough to hold the camera.",
      "motion": "Lines appear only under the nib and labels appear stroke by stroke; nothing fades in. Inside a stretch the pen runs at real speed and never teleports, and between stretches machine time jumps forward on the beat while the camera keeps moving.",
      "transitions": "Cut on a beat or on a pen drop, and let an insert at the pen rack carry a change of subject. A pull-back to the desk closes a section; no crossfades.",
      "camera": "Live on the desk with the machine: macro on the nib, an overhead pull-back while the sheet fills, a low angle across the paper, a long lens following the pen. Frame from the side the beam is not on, so the carriage hides nothing.",
      "avoid": "Never let the pen fly to save time, because a sped-up plot reads as animation. Do not set lettering as filled outlines, and keep thin pale lines out of wide shots where they vanish. If the sheet looks like a survey, its numbers must be real."
    }
  },
  {
    "id": "colored-pencil",
    "name": "Colored-Pencil Science Illustration",
    "nameCn": "彩铅科普插画",
    "group": "Painting & Illustration",
    "logline": "Every frame is one colored-pencil plate on toothed paper, cut open so you can see what lives under the ground.",
    "suits": [
      "Natural-science cutaways",
      "Picture-book explainers",
      "Hidden structures and processes"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "r3f",
      "illustration"
    ],
    "palette": {
      "background": "#E1E5E3",
      "surface": "#CDD5D1",
      "primary": "#74873F",
      "secondary": "#9A8759",
      "accent": "#358D70",
      "text": "#434A24"
    },
    "guide": {
      "essence": "The whole frame is one pencil drawing on toothed paper, type included. The signature composition is a cutaway: landscape above the ground line, hidden things below. Keep one idea and few labels per scene. It is not watercolour, since every tone is built from strokes, and not waxy scribble.",
      "surfaceAndLine": "Pigment lands only on the raised grain of warm off-white paper. Build tone in layers: a broad fill, hatching along the object, cooler cross-hatching in shadow, deepest accents at a third angle. Outlines are a graphite contour that wobbles.",
      "colour": "Warm and paper-led. Background is the paper, surface the soil tones, primary the foliage green, secondary the pale sky pencil, text sepia graphite. Accent keeps one fixed meaning throughout, and white pencil is how fine lines read over dark soil.",
      "typography": "Use one handwriting-like face, pencilled rather than wiped on: titles written stroke by stroke in the sky. Labels sit in capitals on small cream tags, one per scene.",
      "motion": "Nothing fades in; things are drawn in. A ragged front sweeps colour across a horizon, and stems grow outward from their base already coloured. Only the contour boils, a new wobble every second frame.",
      "transitions": "Change scene through a pencilled circle: ring a detail, draw the magnified view outward from blank paper, grow the circle to fill the frame. Otherwise continue the same move.",
      "camera": "Keep the orientation fixed inside a scene and only translate, so strokes stay anchored. Focus is how fully a thing is drawn, never optical blur.",
      "avoid": "Never fix hatching to the screen while objects slide under it, and never re-randomise it each frame. Do not rotate the camera inside a scene. Avoid glow, bloom, blur, drop shadows and a clutter of labels."
    }
  },
  {
    "id": "crayon-book",
    "name": "Crayon Picture Book",
    "nameCn": "蜡笔儿童绘本",
    "group": "Painting & Illustration",
    "logline": "A picture-book page drawn in front of you in wax crayon, with a watercolour wash that uncovers what the crayon hid.",
    "suits": [
      "Picture books",
      "Bedtime stories",
      "Kids' learning"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#3E4267",
      "surface": "#4F5584",
      "primary": "#B99548",
      "secondary": "#9E9EA7",
      "accent": "#CE807E",
      "text": "#DEDEE1"
    },
    "guide": {
      "essence": "One page of a picture book drawn while you watch: wax crayon on warm paper, a dozen colours, child logic, colour spilling past the outline. Every line is redrawn each frame, so the page gently boils. It is not vector art with a crayon filter, and not a watercolour painting: crayon is the host, the wash a guest.",
      "surfaceAndLine": "Ground is warm paper whose tooth belongs to the page and pans with it. Draw lines as tapered ribbons with a slow wobble, uneven width and a dense core, heaviest on characters. Fill with zig-zag hatching that leaves gaps and overshoots the outline, and add one wash at most, in bands pooling darker at their edge and repelled by crayon.",
      "colour": "Background is bare paper, surface the wash, primary and secondary the two crayons carrying the subject, accent the one colour that means something, and text the outline colour: indigo, brown or plum, never black. Get value from pressure and keep plenty of paper bare.",
      "typography": "Use a round, uneven handwriting face at a generous size. Sit words low on a ragged patch of blank paper, never in a dark box, and write them on letter by letter.",
      "motion": "Step everything drawn every second frame; only the camera and the wash's wet edge run every frame. Act by substitution: a new drawing on the beat, lines revealed along their length, colouring row by row.",
      "transitions": "Join scenes by drawing on, colouring over, a wash flooding the page, or a page turn. You cannot fade crayon, so never dissolve.",
      "camera": "Move over one large page: a locked full view, a push toward the character who matters, a slow truck for a sequence, a pull back past the page edge.",
      "avoid": "Light-pressure colour goes muddy under a wash, so press hard where it will cross and overlap bands or white stripes show. Keep characters over the wash, and never let the line go clean and even."
    }
  },
  {
    "id": "impasto",
    "name": "Impasto Oil Painting",
    "nameCn": "油画厚涂",
    "group": "Painting & Illustration",
    "logline": "A moving oil painting of thick palette-knife strokes: flat sharp planes of colour, raked by light so every ridge shows.",
    "suits": [
      "Music videos",
      "Art & culture",
      "Emotional ads"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#352D3A",
      "surface": "#4D4154",
      "primary": "#E5B680",
      "secondary": "#A6754D",
      "accent": "#7F7A95",
      "text": "#E5B680"
    },
    "guide": {
      "essence": "Build every scene from knife strokes, each a slanted plane with a ridge where the blade pressed. Plan value first: the shot must read as three or four flat values at thumbnail size. Light rakes the paint so it has body; nothing boils, and no texture sits over flat vector art.",
      "surfaceAndLine": "Lay a thin blurred underpainting so no canvas colour shows between strokes. Make each stroke longer than wide with slanted ends, coarse in skies and fine at faces. Never let strokes cross between shapes, and build reflections as stacks of short horizontal dabs.",
      "colour": "Work in planes of mixed, broken colour, stepping gradients stroke to stroke, never blending pixels. Background and surface are the cool shadow planes, primary and secondary the warm lit ones, text the lettering. Save the accent, the purest chroma, for the story's subject.",
      "typography": "Lay titles in with the knife over about a second, and let the world scrape them off later. Keep small text crisp and apart from the paint, in a serif display face.",
      "motion": "Keep static paint static: only figures, weather, props and light move. Rebuild moving strokes each frame from fixed seeds so the paint does not boil. Run smooth with no stepping, land every direction change on a beat, and give each gesture anticipation and follow-through.",
      "transitions": "Sweep the next shot's strokes over the last, or scrape back to the underpainting. Otherwise cut hard on a beat, and never dissolve: two sets of ridges turn to mud.",
      "camera": "Keep the frame inside the painted plate or the bare edge shows. Truck slowly for patience, tilt up from a reflection for discovery, crane overhead when a pattern emerges, and slide along the surface in macro.",
      "avoid": "Do not let strokes shrink at shape edges and leave canvas-coloured outlines. Give props taper, a lit edge and a defining dab, since plain rectangles read as blocks. Add no grain: it eats the knife edges."
    }
  },
  {
    "id": "urban-sketch",
    "name": "Urban Sketch · Pen & Wash",
    "nameCn": "钢笔淡彩",
    "group": "Painting & Illustration",
    "logline": "A sketchbook page drawn on location: wobbling sepia ink with loose watercolour dropped slightly off the lines.",
    "suits": [
      "City & travel",
      "Architecture",
      "Lifestyle brands"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#EFE8D6",
      "surface": "#E4DABD",
      "primary": "#86844A",
      "secondary": "#767F4B",
      "accent": "#3B8D9B",
      "text": "#474C2D"
    },
    "guide": {
      "essence": "A sketchbook page drawn on location in a few minutes, in two layers that stay visibly separate: a fine sepia line that wobbles, overshoots and never quite closes, and loose watercolour dropped on top slightly off register. The page is part of the picture, so nothing is painted edge to edge and the painting frays into dabs and white holes. It is not line-free wet-in-wet watercolour: line and wash, both, always.",
      "surfaceAndLine": "Lay warm cream cold-press paper with broad mottling and a fine tooth over everything. Draw one thin line that wobbles, overshoots corners and breaks mid-stroke, suggesting rather than describing. Glaze two or three rough-edged washes on top, offset from the line, with a darker dried edge where pigment pools.",
      "colour": "Ink is one colour and never changes. Wash is local colour, lightly: background the cream paper, surface the pale haze of distance, text the sepia ink, primary and secondary the main local colours of the place, accent the one thing colour belongs to.",
      "typography": "All words are handwriting on the page, written on left to right and moving with the camera: a corner note of day, time and place, and a title in the margin. Spoken lines are handwritten too, never a generic overlay box.",
      "motion": "Boil the figures at half frame rate, their wobble and wash seeds changing every twelfth of a second, while the page itself never boils. Anything that appears is drawn on in stroke order, and colour never snaps: it blooms from a point or arrives through a wet front.",
      "transitions": "Travel across the page to join one scene to the next, turn to a new spread for another place, or let the arrival of colour be the join. Never dissolve.",
      "camera": "Move a flat camera over one large page: push in on a detail, follow a moving subject on a lagging spring so it feels hand-held, crane up as a view opens, pull back to the whole frayed page.",
      "avoid": "Never paint to the edges: leave margins and fray the boundary, or the sketchbook feel dies. Do not clip the colour field with a rectangle, and make masks follow the real silhouette. Tie a figure's colour to where colour reached it."
    }
  },
  {
    "id": "watercolor",
    "name": "Watercolor Brush",
    "nameCn": "水彩笔刷",
    "group": "Painting & Illustration",
    "logline": "A hand-painted journal page that paints itself in translucent strokes, with written notes beside what it shows.",
    "suits": [
      "Nature documentary",
      "Travel",
      "Science explainers"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#E9E2D4",
      "surface": "#DCD2BD",
      "primary": "#4C6F53",
      "secondary": "#7C8F6D",
      "accent": "#3B679B",
      "text": "#334A38"
    },
    "guide": {
      "essence": "One sheet of warm fibrous paper lies under everything, and all of it is separate translucent strokes that darken where they cross. Things paint themselves in stroke by stroke, structure before detail: trunk, then branches, then leaves. Beside them runs a layer of hand-written labels on pen leader lines. It is not ink wash in tones, not knife-laid paint, and never vector art under a watercolour texture.",
      "surfaceAndLine": "Draw the paper first every frame, warm and mottled with faint fibres, and let it double as the eraser. Build a stroke as a variable-width ribbon at partial opacity, plus bristle tracks that break into dashes: the flying white. Paint a wash in three jittered passes so it pools, in layers that grow paler with distance.",
      "colour": "The paper is the white: never paint pure white, and let bare paper be the light. Make things darker with more passes, not a darker pigment. Background is the paper, surface the broad washes of sky and ground, primary and secondary the subject's hues, accent one vermilion for a recurring element, text a warm near-black.",
      "typography": "Use an elegant serif for titles and captions, a handwriting hand for notes, small tracked digits for measured labels. Reveal a note left to right like writing, with a leader line growing to its subject.",
      "motion": "Painting in is the main motion: each stroke takes a slice of an object's progress. Let a thing sway only once it is finished, a small horizontal skew from two slow waves. Reveal a scene with a wavy brush-edge wipe, and erase with rising paper-coloured mist.",
      "transitions": "Join scenes with the sheet itself: a brush-edge wipe, a mist wash back to blank paper, a page turning, or one continuous move. There are no hard cuts or dissolves between unrelated pictures.",
      "camera": "Treat the picture as one painted sheet: dolly sideways over a continuous world, tilt along a tall object for scale, or push gently into a detail. Keep generous margins, one hero subject per view, and labels off the subject.",
      "avoid": "A wash ending at its layer's edge leaves a hard seam, so extend strips beyond the frame. Pure white paint, a darker pigment standing in for a shadow, and smooth continuous ramps all break the medium. Keep vector outlines and crisp geometric shapes out entirely."
    }
  },
  {
    "id": "engraving",
    "name": "Copperplate Engraving",
    "nameCn": "铜版画",
    "group": "Print & Printmaking",
    "logline": "An intaglio plate that engraves itself: swelling cut lines build a figure, then a hand-laid wash colours it.",
    "suits": [
      "Museum labels",
      "Science explainers",
      "Brand heritage"
    ],
    "look": "hand-drawn",
    "fontFamily": "Times New Roman",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#DACCA9",
      "surface": "#CFBD90",
      "primary": "#594630",
      "secondary": "#32855D",
      "accent": "#6B3B9B",
      "text": "#453726"
    },
    "guide": {
      "essence": "Every frame is an intaglio print on laid paper, and the cutting order is the explanation. Make tone from line alone: bare paper for light, hatches for half-tone, a crossing family for shadow. Colour comes afterwards as transparent wash, so a sheet can stay cream and black for long. It is not a woodcut, not a pen sketch, and not a sepia filter.",
      "surfaceAndLine": "Draw a cream sheet with fibres and foxing, framed by a plate mark and a ruled border. Swell every line, fine on entry and deepest in the middle, since a uniform width reads as vector. Space hatching to the figure's height, keep one light direction, and stop lines at whatever is in front.",
      "colour": "The print is two values, paper and ink, and all tone is line density. Background is the cream sheet, surface the ruled borders, text the one warm near-black of every line and letter. Primary, secondary and accent are transparent earth washes under the ink, pooling at the wet edge.",
      "typography": "Lettering belongs to the plate: tracked roman capitals for a title, small labels, italics for terms. Cut the letters glyph by glyph, and never fade type in.",
      "motion": "Animate by cutting order: outline, hatching across each form, the crossing family, then darks and stipple. Start a long stroke partly cut so no frame sits empty. Let a wash bloom from one point with a ragged front and a wet rim.",
      "transitions": "Join scenes with printmaking actions only: pull a proof, lay a tissue guard over the sheet, or burnish a region out and re-cut it. Never dissolve or wipe.",
      "camera": "Work like a loupe: follow the cutting point, pull out slowly to the larger whole, or lock off while a note is read. Keep the subject inside the plate mark, labels in the margins.",
      "avoid": "Uniform line width and grey fills instead of hatching break it at once. Do not hatch a part against its own axis. Keep leaders clear of the subject, and wash off the lettering and the bare paper."
    }
  },
  {
    "id": "halftone-dossier",
    "name": "Halftone Dossier",
    "nameCn": "网点档案",
    "group": "Print & Printmaking",
    "logline": "A loud retro case file in halftone dots and flat inks, read out one numbered exhibit at a time, with stamps that slam.",
    "suits": [
      "Humour",
      "Pet content",
      "Social shorts"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#E3DDCC",
      "surface": "#D7CEB5",
      "primary": "#B46934",
      "secondary": "#414865",
      "accent": "#727998",
      "text": "#3D445F"
    },
    "guide": {
      "essence": "A retro printed case file: cream paper, flat inks overprinted as halftone dots, huge headlines with misregistered shadows, stamps that slam. Case numbers and numbered exhibits are the frame, so the subject can be grave or trivial. It is not a zine collage and not kinetic type on white.",
      "surfaceAndLine": "Multiply a mottled cream sheet with grain, a vignette and a faint fold over everything, dark scenes included, because nothing here glows. Shading is never a gradient: it is a rotated grid of circles whose radius follows a density field, two layers overprinted at different angles.",
      "colour": "The paper is background and one dark ink carries every outline, body text and caption bar. Surface is the overprint shadow, primary and secondary the inks that carry the subject, accent the highlight for keywords, with one warm red for stamps.",
      "typography": "Set one heavy family loud: a huge headline near the top-left margin, its shadow offset in the overprint ink, and giant numerals for exhibits. The spoken line sits in a dark rounded pill at the bottom centre, keyword in the highlight ink.",
      "motion": "Everything enters with overshoot, rising from below or scaling up from nothing, and nothing fades in. Pop headlines glyph by glyph, each dropping and squashing in. A stamp slams from huge to full size in a tenth of a second, with a shake and a flash.",
      "transitions": "Cut under a dot wipe: a coarse grid of circles grows to cover the frame, the scene changes while covered, then the circles shrink away. A hard cut is the contrast tool, saved for a big hit.",
      "camera": "Hold a flat frontal page with a small pulse on the beat, adding a slow push for scrutiny or a snap zoom until the dots are huge. Compose like a printed page: headline top-left, subject right of centre, caption bottom-centre.",
      "avoid": "Never wobble type, dots or captions; keep the wobble on characters and props. Keep the dots coarse enough not to alias into moiré, stay under five inks plus the paper, and cap a flash well below white."
    }
  },
  {
    "id": "pop-art",
    "name": "Pop Art",
    "nameCn": "波普艺术",
    "group": "Print & Printmaking",
    "logline": "Sixties screen print in motion: dots fixed to the paper, heavy black key lines, flat primaries, plates slightly off register.",
    "suits": [
      "Everyday-object explainers",
      "Brand and product posters",
      "Small data stories"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#EFBF1C",
      "surface": "#D8AA0F",
      "primary": "#BC4619",
      "secondary": "#215C94",
      "accent": "#7A6B41",
      "text": "#3A3524"
    },
    "guide": {
      "essence": "Make every frame one whole printed poster: three plates and a black key on paper, dots for every middle tone. Repetition is the meaning: the same print pulled again with small differences in register and ink. Tell the story with printed headlines, labels and a narrator, never panels or balloons.",
      "surfaceAndLine": "Print on warm off-white paper, lightly fibrous and kept clean. Fix the dot screen in page space, so pushing in grows dots to coin size and pulling back fades them to tint. Offset each plate from the key a little, differently per copy, and draw key lines as variable-width ribbons.",
      "colour": "Use three process colours plus black and paper, making every other colour an overprint of dots. Background is the poster's ground, surface the paper, primary and secondary two inks, accent the third and reserved for the subject. Darkness is dots growing until the image drowns, never a black fill.",
      "typography": "Set headlines in a tall condensed grotesque, filled in a plate colour with a black outline and offset shadow. Put labels on small tilted paper slips, one at a time, printed in with their paper.",
      "motion": "Bring prints in stamped, plates sliding into register on the beat, or printed plate by plate with a thump each. Make camera moves long, eased and logarithmic in zoom. Shrink the interval between stamps as copies multiply, and move a spread as a front of growing dots.",
      "transitions": "Come out of the print: stamp the next image down, flip a tile, or push through a printed letter's counter. Slide labels out instead of fading, and never cross-dissolve.",
      "camera": "Pull from coin-sized dots to a whole print, and from one print to a wall of copies. Track sideways along a long print, or push into a wall while a front crosses it.",
      "avoid": "Do not let it turn into a comic with panels or balloons. Do not compute dots in screen space, fade them to tint in wides, and never print from a bare sheet."
    }
  },
  {
    "id": "risograph",
    "name": "Risograph Print",
    "nameCn": "孔版印刷",
    "group": "Print & Printmaking",
    "logline": "Animation that looks printed: two or three translucent inks overprinted on warm paper, halftone dots, plates slightly off register.",
    "suits": [
      "Indie brands",
      "Zines",
      "Lifestyle"
    ],
    "look": "clean",
    "fontFamily": "Arial",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#F1BBAE",
      "surface": "#EBA290",
      "primary": "#975F2C",
      "secondary": "#66792A",
      "accent": "#3C468C",
      "text": "#293061"
    },
    "guide": {
      "essence": "Treat each frame as a print pulled one colour at a time: each colour is its own plate of translucent ink, the plates multiply where they overlap, and each lands a few pixels off. Forms are flat colour fields and silhouettes with no outlines, and mid-tones are halftone dots. It is not flat vector art with a noise overlay, and not opaque screen print.",
      "surfaceAndLine": "Let solid over solid knock out and ink over ink overprint into a third colour, and misregister each plate so edges show slivers of paper. Screen mid-tones as dots on a grid angled per plate, anchored to the paper, and add pinholes, feed streaks and blotchy density.",
      "colour": "Pick two or three inks and no more. Make the background the warm off-white paper, the surface the big flat field, the primary the ink that carries a silhouette alone, the secondary the second ink, the accent the densest overprint, and the text paper white knocked out of the ink.",
      "typography": "Type is printed: put titles and captions on a plate, so they misregister with it. Sit small text on empty sky or a paper-white knockout strip, arriving on a beat and leaving on a cut.",
      "motion": "Act characters on twos while the camera moves on every frame, so the world steps but the frame glides. Fix one set of registration offsets per shot, then kick the plates on an accent.",
      "transitions": "Grow a shape of one ink over the frame, turning everything beneath into the mix, then shrink it into the next key shape. Otherwise cut hard on a beat; never cross-dissolve.",
      "camera": "Keep compositions graphic and still: a wide lateral track with a small figure and empty sky, a locked horizon and disc for the one pause, a top-down for pattern.",
      "avoid": "Never screen three plates over one area, and never re-roll the registration every frame. Build no main colour that holds none of the first plate."
    }
  },
  {
    "id": "printed-long-take",
    "name": "Scratchboard Long Take",
    "nameCn": "刮版画长镜头",
    "group": "Print & Printmaking",
    "logline": "A world of ink, paper and one red, cut into knife lines and crossed by a single unbroken camera move.",
    "suits": [
      "Journeys",
      "Wildlife",
      "Landscapes"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#4D4840",
      "surface": "#665F55",
      "primary": "#D3C4A6",
      "secondary": "#A08B69",
      "accent": "#9195A7",
      "text": "#EBE4D6"
    },
    "guide": {
      "essence": "Build a place in three dimensions and draw every surface as a scratchboard print, so depth and light are all cut lines. One continuous camera move carries the story through the print. Not a flat printed block with a static camera, and not a render with smooth shading.",
      "surfaceAndLine": "Every surface is paper carrying ink cuts, for lit faces and snow, or ink carrying paper cuts, for shadows, sky and water. Tone comes only from the width and spacing of the cuts, and their direction follows the matter. Anchor the spacing in world units so lines never swim, and keep three layers a frame.",
      "colour": "A warm ink and a warm off-white paper carry everything, never pure black or white. Background is the paper, surface the ink masses, primary the ink lines and text, secondary the paper cuts inside them. Accent is one red for one small subject, never entering a material.",
      "typography": "Type lives in the world: carved into a board, cast on a plate, or cut into the sky. Words carry only keywords and dates; sentences stay with the narrator.",
      "motion": "The camera and the world move every frame, but the paper's flicker steps about twelve times a second. Animate living things as flat silhouettes snapping between poses, and let the horizon stay still.",
      "transitions": "The take is the transition: pass through a gate or tunnel, or through steam for under half a second. A peeled sheet can show the same place printed again; never fade or dissolve.",
      "camera": "One unbroken move: a high wide frame sinking in so the layers separate, a low glide over water. Keep the horizon on a third, and rise back to the opening angle at the end.",
      "avoid": "Close-ups expose the flat shading and make props look like toys, so keep subjects at mid shot. Snow without layers goes blank, and fine cuts at distance turn to grey sludge. Clear trees and posts from the camera path, or one near the lens fills the frame."
    }
  },
  {
    "id": "silkscreen-poster",
    "name": "Silkscreen Travel Poster",
    "nameCn": "丝印旅行海报",
    "group": "Print & Printmaking",
    "logline": "A travel poster printed on camera: four to six opaque flat inks pulled one layer at a time, one ink per beat.",
    "suits": [
      "Destination guides",
      "Tourism",
      "Event posters"
    ],
    "look": "clean",
    "fontFamily": "Impact",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#19214A",
      "surface": "#25306C",
      "primary": "#C1A467",
      "secondary": "#DDD5C8",
      "accent": "#59C099",
      "text": "#DDD5C8"
    },
    "guide": {
      "essence": "A poster builds itself on screen, each colour an opaque ink laid by its own pull and covering what went before. Information arrives the way the print is made, one layer and one beat at a time. Gradients are forbidden, so skies step in bands; this is not risograph, and not flat vector art.",
      "surfaceAndLine": "There is no line work: a shape's edge is where one flat ink stops, and every edge is hard. Offset each layer a little, so a knocked-out shape leaves a crescent of bare stock and ink laps darker over ink. Lay it on cream stock with a little mottle.",
      "colour": "Inks step by value from far and light to near and dark: depth is value, never blur. Background is the light sky ink, surface the deep sky bands, secondary the middle distance, primary the near darkest ink, accent one bright ink for the sun or the key number. Text is whichever ink contrasts with what lies under it, and unprinted paper is the brightest thing on the sheet.",
      "typography": "Set names and values in a condensed display face, with letter-spaced small labels. Print headers into the sky, and the information panel last, its items left to right.",
      "motion": "Pulls are linear and steady, because a squeegee does not ease, and there is no fade anywhere. Re-ink a whole sheet with one diagonal sweep. Let loose layers parallax with paper gaps, then snap into register on one hit.",
      "transitions": "Change layers with the squeegee, and change posters by trucking through a foreground silhouette. No dissolves and no bare cuts.",
      "camera": "Truck with the squeegee as colour arrives, and push onto the information panel to read. Finish on a long pull-back to the poster in the world.",
      "avoid": "A stroke on a unioned shape draws lines that do not belong here, so work in fills alone. Parallax alone reads as mountains sliding about, so keep paper gaps while the layers are loose. Too many facts at honest reading times overrun the film."
    }
  },
  {
    "id": "vintage-collage",
    "name": "Vintage Engraving Collage",
    "nameCn": "复古版画拼贴",
    "group": "Print & Printmaking",
    "logline": "A magazine collage on a paper table: cut-out engravings and stamps with white margins move like paper puppets over torn colour.",
    "suits": [
      "The history of an object",
      "Magazine-style explainers on ideas and society",
      "Archive and collecting stories"
    ],
    "look": "hand-drawn",
    "fontFamily": "Times New Roman",
    "sceneTypes": [
      "illustration",
      "remotion-2d"
    ],
    "palette": {
      "background": "#E4D7BE",
      "surface": "#DAC8A5",
      "primary": "#BD5A3F",
      "secondary": "#346C6A",
      "accent": "#6B7A78",
      "text": "#204241"
    },
    "guide": {
      "essence": "Make a collage on a paper table: old engravings, stamps and printed ephemera cut out with a rough white margin, laid over torn sheets of flat colour and moved like puppets on twos. Numbers are engraved rather than plotted, as lines that swell with the value. It wants real printed matter, so ask for the person's own scans, or engrave hatching from tone and cut it out the same way.",
      "surfaceAndLine": "An old paper table, mottled cream with fibres and faint foxing, showing at the edges. Every piece has a thin cut edge offset down-right, two shadows mixed by how high it lifts from one top-left light, and a thin slightly torn white margin.",
      "colour": "Six colours, restrained: background the old paper table, surface the cream card the cut-outs sit on, text a warm black ink kept to engraved lines and silhouettes, primary and secondary two torn flat colours as scenery, accent one ochre red for the data wash and the key figure.",
      "typography": "Print every piece of type on its own slip of paper and place it like any other piece, so only the slip casts a shadow. Use a period old-style serif for titles and a typewriter face for slips and data.",
      "motion": "Move every paper piece on twos, twelve drawings a second, while the camera moves smoothly every frame. Slide pieces in with a small overshoot and a side-to-side settle, drop and bounce once, give moving pieces a faint hand jitter, and change state by substitution rather than morphing.",
      "transitions": "Push into a hole cut in the paper, an oval frame, a window, an empty album slot, and the next scene is already inside it. Or whip sideways along the table with a paper seam between the scenes.",
      "camera": "A rostrum camera over a table larger than the frame: push, pull, pan, rise and tilt, all flat. Open wide on the collage, follow a moving piece, push in to read a detail, and never pull wider than the table.",
      "avoid": "A cut-out with no margin or shadow reads as a digital sticker, and so does one with a fat even margin. Shadows that do not change as a piece lifts flatten the table, and smooth scaling or cross-fades read as software, not paper."
    }
  },
  {
    "id": "woodcut",
    "name": "Woodcut Print",
    "nameCn": "木刻版画",
    "group": "Print & Printmaking",
    "logline": "A relief print that carves itself: black is the uncut block, and light exists only where a knife has taken wood away.",
    "suits": [
      "Folk tales",
      "Craft brands",
      "Book trailers"
    ],
    "look": "hand-drawn",
    "fontFamily": "Times New Roman",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#1E1E1C",
      "surface": "#363532",
      "primary": "#F6EFDF",
      "secondary": "#B0ABA0",
      "accent": "#6E6C65",
      "text": "#F6EFDF"
    },
    "guide": {
      "essence": "Each shot is one printed plate inside a paper margin, black the wood and white what the knife removed. Pictures arrive by being carved, coarse gouges first and fine lines after, never by fading in. Not engraving on a white ground, and not a thresholded photograph.",
      "surfaceAndLine": "Make light out of cuts: a bright area is many wide cuts, a mid tone thin cuts, a dark area untouched. Direction follows the form, so a round thing is wrapped in arcs and a slope follows its fall line. Every line is a separate cut with a blunt entry and a tapered exit, and figures are black silhouettes with a white halo.",
      "colour": "Near-black ink and warm paper white carry everything. Background is the paper, surface its margin, primary the black mass, secondary the white of the cuts, text the ink of the caption. Accent is at most one colour plate, printed only where white has been carved, for the one thing that matters.",
      "typography": "Captions are letterpress in the paper margin below the plate and never cover the image. Titles are carved into the block rather than typed.",
      "motion": "Move characters on twos while the camera, fire and light run on ones. Keep each part's hatching in its own local space, so cuts travel with a limb instead of boiling. Reveal by carving, each stroke with its own speed, bright areas first.",
      "transitions": "A hard cut is a new impression: offset the register for two frames, then settle. The other join is the print itself: the sheet laid down, soaking through, then peeled.",
      "camera": "Move over the paper while the margin stays fixed, and let the knife tip hold the focus. Pull back as the cuts spread, and hold a locked plate for reading time.",
      "avoid": "White stab marks are invisible on white, so give them dark masses behind. Hatching every surface turns the picture into fur or rain, so cut only on the lit edge. Never grey on grey, and never put text outside the margin."
    }
  },
  {
    "id": "one-bit-dither",
    "name": "1-bit Dither",
    "nameCn": "1-bit 点阵",
    "group": "Screens & Interfaces",
    "logline": "A lit 3D world printed in two inks: every grey is a pattern of dots fixed to the surfaces, every edge a one-pixel line.",
    "suits": [
      "History told through a chain of media",
      "Printing, scanning and signals",
      "Night scenes and space"
    ],
    "look": "clean",
    "fontFamily": "Courier New",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#030303",
      "surface": "#1A1A19",
      "primary": "#BEBBA0",
      "secondary": "#8B8976",
      "accent": "#5D5B50",
      "text": "#BEBBA0"
    },
    "guide": {
      "essence": "Render a real lit three-dimensional world in two inks, with no grey: tone is the density of dots, never a greyscale render with a filter. The dots belong to the surfaces, so the pattern rides with an object as it turns. Each medium gets its own dot, ordered in the world and halftone on a page.",
      "surfaceAndLine": "Work at a low internal resolution with no anti-aliasing, choosing large readable shapes. Anchor the threshold to each object so a dot cell stays a pixel or two across. Draw edges from depth breaks as one-pixel lines, bright against dark, and let hard key light carry the drama.",
      "colour": "Pick the two colours once: a near-black ink and a slightly tinted paper white. Background is paper and text is ink; surface, primary and secondary are only dot densities between them. Order each frame by value, and keep the accent for an inversion at an impact.",
      "typography": "Put text in the world, written, typed, stamped or printed on an object, and dither it with everything else. Draw it large and bold enough to survive the coarse grid, one short line per language.",
      "motion": "Keep camera moves smooth with continuous velocity, because a sudden stop freezes the whole pattern as a stutter. Key big scale changes on the logarithm of distance, starting from rest. Make things appear by being printed, lit or uncovered, never by fading.",
      "transitions": "Cut hard, match a shape to a shape, or dissolve in coarse blocks that swap whole cells. Wipe the next picture in row by row, or resolve from cells halving to single pixels, never through grey.",
      "camera": "Lock to a surface in macro until its texture becomes a landscape, glide low for long shadows, orbit into backlight. Hold still for anything the viewer must read.",
      "avoid": "Do not lock the dither to the screen, or the pattern swims and reads as a filter. Do not let a frame sit mid-grey, and keep small text off mid-tone surfaces and glow off printed paper."
    }
  },
  {
    "id": "dark-keynote",
    "name": "Dark Tech Keynote",
    "nameCn": "暗色科技发布",
    "group": "Screens & Interfaces",
    "logline": "A near-black stage, a hairline grid and one accent colour, where invented interface parts move with snap-grid precision.",
    "suits": [
      "Product launches",
      "SaaS",
      "Keynotes"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#0E1017",
      "surface": "#202533",
      "primary": "#626268",
      "secondary": "#A8A7AB",
      "accent": "#C06659",
      "text": "#A8A7AB"
    },
    "guide": {
      "essence": "Make the interface the hero: a cursor, a window, one giant number, on a dark stage under soft cool light. Everything snaps to a grid and lands on a beat, moving from disorder to one decisive action, then empty space. It is not a screen recording and not a chart film: draw every control, and show one number.",
      "surfaceAndLine": "Draw the ground as a near-black field with a radial lift at the upper centre, a hairline grid at a few percent white and no grain. Build surfaces as three steps of raised dark panel with a thin border, and let a sweep of light turn pixels on.",
      "colour": "Keep a cool neutral ladder: a near-black stage, three steps of raised surface, text in three greys. Spend the accent on exactly one thing per shot, the element that is the product or the key number, keeping primary and secondary neutral.",
      "typography": "Set one line per screen for headlines, and give a giant number its own screen with no caption. Use a monospace for labels, and make the caption a dark pill at bottom centre with a small accent dot.",
      "motion": "Run smooth, with no stepping and no boil. Start each move a beat early so it lands on the beat, ease fast out with one small overshoot, then settle. Design every exit as a retraction or a squash into a point.",
      "transitions": "Join every shot with an interface part expanding to fill the frame, or the frame collapsing into one element. Never fade and never show a blank frame.",
      "camera": "Work between a locked close-up on one small element and a long keyed pull-back, with push-ins through a frozen frame. Frame empty space around one focal element, the accent at that point.",
      "avoid": "Do not accent two things at once. Avoid floaty easing and hard white glints that read as stickers. Do not leave holes in a grid, and never close an element with a flat tinted rectangle."
    }
  },
  {
    "id": "living-screencast",
    "name": "Mascot Screencast",
    "nameCn": "像素小人录屏",
    "group": "Screens & Interfaces",
    "logline": "A product walkthrough that looks like a screen recording, with a chunky pixel mascot living inside the sharp interface.",
    "suits": [
      "Product tutorials",
      "Feature launches",
      "Onboarding"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#FAF9F5",
      "surface": "#EEEBDD",
      "primary": "#AE8475",
      "secondary": "#3B9B53",
      "accent": "#513B9B",
      "text": "#6B4A3E"
    },
    "guide": {
      "essence": "It looks like a screen recording, but every window, menu and button is redrawn as vectors. A mascot of big square pixels lives in that sharp world and acts out what the software does; the clash of resolutions is the look. Two actors only: the cursor is the user, the mascot is the software. It is not a keynote and not a pixel game.",
      "surfaceAndLine": "Redraw the real interface exactly, with its own labels and shortcuts, on a desktop with a soft shadow. The mascot and its props share one square-pixel grid and snap to half-pixels, so its motion feels stepped. It stands only on the top edge of a real element.",
      "colour": "The product's own interface colours rule, light or dark theme: background the wallpaper, surface the window chrome and panes, primary the product's accent, secondary its muted borders, text its body colour. Give the mascot that accent, or a saturated hue no element uses.",
      "typography": "Interface type follows the product; everything else is a plain sans. The only overlays are a chapter pill, a keystroke readout and a caption pill at the bottom, never over the element discussed.",
      "motion": "The interface moves smoothly and the mascot steps on its grid: a crouch before a jump, a stretch on take-off, a landing squash with dust, and irregular blinks. The cursor runs on spring paths and never teleports. Every mascot action causes a real interface change.",
      "transitions": "One continuous take inside the screen, cutting only at a chapter seam. Join scenes with a pill wipe, a pixel wipe or a theme-change circle, never a dissolve.",
      "camera": "Zoom never goes below one, so the screen edge never shows. Push in to the cursor, drift at rest, whip between panes, and pull back for a summary.",
      "avoid": "Never invent a feature, mode or shortcut the product lacks. Do not let the mascot drift off its element or cover text to be read. Keep blur off anything being read, and hands out of frame."
    }
  },
  {
    "id": "hologram-hud",
    "name": "Sci-fi Hologram HUD",
    "nameCn": "科幻全息界面",
    "group": "Screens & Interfaces",
    "logline": "An object scanned into a glowing wireframe while target boxes lock on, parts open and numbers roll into place.",
    "suits": [
      "Spec walkthroughs",
      "Launch videos",
      "Trade shows"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#02070A",
      "surface": "#0B212F",
      "primary": "#6CC8CF",
      "secondary": "#3C7E88",
      "accent": "#C059B5",
      "text": "#6CC8CF"
    },
    "guide": {
      "essence": "The subject is always a wireframe of light above a round projector pad on a near-black stage. Everything reads as scanned data: a scan plane grows the model, parts pull apart, numbers are computed on screen. Keep three depth layers: a drifting dot grid, the subject, then the interface furniture in front. It is not a keynote and not a product render; the lines stay on top.",
      "surfaceAndLine": "Stroke thin additive lines at a few depth-set brightness levels, near bright and far faint, with a soft glow. Keep the topology honest, so a tube is rings plus lengthwise lines, and keep every part attached. Save near-white hot edges for the scan front, an opened piece or a part being pinged.",
      "colour": "Work in one cold hue plus one warm accent, and let the hue do nearly everything. Background is the stage, surface the plate under each text block, primary the hue of wireframe and interface, secondary its far dimmer level, text near-white. Spend the accent on locked values alone: a number turns accent the frame it becomes true.",
      "typography": "Set everything in caps, light and tracked for numbers and heavier for labels, with monospaced digits so a rolling value never jitters. Never put text on the wireframe; give each block a dark plate.",
      "motion": "Move on ones; only scrambling glyphs step. A target box arrives oversized, snaps to fit in a fifth of a second, and flashes white on the beat. Explode along each piece's axis: the shell slides away, the contents stay and glow. Lock a value character by character and dock it in a side rail.",
      "transitions": "There are no cuts or fades: let the scan plane erase the subject and scan the next one in. Start a whip before the lock it heads for.",
      "camera": "Orbit on a narrow lens and follow the target box, easing and starting early. Keep the subject a third of frame height, cards on one side and the value rail on the other.",
      "avoid": "Boxes that balloon around long attachments, and two parallel boxes drifting apart, never read as an explode. A part built from generic blocks does not read as that part. Never spend the accent on decoration."
    }
  },
  {
    "id": "spreadsheet",
    "name": "Spreadsheet Film",
    "nameCn": "表格动画",
    "group": "Screens & Interfaces",
    "logline": "The whole film happens inside one invented spreadsheet: wide cells are the pixels, and the formula bar speaks the lines.",
    "suits": [
      "Data literacy",
      "Finance & costs",
      "Analytics explainers"
    ],
    "look": "clean",
    "fontFamily": "Arial",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#A7D3D5",
      "surface": "#8EC7C9",
      "primary": "#27263B",
      "secondary": "#927170",
      "accent": "#307E30",
      "text": "#27263B"
    },
    "guide": {
      "essence": "Make the sheet the medium: wide cells are the pixels, so curves become stair-steps and each painted cell holds a faint value choosing its fill. Start each beat with a formula typed into the bar, press Enter, and let the sheet react, the selected cell hopping on as hero. It is not a dashboard and not a screen recording: draw a generic shell and stage everything.",
      "surfaceAndLine": "Keep the drawn shell in frame, with toolbar, formula bar, column letters and row numbers; only the sheet zooms and scrolls. Give white cells light grey grid lines and painted cells thin dark ones, with no gradients, glows or blur.",
      "colour": "Keep the sheet white and let colour mean that a rule fired, at most five hues plus the shell's warm greys. Background is the sheet, surface the shell, text the ink, primary and secondary the main categories, accent the hero cell.",
      "typography": "Set one plain grotesque: values tiny as texture, merged labels larger, results largest and popping on Enter, the formula bar the film's line. Write real formula syntax, and dock the caption in a pale yellow cell note.",
      "motion": "Keep zoom and scroll smooth, but snap cells to whole positions, so they hop. Paint in rings outward from one cell, with the status bar counting. Type a formula in about a second, and make Enter a hard cut where the value pops.",
      "transitions": "Let the sheet make every join: a hop of the selection, a zoom, a column opening, cells flying, a merged cell expanding. Hold a comparison in frame before the verdict.",
      "camera": "Move only by zooming and scrolling: pull out from one cell until the data becomes a picture, push into the number that matters, follow the selection step by step, and lock off wide for a comparison.",
      "avoid": "Stop drawing values below a few pixels, or the picture turns to noise. Never let a selection border cover a cell's value. Spend one formula per beat."
    }
  },
  {
    "id": "desktop-flythrough",
    "name": "Tabletop App Flythrough",
    "nameCn": "桌面卡片穿梭",
    "group": "Screens & Interfaces",
    "logline": "App screens lie on a sunlit desk as printed paper cards while small blocky characters carry the work from card to card in one take.",
    "suits": [
      "App explainers",
      "Workflows",
      "Products"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "r3f",
      "remotion-2d"
    ],
    "palette": {
      "background": "#D6D1D7",
      "surface": "#C5BEC7",
      "primary": "#686167",
      "secondary": "#808532",
      "accent": "#307B7E",
      "text": "#3D393D"
    },
    "guide": {
      "essence": "Lay a workflow's screens on a sunlit desk as printed paper cards, and send small blocky characters hopping card to card with the work. Cards are places: characters stand on them and parts of an interface rise out of them. The camera never cuts, and this is not a screen recording or flat motion graphics.",
      "surfaceAndLine": "A matte paper mat with a dot grid on light wood, lit by one low warm sun from behind, so everything throws a long soft shadow. Cards are rounded slabs with the interface printed flat on top, and the cast is one bevelled cube per pixel.",
      "colour": "One light cool ground, a warm wooden desk, near-white cards: background the mat, surface the cards, text the one dark print ink, primary and secondary two support hues for cast and props, never neon. Accent marks one thing at a time, red for failure and green for success.",
      "typography": "Put only keywords and numbers in the world: a step badge, a size, a screen's name. Make titles objects on the desk, a tent card at the start and a card dropped into open desk at the end.",
      "motion": "Thirty frames a second on one steady tempo, every action on the sixteenth grid. Hop in arcs with anticipation, a stretch in the air and a squash on landing, and pop a flat sticker up into a solid toy with an overshoot, reversing it when something is delivered.",
      "transitions": "There are no cuts, so continue the move: a character's take-off starts a whip to the next card. Arc a long whip upward so the stops between it stay in frame.",
      "camera": "A perspective camera on live subjects, with a breath of drift and no handheld wobble. Glide close and low for work, rise steeply to read a card whole, and close by pulling back over the whole desk.",
      "avoid": "Depth of field and motion blur turn words to mush, so blur only behind the focus plane. Flat print at a low angle is unreadable, so rise or stand the text upright, and keep a standing character off the row being read."
    }
  },
  {
    "id": "chalkboard",
    "name": "Chalkboard",
    "nameCn": "黑板粉笔",
    "group": "Sketch & Board",
    "logline": "A clean green slate where chalk writes itself stroke by stroke, and a wrong claim is wiped and rewritten in the same place.",
    "suits": [
      "Word origins",
      "Myth-busting",
      "Lessons"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#14241D",
      "surface": "#254234",
      "primary": "#896744",
      "secondary": "#C6BEAB",
      "accent": "#617563",
      "text": "#C6BEAB"
    },
    "guide": {
      "essence": "A freshly wiped deep-green slate in a classroom, written on by chalk itself, with no hand and no eraser in shot. Teach one thing per board: write the common belief, wipe it in one pass, write the truth in the same spot. Not a glossy whiteboard with floating props, and not a slide: nothing is typeset and nothing fades in.",
      "surfaceAndLine": "Keep the slate evenly dark, with a fine grain and no swirls of old lessons. Grow each stroke along its centre line with pressure, pressed at the start and corners, tapering or flicking at the end, a few grains of powder where it lifts. Build the wooden frame, the chalk tray and the wall around it.",
      "colour": "Background is the slate, surface the frame, tray and wall. Primary is white chalk and carries every word, line and arrow. Keep the accent for the one part the lesson tracks, and secondary for a pale chalk marking another person's hand. Text is white chalk too.",
      "typography": "Keywords only, very large, a handful per board. Give small writing heavier chalk so no stroke thins away, and let the narrator speak the sentences.",
      "motion": "Let things appear only by being written, wiped, slid into view or dried back, and never fade anything in. Write near a tenth of a second per stroke so it still reads as a hand. Ease camera moves and hold each frame long enough to read.",
      "transitions": "Cut hard at the same flat angle, slide a panel away to a clean back board, or run one accent line across the seam between two boards. No dissolves and no page flips.",
      "camera": "Face the board flat on, with no perspective tilt, moving between a close shot on the writing, a slow lateral pan and a fixed medium frame. Open wide once so board, tray and wall read as a classroom.",
      "avoid": "No ghost marks, no drifting dust, no glow at a stroke's leading edge. Equal-width lines look plotted, so vary width and pressure. Do not spread the accent onto arrows, and never move off text still being read."
    }
  },
  {
    "id": "marker-paper",
    "name": "Marker on Paper",
    "nameCn": "马克笔白纸速写",
    "group": "Sketch & Board",
    "logline": "One thick black marker works a problem out on white paper, a sheet at a time, blue for the givens and red for the answer.",
    "suits": [
      "Worked problems",
      "Science explainers",
      "Lessons"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#FAF9F5",
      "surface": "#EEEBDD",
      "primary": "#8D8C89",
      "secondary": "#4C4B4E",
      "accent": "#8E8D8D",
      "text": "#4C4B4E"
    },
    "guide": {
      "essence": "A warm white sheet fills the screen and one thick marker reasons a question out on it. No hand, no pen, no desk; one question per sheet, written top left as it is asked. Not a glossy whiteboard with floating markers, and not a sketchnote with grey fills.",
      "surfaceAndLine": "Draw warm white paper with a faint grain and one lamp's soft falloff. Every line is one thick near-constant ribbon with a denser touch-down and a slight lift at the end. Crossings and arrowheads over shafts go visibly darker, and nothing bleeds outside a stroke.",
      "colour": "Background is the paper and text is the black ink that builds nine tenths of a sheet. Primary is that black structure, surface the paper's falloff, secondary a blue meaning a given, accent a red meaning the unknown and then the answer. Keep one red focus per sheet, laid down last, and no greys or fills.",
      "typography": "Letter everything by hand in one handwriting face, the question large and the answer larger still. Write algebra in the drawing's colours, so each term points at a line in the picture.",
      "motion": "Change drawings on twos while the camera moves smoothly, and let the ink breathe by a pixel. Work black first, then blue, then red. Hold the red stroke a second and a half once it lands, and keep the letters still.",
      "transitions": "Push into a small drawn mark until it fills the frame and continue on a fresh sheet where it sits unchanged. Otherwise peel the sheet away from a corner; no fades, wipes or page flips.",
      "camera": "Stay top-down, follow the stroke being made, and lean in no more than twice. Never tilt, and keep text either wholly in frame or wholly out.",
      "avoid": "Two red foci on one sheet kill the meaning, so demote one to black. Shadows under text, vignettes and grime make the paper look dirty. Never set algebra as a centred typeset equation, and never crowd a sheet."
    }
  },
  {
    "id": "one-line",
    "name": "One-line Drawing",
    "nameCn": "一笔画",
    "group": "Sketch & Board",
    "logline": "One unbroken ink line on warm white paper draws everything; scenes never cut, they morph into the next drawing.",
    "suits": [
      "Brand stories",
      "Life milestones",
      "Minimal ads"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#F4EFE4",
      "surface": "#E9E1CB",
      "primary": "#90877E",
      "secondary": "#3B9B6C",
      "accent": "#6A3B9B",
      "text": "#554F49"
    },
    "guide": {
      "essence": "A single continuous ink line on warm white paper that never leaves the page. Everything on screen is that line, with no fills, no shading, no second weight and no background art, and we watch it being drawn. It is not a whiteboard explainer or ink wash: no hand, no erasing, no tones.",
      "surfaceAndLine": "Ground is warm white paper with soft mottling, faint fibres and a light vignette, anchored to the page. Build the line as a filled shape around its path so its width can breathe: thin when fast, fat when slow. Pool a dot where it nearly stops and a sagging teardrop blot where it stops for real.",
      "colour": "Warm black ink on warm white paper; nothing else fills the frame. Background is the paper, surface the paper under the vignette, primary the ink, secondary the pen's grey shadow, and text ink. Accent is one colour used once, where the line means something.",
      "typography": "Write words in a handwriting face rather than setting them: ink, no box, centred low, drawn on behind a soft paper-coloured halo. Keep titles in a connected monoline script.",
      "motion": "Every frame moves; stepping breaks the spell of a continuous act. Time the line by curvature, sharp turns slow and long travels fast, making the most important stroke the slowest. Stopping is an event: the nib halts and ink pools.",
      "transitions": "There are no cuts: the last stroke of one image is the first stroke of the next, so one drawing morphs into the following one.",
      "camera": "Follow the nib with a little lag and anticipation, loosening to a composed frame when a scene must read whole. Go macro for the act of making, and pull back when everything proves one picture.",
      "avoid": "Every stray connector reads as a wrinkle or a mask, so plan where each passage enters and leaves, and draw each region of the final picture exactly once. Keep a gap between neighbouring lines or they braid together."
    }
  },
  {
    "id": "sketchnote",
    "name": "Sketchnote",
    "nameCn": "视觉笔记",
    "group": "Sketch & Board",
    "logline": "One page of dot-grid notes drawn as you watch: black fineliner, grey marker, one yellow thread, ending as a poster.",
    "suits": [
      "Lecture notes",
      "Science explainers",
      "One-page summaries"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#FBFAF6",
      "surface": "#EFECDD",
      "primary": "#A68B48",
      "secondary": "#3B9B7D",
      "accent": "#7C3B9B",
      "text": "#5F5029"
    },
    "guide": {
      "essence": "The frame is one page of warm white dot-grid paper, and the film is that page being made: outlines, then marker, then words, at the speed of a pen. Three tools only: a black fineliner, a grey marker in three strengths and one yellow, with no desk, hand or pen prop. Plan the page as a poster, so every note has its place.",
      "surfaceAndLine": "Lay warm white paper with a faint grain and a dot grid in page space, so it scales with the camera. Draw the fineliner as a wobbling line passed over twice, the second pass thinner and lighter. Lay marker as bowed broad strokes at one angle, multiplied so overlaps darken.",
      "colour": "Stay on paper, ink and grey. Make the background the warm white paper, the surface the light grey marker, the secondary the middle and dark greys for shadows, the primary the near-black ink, the text a warm dark grey, and the accent the yellow, kept for one thread plus the banners and arrows.",
      "typography": "Letter everything by hand, stroke by stroke: titles on a banner, keywords bold, notes thin. Give each letter a slight tilt, and leave dot-grid air between the blocks.",
      "motion": "An outline takes half a second and words take as long as a person writes them; nothing appears at once. The order is outline, paper fill, marker, shadow, label, and once drawn nothing moves.",
      "transitions": "No cuts to another page and no fades: one scene becomes the next by moving the camera over the same sheet. The one exception is a match cut between equal round shapes.",
      "camera": "Ride behind the pen tip along a long outline, push in while words are written, pan between blocks, dive into an icon, and pull back until the page reads as a poster.",
      "avoid": "Never let lines jump: seed every element, and let only the wobble boil. Never fade text in, which reads as a slide, and never let the yellow decorate."
    }
  },
  {
    "id": "stick-explainer",
    "name": "Stick-figure Explainer",
    "nameCn": "火柴人讲解",
    "group": "Sketch & Board",
    "logline": "Plain stick people on warm paper with one accent colour, standing on a system line and holding hands so the logic runs through them.",
    "suits": [
      "Science explainers",
      "Networks & social ideas",
      "Data comparisons"
    ],
    "look": "clean",
    "fontFamily": "Inter",
    "sceneTypes": [
      "remotion-2d",
      "manim"
    ],
    "palette": {
      "background": "#F3F0E9",
      "surface": "#E6E0D2",
      "primary": "#E55D40",
      "secondary": "#7A7779",
      "accent": "#7B9438",
      "text": "#514F50"
    },
    "guide": {
      "essence": "Make plain stick people the diagram: a round head and single smooth curves of one weight, no face, no hands, no props. Two held hands become one continuous curve from shoulder to shoulder, so a row joins into a line and a ring into a closed shape, and a pulse in the accent runs through all of them. It is not a whiteboard explainer with a drawing hand.",
      "surfaceAndLine": "One flat warm off-white ground with a very fine grain, no vignette and no shadows. Draw every figure at a single weight with round caps, each limb one smooth curve with the joint as its control point, and align control points through a clasp so joined arms draw as one hose.",
      "colour": "The ground stays warm paper, and ink is for lines and type only: background the paper, surface the one pale tone filling a closed shape, text the ink, secondary a muted grey for small type, primary a lighter grey for ground lines. Accent marks the one thing that matters.",
      "typography": "One geometric sans throughout: titles large and tightly tracked, big numbers larger still, small labels in wide-tracked capitals. Set everything left-aligned flush to a generous margin, with no header bars and no centred stacks.",
      "motion": "Sixty frames a second, and no figure jumps between poses: drive every change with damped springs, the hip fastest and the forearms and head slowest, so limbs arrive late and overshoot. Anticipate first, keep crouches shallow, and lift joined hands as a wave along the chain.",
      "transitions": "Cut on a beat or move through something. Match the transform so the same thing is seen anew, a row bending into an arc, and dive through a shape to jump scale.",
      "camera": "Hold the frame locked while rules are set up and reading time is needed. Pull back to turn one case into many, push in to single one out, and use a log-scale pull-back for growth by a constant factor.",
      "avoid": "Straight segments with a rounded corner still read as broken sticks, and a head that translates rather than rotates floats off the neck. A second highlight colour destroys the one-meaning rule, and header bars turn it into a deck."
    }
  },
  {
    "id": "ipad-sketch",
    "name": "Tablet Sketch Explainer",
    "nameCn": "平板速写讲解",
    "group": "Sketch & Board",
    "logline": "One cream sketch page being drawn: grainy pencil first, flat colour after, shifted off the line and never quite finished.",
    "suits": [
      "Food & drink explainers",
      "Craft and how-to",
      "Lifestyle science"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#F3EADA",
      "surface": "#EBDBBF",
      "primary": "#C0723D",
      "secondary": "#796243",
      "accent": "#8C8666",
      "text": "#584831"
    },
    "guide": {
      "essence": "Every frame is a region of one cream page, which fills up as the film runs. Objects go down in pencil first and are coloured in a later pass, and something always stays unfinished: construction lines, a half-coloured block. Nothing exists off the page: no device edge, no hand. It is not a fineliner sketchnote and not a flat vector explainer.",
      "surfaceAndLine": "Ground everything on warm cream paper with a fine grain anchored to the page. Draw pencil as a tapering stroke whose light pressure the paper tooth eats, leaving broken grainy edges. Colour is a flat block pushed off the line, ragged-edged and multiplied under the pencil.",
      "colour": "Keep the palette soft, warm and chalky. Make the background the cream paper, the text and every line a warm dark brown-grey, the surface the subject's main block, the secondary a light grey for construction lines, the accent one coral for arrows and numbers, and the primary a mustard block under a key word.",
      "typography": "Letter everything by hand on the page, stroke by stroke, through the same paper threshold. Put notes in the empty paper beside what they name, on a short pencil leader.",
      "motion": "Marks appear at the speed of a sped-up drawing: a long line in a second, small strokes almost instantly. One stylus draws them in order, lifting between marks; construction lines first, outlines next, colour last.",
      "transitions": "Move between ideas with a gesture, or a colour flood that fills the frame and shrinks into the next object. No fades and no wipes.",
      "camera": "The camera is the page under two fingers: each move starts quickly and settles with momentum. Push in on one line for the hook; pull out to the whole page for the answer.",
      "avoid": "Never let finished lines boil, and never lay colour over the line or fill a block perfectly. Keep the grain in page space, not screen space, and never park the stylus over the subject."
    }
  },
  {
    "id": "whiteboard",
    "name": "Whiteboard Explainer",
    "nameCn": "白板讲解",
    "group": "Sketch & Board",
    "logline": "An explainer written live on one glossy whiteboard by floating markers, with a camera that travels instead of cutting.",
    "suits": [
      "Explainers",
      "Online courses",
      "Science"
    ],
    "look": "hand-drawn",
    "fontFamily": "Comic Sans MS",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#F8F8F5",
      "surface": "#E8E8E1",
      "primary": "#9A8B86",
      "secondary": "#65676A",
      "accent": "#9B3B66",
      "text": "#515355"
    },
    "guide": {
      "essence": "One big glossy dry-erase board where everything the viewer learns is written in front of them. The board is a map: each idea has its own region and the camera travels between them. Markers float with no hand, magnets move, an eraser rewinds. It is not a blueprint or kinetic type: text is written stroke by stroke, never animated as blocks.",
      "surfaceAndLine": "Ground is a warm white board with faint scuffs, pale ghosts of old lessons, and a soft sheen drifting slower than the camera. Multiply the ink so overlaps darken, and give each stroke a slow wobble, a pressure ramp and a taper. Draw the markers, eraser and magnets, but never a hand or a cursor.",
      "colour": "Three marker colours at most, each holding one meaning. Background is the board, surface the pale ghosts, primary the dark ink for things and structure, secondary the colour for signals or process, accent the one colour that matters in a region, and text the dark ink.",
      "typography": "Write every board word in a single-stroke hand, in writing order, with small jitter per letter. Burn subtitles onto a soft off-white rounded label low in the frame.",
      "motion": "Give every stroke a slow-fast-slow curve inside a time window, so the writing finishes on its deadline. Hop the pen between strokes, and park it off frame during long gaps. Finish writing a term exactly as the narrator says it.",
      "transitions": "There are no cuts on the board: the camera rides a line the pen has just drawn, or whips to a new region.",
      "camera": "Keep one flat camera over a very large board. Pull back from a tiny drawing for scale, hold still when something must be read, and go past the board edge to see the lesson whole.",
      "avoid": "One pen with too many jobs drifts late, so give each drawing a deadline. Keep the pooled ink dot smaller than the stroke start, and don't let a push-in cut a label in half."
    }
  },
  {
    "id": "ink-wash",
    "name": "Chinese Ink Wash",
    "nameCn": "中国水墨",
    "group": "Traditional Crafts",
    "logline": "Black ink in five tones on warm rice paper: one loaded brushstroke is a mountain, a wave or a gesture.",
    "suits": [
      "Wuxia",
      "Cultural brands",
      "Poetry"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#E5DDCA",
      "surface": "#D9CDB2",
      "primary": "#877C70",
      "secondary": "#524C45",
      "accent": "#358D63",
      "text": "#47423B"
    },
    "guide": {
      "essence": "Black ink in five fixed tones on warm rice paper, plus one vermilion red. A loaded brushstroke's own dark edge is the contour; washes bleed, dry strokes let the paper show through, and most of the frame stays empty paper. It is not watercolour or brush-textured vector art: no flat fills, no closed outlines.",
      "surfaceAndLine": "Ground is warm paper with mottling, fibres and flecks, anchored to the world. Multiply ink at five opacities: near solid for the sharpest lines, strong for contours, mid for folds, pale for bodies, faintest for mist. Build strokes from a centreline, a pressure profile and bristles whose ink load drops and breaks along the way.",
      "colour": "Ink alone carries the world, cool grey when thin and warm black when dense. Background is paper, surface the palest ink, primary the contour tone, secondary the mid tone, and text ink. Accent is one vermilion, for a seal and one small carried object, never a wash.",
      "typography": "Set words as inscriptions in a classical italic serif, ink coloured, no box, in the shot's empty paper, each line marked at its start by a small vermilion square.",
      "motion": "Step figures every second frame; camera, blooms and ripples run every frame. Seed each stroke so its dry gaps stay put between drawings and only its width breathes. Paint in stroke order, and hold still before a decisive stroke crosses the frame.",
      "transitions": "Join scenes with an ink bloom the next shot grows inside, a pan along the painting, or a drift through mist, with one hard cut allowed, straight into an extreme close-up.",
      "camera": "Leave two thirds of the frame as empty paper. Pan right to left for a journey, tilt for a climb, and pull back until one mark turns out to belong to a larger whole.",
      "avoid": "Parallel semi-transparent strokes make a body read as pipes: use one pale mass plus two loaded strokes. Break dry strokes on long slow noise so they never look like dashes. Never use colour washes or closed outlines."
    }
  },
  {
    "id": "gilded-illumination",
    "name": "Gilded Illumination",
    "nameCn": "金箔彩绘",
    "group": "Traditional Crafts",
    "logline": "One gilded medieval miniature fills the screen: flat pigments inside firm ink lines, and only the gold leaf catches the light.",
    "suits": [
      "Fables and picture-book stories",
      "Holiday and festival shorts",
      "Brand and origin stories"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#263378",
      "surface": "#30429B",
      "primary": "#EDD565",
      "secondary": "#BF5F39",
      "accent": "#4E9156",
      "text": "#EDD565"
    },
    "guide": {
      "essence": "Treat the whole frame as one painted miniature: flat mineral colours, firm ink outlines, white highlight strokes and dots. Lay gold in leaf squares that shine only when a light inside the picture crosses them. It is not a flat vector illustration with yellow discs, and not stained glass.",
      "surfaceAndLine": "Give every shape one flat fill, a darker band inside its edge, a firm ink outline and white strokes on its lit edges. Show the leaf squares, their seams and punched dots, give grounds a coarse granular pigment, and model nothing with gradients.",
      "colour": "Use a short list of medieval pigments, each in three values: body, rim, highlight. Background is ultramarine sky or a gold ground, surface the rock and water, text brown ink, primary vermilion, secondary green. Keep the accent for gold, lit only at its moment.",
      "typography": "Set titles in display capitals and the rest in a quiet serif, in brown ink, written on a scroll or plaque inside the picture. Wipe text on with a pen, and fix the speech scroll at bottom centre at one size.",
      "motion": "Run smooth with calm easing. Let each thing appear as it is made: shapes pop up, strokes are laid along their path, gold is laid dark then lit. Only the light, the hero and the camera move across the finished picture.",
      "transitions": "Join scenes with a continuous zoom, a push through a decorative frame, or a cut matching one round shape to another. End on the pull back to the whole painting, and never use page turns or dissolves.",
      "camera": "Move one flat camera with centre, zoom and a little roll. Pull out of a macro of leaf, follow a path through the picture, then hold while light rakes across gold.",
      "avoid": "Do not let shading creep in, and never use flat yellow for leaf. Do not keep gold lit all the time, and do not blow the climax out to a yellow-white blur."
    }
  },
  {
    "id": "paper-lantern",
    "name": "Paper-cut Lightbox",
    "nameCn": "纸雕灯影",
    "group": "Traditional Crafts",
    "logline": "Layers of cut card stacked in a shallow box and lit from behind, windows burning through the holes, shadows falling layer to layer.",
    "suits": [
      "Journeys and travel",
      "Farewells and anniversaries",
      "Places and their stories"
    ],
    "look": "clean",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "r3f",
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#07153E",
      "surface": "#0B2467",
      "primary": "#4364BA",
      "secondary": "#C8A57D",
      "accent": "#7D605E",
      "text": "#C8A57D"
    },
    "guide": {
      "essence": "Make every shot out of one object: a shallow box of six to nine parallel cut-paper sheets with a warm light behind them. Keep the box's edge in the picture, or put the lens inside; the stack, the backlight and the shadows stay the same. It is not flat paper-cut animation, and not a three-dimensional diorama.",
      "surfaceAndLine": "Cut each sheet as a crisp silhouette with holes punched clean through, one flat colour, a fibre grain, a warm rim on top and a dark band below. Let the light bleed through as a cloudy translucency, and cast soft shadows from every layer onto the layers behind.",
      "colour": "Brightness from back to front is the depth: back layers light and translucent, front layers nearly black. Make the background the deepest back sheet, the surface the mid layers, the secondary the dark front layer, the primary the warm light itself, the text a warm off-white, and the accent one saturated colour for the story's subject.",
      "typography": "Words in the picture are paper: cut titles as strips grown from an anchor edge, in a serif. Keep captions warm off-white on the darkest band at the bottom.",
      "motion": "Everything moves like paper on a stick: sheets slide, rotate about a pivot, scale in from nothing, or light up, never squashing or bending. The big motion is light: the source comes up, then each layer's translucency in a stagger, then the windows.",
      "transitions": "Join scenes with the lamp and the stack: a slow dissolve, an iris, the light going off and coming back on, or a near sheet closing like a curtain.",
      "camera": "The box is shallow, so keep moves short: a slow dolly in, a dolly out for scale, a rack of focus between layers, a lateral travel with parallax.",
      "avoid": "Never flatten the box with a pale front sheet or by turning the cast shadows off. Keep every glow clear of lettering, and captions off lit windows."
    }
  },
  {
    "id": "papercut-red",
    "name": "Red Paper-cut",
    "nameCn": "红色窗花剪纸",
    "group": "Traditional Crafts",
    "logline": "Jointed red paper cut-outs on paper grounds, where the cut is the drawing and every hole is where the light gets in.",
    "suits": [
      "Lunar New Year",
      "Festive greetings",
      "Folk tales"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#38396A",
      "surface": "#484988",
      "primary": "#E38767",
      "secondary": "#CE5E61",
      "accent": "#878DBD",
      "text": "#DBD2DC"
    },
    "guide": {
      "essence": "Everything on screen is a piece of paper cut with scissors and laid flat on another sheet. There is no painting, no gradient and no drawn outline: detail and expression come only from what was cut away. Red paper is the hero material and the grounds are paper too. Keep the paper front-lit and opaque, so this is not shadow puppetry, and not flat vector art.",
      "surfaceAndLine": "Give every piece a neutral grain inside its own shape, with the holes staying holes. Cut each silhouette as a polyline with a slight slow wobble, a light rim at the upper left, a dark rim at the lower right and a tight soft shadow below. Inset a thin slit just inside each figure's outline so red reads against red, and never cut a ring that would drop its centre out.",
      "colour": "Primary is deep festive red, and depth comes from paper tones one step apart rather than shading. Keep background and surface in a different paper family from the hero, a light sheet by day or one dark dyed family by night. Text is a cream ink on paper, and the accent is a gold foil saved for one late moment.",
      "typography": "Cut titles as letters whose counters are real holes, popping in letter by letter in hard steps. Put captions on a paper banner in the world, darker than the picture's reds, with serrated edges and a sturdy serif.",
      "motion": "Step characters in hard poses at twelve frames a second and keep camera, light and flying scraps smooth. Pin pieces at rivets and animate them as a jointed rig, with tiny eases and a one-frame overshoot where something pops. Fold a flap in strips, darkening as it stands up, and let an unfold snap open on a beat.",
      "transitions": "Change scenes with a paper action: a fold, a page turn, a sheet peeling off, a cut running through the frame. Overlap the outgoing and incoming actions so no blank frame appears, and never dissolve.",
      "camera": "Keep every layer parallel to the screen and build depth from parallax and paper tones, never from perspective. Use a locked flat front view for an emblem, a slow pan across layers for a world, and a top-down view when the craft is the plot.",
      "avoid": "Red on red reads as one blob, so change the ground family and inset the contours on overlaps. Do not let a fold flatten into a sliding card. Add no film grain, because the paper fibres are the texture."
    }
  },
  {
    "id": "shadow-puppet",
    "name": "Shadow Puppetry",
    "nameCn": "皮影戏",
    "group": "Traditional Crafts",
    "logline": "Translucent carved hide figures pressed against a lit cotton screen, glowing like stained glass in lamplight.",
    "suits": [
      "Myths & folklore",
      "Heritage",
      "Festivals"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "illustration"
    ],
    "palette": {
      "background": "#321208",
      "surface": "#5A200E",
      "primary": "#FCF2C6",
      "secondary": "#CEB37B",
      "accent": "#967648",
      "text": "#FCF2C6"
    },
    "guide": {
      "essence": "A white cloth screen lit from behind by oil lamps, with flat figures cut from translucent dyed hide. All colour is transmitted light: dyes glow, carved holes shine brightest, overlaps darken by themselves. It is live theatre, not animation: the cloth flickers, puppets tremble, thin rods show as grey lines. It is not a black silhouette film, because colour is the second character.",
      "surfaceAndLine": "Treat each frame as lamplight multiplied through hide and cloth: start white, draw every piece as a multiply, and let holes stay bright. Carve by density, leaving thin strips and cutting most of the area away in crescent rows and lattices. Build a figure from eight to twelve jointed pieces with visible rivets.",
      "colour": "Every colour is a dye filtering warm lamplight, so holes are the brightest value. Background is the lit cloth, surface the raw undyed hide, primary and secondary the two strongest dyes, accent a third dye for what matters, text the ink of outlines. Brightness is how many lamps are lit, and night is fewer lamps, not added blue.",
      "typography": "Let words belong to the theatre: a lacquer placard, or letters cut out of hide so they glow. Set them in a classical serif, cream on dark, and make titles puppets too, pressed on and lifted off.",
      "motion": "Keep puppets and camera continuous, and step only swapped pieces like fire and water. Put a slow tremor on every figure, and let plumes and tassels swing as damped pendulums. Phrase it operatically: a shuffling run, a hop, then a frozen pose on a percussion accent.",
      "transitions": "Change scenes by the stage's own means: lamps dimming, a blurred pillar sweeping the cloth, or a flash to warm white. A strip of scenery lifted to reveal another carries a change of place.",
      "camera": "Keep the cloth and frame still and move only the view: sit in the audience, or push through the frame onto the cloth. Turn round to the mirrored back view when the point is who pulls the strings.",
      "avoid": "Flat clip-art shapes with too little openwork kill it: thicken the carving and outline every region. Pale thin pieces vanish against bright cloth, so make anything slender dark. Radiating shapes read as saw blades unless a flame gets a fat base and a hooked tip."
    }
  },
  {
    "id": "stained-glass",
    "name": "Stained Glass",
    "nameCn": "彩色玻璃窗",
    "group": "Traditional Crafts",
    "logline": "A stained-glass window in a dark stone hall, alive only where the sun touches it; light is the clock and the camera.",
    "suits": [
      "Legends",
      "Heritage",
      "Holiday stories"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d",
      "r3f"
    ],
    "palette": {
      "background": "#080808",
      "surface": "#1F1F1F",
      "primary": "#5E6887",
      "secondary": "#5E5150",
      "accent": "#59C061",
      "text": "#959DB5"
    },
    "guide": {
      "essence": "A medieval stained-glass window seen from inside a dark stone hall, alive only where the sun touches it. Glass has no light of its own: a pane glows when the sun is behind it and throws a coloured copy onto the flagstones. Light is the clock, the camera and the story. Keep the craft and leave the religion out; glass transmits where mosaic reflects.",
      "surfaceAndLine": "Build every picture from cut pieces of coloured glass in a near-black lead network, one colour to a piece. Texture every piece with streaks at its own angle and darker aged edges beside the lead, and paint faces and folds in translucent brown with a stippled wash.",
      "colour": "Let two hues carry the picture, one deep and one hot, with three or four more as small touches. Background is the dark stone, surface the warm grey ashlar and lead, primary the deep hue, secondary the hot one, accent a small pale gold. The sun's colour is the clock.",
      "typography": "Cut titles as incised Roman capitals in the stone, revealed by a moving band of light. Spoken lines unfurl on a parchment ribbon near the bottom in dark ink, once the ribbon is mostly open.",
      "motion": "Step the figures: they move piece by piece, rigidly, at a third of the frame rate, while light, camera and dust move every frame. Glass never bends or morphs, so a face changes expression by swapping the piece. Figures freeze when the light leaves their pane.",
      "transitions": "Let the moving band of light carry one scene into the next, or tilt down a shaft to the coloured patch on the floor. A crack and its re-leading joins two states without a cut. Never dissolve or wipe.",
      "camera": "Truck sideways with the band of light for time passing, lock on a single pane for the moment that is now, and pull back to the whole window for the summary. Rack between a lit pane and a dark one for before and after.",
      "avoid": "Do not let flat fills and a regular cut pattern turn this into clip-art: hand-cut the pieces, texture each one, paint heavily in brown. Keep the tone mapping hue-preserving, or deep blues go pastel. Blur and halo the floor patch."
    }
  },
  {
    "id": "ukiyoe",
    "name": "Ukiyo-e",
    "nameCn": "浮世绘",
    "group": "Traditional Crafts",
    "logline": "Every shot is a woodblock print: flat colour blocks slightly out of register, carved key lines, wiped skies, visible paper.",
    "suits": [
      "Travel",
      "Japanese culture",
      "Poetry"
    ],
    "look": "hand-drawn",
    "fontFamily": "Georgia",
    "sceneTypes": [
      "remotion-2d"
    ],
    "palette": {
      "background": "#BFA87E",
      "surface": "#B49867",
      "primary": "#685220",
      "secondary": "#233652",
      "accent": "#943860",
      "text": "#131F2E"
    },
    "guide": {
      "essence": "Each shot is a complete woodblock print: warm paper, a thick and thin ink border, flat colour printed from separate blocks, a black key line on top, a title slip and a red seal. The world is flat on purpose, its depth built from stacked horizontal layers, mist bands and bold cropping. Never reproduce a specific famous print or its composition. Not vector illustration with a paper overlay, and not cel shading with light on forms.",
      "surfaceAndLine": "Draw each colour group as its own block and composite it a couple of pixels out of register with the key line, a different direction per block. Texture every block with woodgrain, uneven rubbing streaks and fine specks, strongest in sky and water, and lay paper fibres over the finished sheet. Build wiped sky gradients per pixel, with a top edge that wanders by slow noise, and keep key lines tapered at both ends.",
      "colour": "Work from six to nine flat hues, each its own block over the paper ground, with no gradients except the wiped skies. Background is the paper, which is also the white for foam, snow and blank sky, surface the pale far layers, text the ink of the key block. Let primary and secondary be the dominant hue family of sky and water plus one earth or green, and keep the red accent rare.",
      "typography": "Keep words on the print as physical slips, never floating type: a horizontal cream caption slip with a border and a small red seal, and a vertical slip for the view title. Set them in a dark serif, centred low, clear of ground lines and figures.",
      "motion": "Prints are still, so most of the frame does not move and each view has one or two small actions. Step figures and nature at eight frames a second, rain and fast water at twelve, and keep the camera smooth. Reveal a print by printing it: each block appears behind a diagonal sweep with a noisy edge, sliding a few pixels into register as it lands.",
      "transitions": "Slide the camera from one sheet to the next as if unrolling a scroll, print the next view in block by block, or cut to a blank sheet for a held breath. No cross-dissolves and no three-dimensional flips.",
      "camera": "Move over the prints and between them, never rotating within one. Hold a locked frame on a sheet to be read, slide right to left for travel, push very slowly toward a window to narrow attention, and pull back from one sheet to many.",
      "avoid": "Do not let a sky show vertical seams, and do not over-speckle until dark areas look like sandpaper. Do not draw a perspective grid, which looks digital at once; keep the layers parallel, flat and slanted. Do not use white pigment where the paper should be the white."
    }
  }
];
