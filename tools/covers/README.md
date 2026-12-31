# Covers

The pictures for field notes, the four projects without a live site and the six services are rendered here, not photographed: objects in polished steel, gunmetal black and one band of red lacquer on a mirror floor, ray-marched in one WebGL2 fragment shader (`render.html`) and captured from a headless Chrome.

| File | What it does |
| --- | --- |
| `render.html` | The shader and `window.renderScene(options)`, which returns a PNG data URL. 21 scenes, three grounds (ink, paper and stone; `jobs.py` still calls them `INK`, `CHALK` and `PEACH`). |
| `jobs.py` | Every cover the site uses: scene, ground, camera. Also the alt text for each scene. |
| `render.mjs` | Opens `render.html` in a running Chrome and writes one PNG per job. |
| `finish.py`, `post.py` | Halation, grain, resize, and WebP files written into `public/media/`. |

Needs Chrome, Node 22 or later, and Python 3 with Pillow and NumPy.

## Rendering

```sh
# 1. A headless Chrome with a debugging port (leave it running)
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --remote-debugging-port=9333 \
  --user-data-dir=/tmp/covers-chrome --use-angle=metal about:blank

# 2. The job list, and the alt text per cover
python3 tools/covers/jobs.py final /tmp/covers.json /tmp/cover-alts.json

# 3. Render (the last argument is an optional regex on the cover name)
node tools/covers/render.mjs 9333 /tmp/covers.json /tmp/covers-png "^dead-letter"

# 4. Finish and write public/media/notes/<slug>.webp, <slug>-s.webp and public/media/specimens/*.webp
python3 tools/covers/finish.py /tmp/covers.json /tmp/covers-png public
```

`jobs.py preview …` makes 600px drafts in a few seconds each, which is the quick way to try a camera or a colour. A full-size cover takes 5 to 40 seconds, except the spring (scene 13), which takes about 17 minutes at the `tiles=384` it needs; one note uses it. Do not use the same Chrome for anything else while it renders: a second tab can drop the GPU context. `render.mjs` skips covers that already have a PNG, so a run that stopped can be started again.

## A cover for a new note

1. Add a line to `notes` in `jobs.py`: `job("<post slug>", <scene>, INK | CHALK | PEACH, az=…, el=…, dist=…)`. The scenes are listed in `ALT` in the same file. Every ink cover has the same faint red glow behind it; the glow colours some older lines still pass are ignored.
2. Render and finish as above, with the slug as the regex.
3. Add the slug and its alt text to `src/content/covers.ts`.

Until then the note borrows another note's cover (`coverOf` in `src/lib/posts.ts`).
