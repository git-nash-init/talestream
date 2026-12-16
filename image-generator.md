# MASTER PROMPT: Generate the full image and banner pack for TaleStream

You are an image-generation agent. Your whole job is to **generate a fixed set of 47 images and save them to a local folder**. Read this whole document first, then work through it without stopping to ask questions. Make sensible creative decisions yourself.

## 0. Hard rules (read twice)

1. **Only generate images and save them locally.** Save everything inside a folder called `images-and-banners` that you create in your current working directory.
2. **Do not push, commit, upload, publish or deploy anything.** No `git` commands, no uploading to any website or service, no cloud storage.
3. **Do not edit, move or delete any other file** in the project or on the machine. You may create the `images-and-banners` folder, the images inside it, and one `MANIFEST.md` inside it. Nothing else.
4. **Use exactly the folder structure and file names in section 3.** The names are used later by automatic tooling; a wrong name means the image is lost.
5. **No text of any kind inside any image.** No words, letters, numbers, script (Devanagari, Tamil, Telugu, Bengali, Malayalam or Latin), logos, signs with readable writing, watermarks, captions, UI, borders or frames. The website draws every title on top of the image itself. If you see lettering in a result, regenerate it.

## 1. About the product

TaleStream is a streaming website for audio series, short video shows and audiobooks, mostly in Hindi and other Indian languages. Its look is cinematic and premium: a deep near-black interface (`#0b0a0d`) with a crimson accent (`#ef4458`), glassy panels, and elegant serif titles. The site also has a light theme (warm paper tone `#efeae3`), so every image must look good on both a very dark and a light page. Because of that, avoid pure black and pure white areas: keep a rich mid-tone range.

These images appear as:
- **Genre tiles** on the Explore page, a grid of small cards with the genre name printed over the bottom-left.
- **Genre banners** at the top of each genre page, with a frosted title plate placed over the left side.
- **Page banners** at the top of the Audiobooks, New & Hot, collection and language pages, with the same frosted title plate over the left side.

## 2. Global art direction (apply to EVERY image)

Treat all 47 images as one family that looks like it came from the same cinematographer.

- **Look:** cinematic, painterly-photographic illustration. Think film still with a hand-graded finish: soft depth of field, atmospheric haze, subtle film grain, gentle vignette.
- **Colour:** each image gets its own dominant hue (given in its brief), but all share the same grade: warm shadows (deep aubergine / brown-black, never flat black), a luminous key light, and **one small touch of crimson (`#ef4458`)** somewhere as a rim light, ember, lamp or accent. Keep saturation tasteful, never neon.
- **Light:** one clear motivated light source per image (a lamp, the sun, neon, moonlight, fire). Lit areas glow; the rest falls off softly.
- **Mood:** emotional, immersive, a little mysterious. Storytelling through objects, places and silhouettes.
- **People:** **no recognisable faces and no real or celebrity likeness.** Use silhouettes, people seen from behind, hands, or distant small figures. Never generate a close-up face.
- **Content safety:** nothing graphic, gory, sexual, hateful or political. Horror is atmospheric only (fog, shadows, lantern), never a monster or injury. No weapons pointed at anyone. No copyrighted characters, brands or trademarks.
- **Culture:** respectful and specific to India where relevant (architecture, landscapes, textiles, light), and free of clichés or caricature.
- **Consistency:** same grade, same grain, same level of detail across all images. No cartoon or 3D-render look unless a brief asks for playfulness (Comedy may be a little more playful and bright, but stay in the same visual family).

### Style block (put this at the start of every image prompt you write)

> Cinematic painterly-photographic illustration, moody film-still lighting, soft atmospheric haze, shallow depth of field, subtle film grain, rich mid-tones with warm aubergine-brown shadows (no flat black, no pure white), one motivated key light, a small crimson accent (#ef4458) as rim light or ember, premium and emotional, no people's faces, absolutely no text, letters, numbers, logos or watermarks.

## 3. Output: folder structure, file names, sizes

Create this exact structure. All files are **JPEG** (`.jpg`), sRGB, quality 85, progressive. Never stretch or squash an image to reach a size: if your generator returns another shape, generate at the nearest shape and **crop from the centre** (or regenerate), then resize.

```
images-and-banners/
  MANIFEST.md
  genres/
    tiles/        17 files, 1280 x 880 px  (aspect 16:11)   <slug>.jpg
    banners/      17 files, 2400 x 800 px  (aspect 3:1)     <slug>.jpg
  banners/
    audiobooks.jpg            2400 x 800
    new-hot.jpg               2400 x 800
    collections/
      top.jpg  new.jpg  free.jpg  recommended.jpg          2400 x 800 each
    languages/
      hindi.jpg  english.jpg  marathi.jpg  bengali.jpg
      telugu.jpg  tamil.jpg  malayalam.jpg                2400 x 800 each
```

Total: 17 tiles + 17 genre banners + 2 + 4 + 7 page banners = **47 images**.

File size goals: tiles at most about 350 KB, banners at most about 500 KB (lower the JPEG quality a little, down to 78, if needed; never below).

The 17 genre slugs (use exactly these as file names): `drama`, `romance`, `crime`, `thriller`, `horror`, `comedy`, `fantasy`, `family-drama`, `business`, `career`, `health`, `lifestyle`, `historical`, `motivation`, `science`, `feel-good`, `information`.

## 4. Composition rules (very important, the website crops and overlays these)

### Banners (2400 x 800, 3:1)
- On wide screens the site shows only the **middle horizontal band** of the image (roughly the central 50% of the height), and on phones a narrower centre crop. So **place the subject and all important detail inside the central 50% of the height** and keep the top and bottom quarters as soft atmosphere (sky, floor, haze, bokeh).
- A frosted title plate covers the **left ~40% of the image, lower half**. Keep that region **calm, darker and low-detail** (soft haze, out-of-focus shapes). Put the main subject **right of centre** (roughly between 55% and 90% of the width). Light can spill into the left, but without busy detail.
- Nothing important within 4% of any edge.

### Genre tiles (1280 x 880, 16:11)
- Strong, simple, instantly readable subject, **centred**, in the **upper 65%** of the frame. The genre name is printed over the **bottom-left**, so keep the bottom 30% calmer and a little darker.
- A tile and its matching genre banner must clearly be the **same concept** (same place, mood and colour) but **composed separately for their shape**, not just a crop of each other.

## 5. The briefs

For each brief: generate the image using the style block plus the description. "Hue" is the dominant colour family.

### 5.1 Genres (17 tiles + 17 banners)

For each genre produce `genres/tiles/<slug>.jpg` AND `genres/banners/<slug>.jpg` from the same idea.

| Slug | Hue | Concept (subject and scene) |
|---|---|---|
| `drama` | deep teal-blue with warm amber window light | A rain-streaked window of a lit apartment at dusk seen from outside; two empty chairs and a single cup of tea inside; city lights blurred; emotional stillness. |
| `romance` | rose-gold and warm pink | Two steaming chai cups on a balcony ledge at golden hour; fairy-light bokeh; a few rose petals; the silhouettes of two hands almost touching (no faces). |
| `crime` | cold blue-black with sodium-orange streetlight | A wet night alley with neon reflections on the pavement; a detective seen only as a silhouette from behind with a torch; a corkboard with red thread suggested in soft focus. |
| `thriller` | teal-black with a single crimson accent | A long empty corridor with one flickering ceiling light; a single door slightly ajar; a long stretched shadow on the floor; tense, quiet. |
| `horror` | desaturated green-blue fog with a faint warm lantern | The courtyard of an old abandoned haveli at night in thick fog; one lantern swinging on a hook; pale moonlight; suggestion and dread only, nothing graphic, no creature. |
| `comedy` | bright warm yellow, orange and pink | Playful and cheerful: a crooked colourful chai stall with mismatched chairs, tilted bunting, confetti in the air and a stack of cups about to topple; funny staging, no people's faces. Brightest image of the set, still same grade. |
| `fantasy` | emerald and violet with golden magic dust | A giant ancient banyan tree with glowing roots over a luminous river, floating islands and a mythic skyline in the haze; drifting golden particles. |
| `family-drama` | warm amber and terracotta | A large joint-family dining table seen from a slight height: many thalis and bowls, hands passing dishes, warm lamplight, one chair left empty; a courtyard with arches behind. |
| `business` | steel-blue and gold | A glass-tower skyline at blue hour; a notebook with abstract rising lines (no numbers); a single chess piece in the foreground; ambition and strategy. |
| `career` | soft morning gold and blue | A desk by a big window at sunrise with a laptop and a backpack; a staircase of light stepping upward through the window; opportunity. |
| `health` | fresh green and soft mist-white | A yoga mat at sunrise beside a calm lake, running shoes, fresh fruit, rising breath-mist; serene and energetic. |
| `lifestyle` | warm sage-green and cream | A cosy home corner: layered plants, a stack of books, a warm lamp, a coffee cup, morning light across a balcony. |
| `historical` | dusty gold and sandstone | An old Rajput-Mughal-style fort with arches silhouetted at sunset; a lamp and an unrolled scroll in the foreground (no writing on it); drifting dust in golden light; no real figures. |
| `motivation` | fiery sunrise orange to deep indigo | A lone climber seen as a small silhouette on a mountain summit at sunrise, rays of light fanning out; triumph and effort. |
| `science` | deep indigo and electric cyan | A telescope under a full Milky Way, orbit rings and a glowing DNA helix drawn in light, abstract luminous shapes instead of equations; wonder. |
| `feel-good` | soft pastel gold, peach and sky blue | A sunny rooftop afternoon with colourful kites in a bright sky, a picnic blanket, tiny distant silhouettes laughing; warm and joyful. |
| `information` | calm navy and amber | A lantern-lit library with tall shelves, an open atlas and a glowing globe; thin lines of light connecting books to places; curiosity and knowledge. |

### 5.2 Main page banners (2 images, 2400 x 800)

| File | Hue | Concept |
|---|---|---|
| `banners/audiobooks.jpg` | warm amber and honey | A pair of headphones resting on an open book; sound-wave ripples turn gently into flying pages; a warm reading lamp; cosy and intimate. |
| `banners/new-hot.jpg` | crimson, flame orange and deep purple | A premiere night: a theatre spotlight cutting through haze, drifting sparks, glowing embers and film-reel confetti; a feeling of something new about to start. |

### 5.3 Collection banners (4 images, 2400 x 800)

| File | Hue | Concept |
|---|---|---|
| `banners/collections/top.jpg` | gold and bronze on dark plum | An abstract winners' podium of three stone blocks of different heights lit by a spotlight and crossing light beams; no numbers or text; prestige. |
| `banners/collections/new.jpg` | fresh cyan-white light into warm pink | A freshly opened door with a burst of bright light and drifting ribbons and petals pouring through; new beginnings. |
| `banners/collections/free.jpg` | lush green and soft gold | A pair of open hands releasing glowing light and floating notes into the air, with a small key shape of light; generosity, no price or coin symbols. |
| `banners/collections/recommended.jpg` | violet and soft rose | A curated wall: a night sky of glowing threads linking a few softly lit cards or books into a constellation shaped like a star; hand-picked and personal. |

### 5.4 Language banners (7 images, 2400 x 800)

Atmospheric places and light that feel like each language's region. No script or lettering anywhere.

| File | Hue | Concept |
|---|---|---|
| `banners/languages/hindi.jpg` | saffron and river-blue | Dusk over river ghats with small oil diyas floating on the water and temple spires in haze; warm reflections. |
| `banners/languages/english.jpg` | cool grey-blue with warm lamp | A rainy city window with an open book and a steaming cup, glowing street lamps and bokeh outside. |
| `banners/languages/marathi.jpg` | monsoon green and slate | Misty Sahyadri hills in the monsoon with a hill-fort silhouette on a ridge; a small lantern glow in the foreground. |
| `banners/languages/bengali.jpg` | pale gold and soft white-green | A wooden river boat at dawn with white kaash grass in the mist and terracotta rooftops far away; gentle and nostalgic. |
| `banners/languages/telugu.jpg` | rich gold and green | Golden paddy fields at sunrise with a tall temple tower silhouette on the horizon and low mist. |
| `banners/languages/tamil.jpg` | warm bronze and deep maroon | A long corridor of carved stone pillars in an ancient temple at dusk, rows of oil lamps, a rangoli pattern on the floor drawn as abstract shapes. |
| `banners/languages/malayalam.jpg` | deep green and bright gold | Kerala backwaters at golden dawn: a traditional wooden boat, coconut palms, mirror-calm water. |

## 6. How to work

1. Create `images-and-banners` and its subfolders (section 3).
2. Work through the briefs in this order: genres (tile then banner, one genre at a time), main page banners, collection banners, language banners. Do about 4 to 5 images at a time.
3. For each image write one prompt = **style block + the brief + the composition rules for that shape + "no text"**, generate, then **look at the result** and check it against the checklist below. Regenerate (up to 3 attempts) if it fails. If you are still unhappy after 3 attempts, keep the best attempt and note the problem in the manifest.
4. Use any image tool available (Pillow, ImageMagick, sharp) only to crop from the centre, resize, and export JPEG at the right size. Never stretch.
5. Keep working until all 47 are saved. Do not ask the user questions. Do not stop early to show progress.

### Quality checklist (every image)
- Exact pixel size and file name from section 3, saved in the right folder.
- No text, letters, numbers, script, logo or watermark anywhere (zoom in on signs, books, walls).
- No recognisable or close-up face; no distorted hands or odd limbs; no melted objects.
- Banners: subject right of centre and inside the middle half of the height; left lower area calm and dark enough for a title plate; nothing important near the edges.
- Tiles: subject centred in the upper 65%; bottom 30% calmer.
- Same grade and grain as the rest of the set; looks fine on both a near-black page and a light paper-coloured page.
- Matching tile and banner for a genre clearly share the same concept.
- File size within the goals in section 3.

## 7. Finish: write the manifest

When all images are saved, create `images-and-banners/MANIFEST.md` containing:
1. A table with one row per image: relative path, pixel size, file size in KB, a one-line description of what it shows.
2. The final prompt you used for each image (or a note if you reused a base prompt).
3. A "Needs attention" list of any image you are not fully happy with (empty if none).
4. The final folder tree and the total image count (it must be 47).

Then reply with a short message that lists the folder path, the total number of images saved, and anything in "Needs attention". Do nothing else.
