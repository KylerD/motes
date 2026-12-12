# Original scene paintings

The PNG files here are the masters. They are not served. Since 9 October 2026 they live in `art/scenes/` (they were in `public/scenes/`, and the sidecars and the metadata embedded in each PNG keep the paths as they were when it was made).

Every image Motes serves is made from them, with no generation step:

1. `scripts/finish.py` gives each master the **Motes finish** and writes two tiers to `.cache/scenes/finished/`. The finish is a painting pass in code, with the same steps for every painting: a generalised Kuwahara brush that turns detail into soft dabs of paint, one shared set of inks (chroma eased, indigo for the darkest tone and warm paper for the lightest), a soft glow round the lights and a faint paper grain. Kyle chose it ("gouache, light") from a look test on 9 October 2026 and asked for it 20% lighter. Since 12 December 2026 four paintings also carry a colour key of their own beneath those shared steps, which their seasonal versions take too: Neon rain's arrival keeps more of its cobalt and pink, and the evenings of the station, Golden hour and The last chapter each take thin washes (cold blue-white and tobacco timber; bottle-green woods and pond under an apricot horizon; petrol water and a silver path). A painting with no key is finished exactly as before. The script's header records the settings and the looks that were tried and declined.
   - **Base** is the master's own 1672 width.
   - **Full** is 3840 wide. The master is upscaled four times with **Real-ESRGAN** (`realesrgan-x4plus`, through the portable `realesrgan-ncnn-vulkan` v0.2.5.0 build; BSD-3-Clause; https://github.com/xinntao/Real-ESRGAN), run locally, then downsampled with Lanczos and finished at that width. The brush smooths over the upscaler's invented micro-detail. The model was chosen by eye against `realesrgan-x4plus-anime`.
2. `scripts/encode-scenes.mjs` encodes, from the finished PNGs:
   - the `.avif` and `.webp` copies of both tiers in `public/scenes/` (`<name>` and `<name>@3840`);
   - `thumbs/` for the place list;
   - `og/`, the link-preview cards, which blend each arrival painting into its evening painting from left to right and add the Motes wordmark;
   - `made/`, the pictures on How Motes is made.

Run both whenever a master changes: `uv run scripts/finish.py && node scripts/encode-scenes.mjs`.

Four original paintings generated with the built-in image generation tool for Motes: the rooftop and meadow on 6 September 2026, the station and reading room on 17 September 2026. The user's supplied screenshots served as mood and style references, not runtime assets. All finished paintings are local project assets. Water, weather, local light and small environmental events are drawn separately at runtime. The exact original prompts below and in the JSON sidecars are retained as provenance; the earlier prompts' cellular-light concept has since been removed from the application.

## Neon rain

Use case: stylized-concept. Asset type: original full-bleed environment painting for an interactive lofi web artwork, 16:9 landscape, ideally 2560x1440 or larger.
Input image 1 is a STYLE AND MOOD reference only: its saturated cobalt/cyan rainy city, electric pink light, dense hand-painted rooftops, layered atmospheric perspective, comforting illuminated windows. Create an original composition, no copied lettering.
Paint a secluded rooftop rain garden overlooking an immense blue-hour city. A small open-front tea shelter with glowing peach windows and magenta neon trim occupies the LEFT third, abundant wet plants climb its tiled roof, a hanging lantern illuminates a wooden chair with a sleepy dark cat curled on it. Beyond is a richly layered Japanese-inspired city of rooftops, wires, antennas and cyan/pink distant signs dissolving into luminous blue mist. Main foreground and center-right contains a very broad, still, dark teal reflecting pond inset in the roof terrace. Its open water must extend across the middle-lower composition (roughly x 24–86%, y 48–85%) and remain clear for animated points of light added by code. Dense ferns, stone edges and small pink flowers frame the far bottom corners. The scene feels viewed from inside this refuge at a comfortable human height, with a horizon in the upper third, NOT top-down or isometric.
Style: richly detailed hand-painted anime background / beautiful videogame environment concept art, cinematic lofi wallpaper. Intentional brush textures and confident silhouettes, lush atmospheric depth, bright cyan vs fuchsia light with warm amber refuge. Sophisticated bold colour, crisp focal detail in the shelter and softened city distance. No pixelation, no voxel/clay look, no photorealism. Paint wet surfaces and luminous reflections, but NO rain streaks, particles or bright dots; those will animate in code. No UI, title, watermark, logos, legible words or giant foreground character. Edge-to-edge finished illustration.

## Golden hour

Use case: stylized-concept. Asset type: original full-bleed environment painting for an interactive lofi web artwork, 16:9 landscape.
The reference is STYLE AND MOOD guidance only: brilliant golden wildflower meadow, cool teal atmospheric forest, painterly fantasy-game beauty, a restful feeling after a long journey. Create a different original composition.
Paint a secluded old stone sanctuary in a mountain meadow at late golden hour. On the LEFT third, a weathered arch with ivy and a low wall shelters an empty cloak draped over a wooden bench, a traveler’s pack and a sheathed sword resting beside it, suggesting someone has finally come home. No dominant human character. Thick sunlit golden grasses, oxeye daisies and pink wildflowers fill the foreground edges. Through the arch and beyond, deep teal pines and distant blue mountain silhouettes fall away into mist. A broad dark jade reflecting pool occupies the CENTER-LOWER image (x roughly 25–78%, y 62–92%), framed by irregular natural stone and meadow flowers. Keep its middle open and gently reflective for animated points of light added by code. A small old stone lantern rests at its far right edge. A graceful tree at the upper right filters enormous warm shafts of afternoon sunlight into the scene.
Comfortable human-level environmental composition with strong foreground, middle and distant layers, not isometric, not overhead, not a toy diorama. Exquisitely detailed painterly videogame fantasy environment / lofi illustration. Visible expressive brushwork in foliage, bold sun yellow and olive gold against cool petrol blue and teal; tiny bright flower accents. Radiant yet restful, no beige wash. The pond is calm. Do not paint bright floating dots, butterflies or moving particles: those will be animated by code. No UI, lettering, title, watermark, logos, photorealism, pixel art or clay rendering. Fully finished edge-to-edge landscape painting.

## Golden hour — dusk lighting state

`golden-hour-dusk.png` is a composition-matched lighting/weather edit of `golden-hour.png`, generated with the built-in image-generation tool on 21 September 2026. Both are 1672×941. The existing arch, bench, tree, shoreline and lantern stay in place while sunbeams give way to a luminous blue/lavender evening and warm lantern light. Fine painted textures and reflections vary slightly between the authored states.

The exact edit prompt and source metadata are in [golden-hour-dusk.png.json](golden-hour-dusk.png.json) and embedded in the PNG. Runtime code blends the sky, distance, clearing and pond at separate rates; particles and moving reflections remain code-driven. No image is generated during a visit.

## Last light station

An original snowbound mountain station, with warm cafe windows, a cup on the sill and a valley at dusk. Runtime snowfall, lamp light and steam animate the setting. Exact generation prompt: [last-light-station.png.json](last-light-station.png.json).

## The last chapter

An original coastal bookshop balcony, with a reading nook and a sunset over the bay. Water, steam, warm lamps and occasional distant birds animate the setting. Exact generation prompt: [the-last-chapter.png.json](the-last-chapter.png.json).

## Evening coverage — city, station and coast

Three composition-matched lighting edits were generated with the built-in image-generation tool on 22 September 2026. All original and edited images are 1672×941. The original paintings were the edit targets, with camera, landmarks, shorelines and sheltered foregrounds held in place. Fine painterly texture, clouds and reflections vary slightly between states.

| Place | Evening painting | Lighting direction and exact prompt |
| --- | --- | --- |
| Neon rain | [neon-rain-night.png](neon-rain-night.png) | Indigo clouds, a quieter violet city, local peach shelter light and deeper neon reflections. [Prompt and provenance](neon-rain-night.png.json). |
| Last light station | [last-light-station-night.png](last-light-station-night.png) | Pink alpenglow gives way to blue winter mountains and snow, with amber cafe, platform and village light. [Prompt and provenance](last-light-station-night.png.json). |
| The last chapter | [the-last-chapter-night.png](the-last-chapter-night.png) | Sunset gives way to a silver-blue bay, cool curtain and terrace, warm reading lamps and harbour windows. [Prompt and provenance](the-last-chapter-night.png.json). |

Runtime lighting uses separate sky, distance, foreground and water masks over about fifty minutes. The coastal sun and its reflection fade at the same rate. Rain, snow, steam, moving reflections and occasional events remain code-driven. Only the visited place loads its evening image; no artwork is generated during a visit. Each prompt is retained in its sidecar and embedded in the PNG.

## Halloween pairs (24–31 October)

Eight composition-matched seasonal paintings were generated on 7 October 2026 with the same built-in image tool (`image_gen.imagegen`, through Codex CLI 0.160.1). An earlier build drew jack-o'-lanterns over the paintings in code; it was rejected as stickers, so seasonal objects are painted.

- **Evening** (`<slug>-halloween-evening.png`): an edit of the place's evening painting. It adds candle-lit jack-o'-lanterns on painted surfaces, a harvest moon with a few bats, and autumn touches.
- **Arrival** (`<slug>-halloween.png`): that Halloween evening relit toward the place's own arrival painting, which is attached as a lighting reference only. The same jack-o'-lanterns keep their carvings, with no moon or bats.

All are 1672×941. A 50/50 blend of each against its source shows no doubled edges, so the existing masks, water polygons and crops apply.

| Place | Arrival | Evening | Seasonal touches |
| --- | --- | --- | --- |
| Neon rain | [neon-rain-halloween.png](neon-rain-halloween.png) | [neon-rain-halloween-evening.png](neon-rain-halloween-evening.png) | Orange paper lanterns along the eaves, red maple leaves, pumpkins on the veranda, steps and pond rim, a moon through the clouds |
| Golden hour | [golden-hour-halloween.png](golden-hour-halloween.png) | [golden-hour-halloween-evening.png](golden-hour-halloween-evening.png) | An autumn oak and fallen leaves, pumpkins by the bench, shore and lantern, a moon rising in the sunset gap |
| Last light station | [last-light-station-halloween.png](last-light-station-halloween.png) | [last-light-station-halloween-evening.png](last-light-station-halloween-evening.png) | An autumn wreath in the café window, pumpkins on the sill and snowy platform, a moon over the peaks |
| The last chapter | [the-last-chapter-halloween.png](the-last-chapter-halloween.png) | [the-last-chapter-halloween-evening.png](the-last-chapter-halloween-evening.png) | Pumpkins on the lantern block, books, wall and terrace, lanterns along the harbour, a moon above the bay's silver path |

Each image's exact prompt and provenance are in its JSON sidecar and embedded in the PNG. Only the visited place's pair loads, and only on a Halloween date.

## Midwinter pair (19–31 December)

Last light station alone keeps midwinter: someone at the café has made a paper chain out of old railway tickets and hung it inside the window, one end come loose, and a brown-paper parcel stands on the window ledge beside the cup, tied with the blanket's wool. The two paintings were made on 12 December 2026 with the same built-in image tool (`image_gen.imagegen`, through Codex CLI 0.177.1).

| Arrival | Evening |
| --- | --- |
| [last-light-station-midwinter.png](last-light-station-midwinter.png) | [last-light-station-midwinter-evening.png](last-light-station-midwinter-evening.png) |

- **Evening:** edits of the station's evening painting, from three briefs. Each edit sat on the evening painting with no shift, and each drifted somewhere else: a small lamp lost, a wall print reframed, a picture replaced. So only the objects were kept.
  - **The chain:** the first brief hung it across the top of the window. In the product that corner sits under the Motes logo, so a second brief hung it across the middle of the window, with a close-up of the first chain's links attached as a style reference only. The chain is from that edit, and only its right-hand loop and loose end: the left-hand loop ran off the edge of a 16:10 screen and hid a shaded lamp. The loop is laid a little lower than it was painted, so the small lamp on the café wall hangs clear above it.
  - **The parcel:** the first brief put it on the suitcase, where it hid the handle and sat under the page's headline on laptop screens. A third brief stood it on the window ledge beside the cup. The parcel is from that edit.
- **Arrival:** the chain is from a relight of the midwinter evening toward the station's arrival painting, attached as a lighting reference only. The parcel was not relit by the image tool: it is the evening's parcel, its colours scaled by how the ledge round it differs between the two everyday paintings, which is little, because the café window lights that ledge at both hours.
- **Laid over the masters:** `scripts/lay-objects.py` lays those objects over the everyday masters through feathered masks, following [last-light-station-midwinter.objects.json](last-light-station-midwinter.objects.json), which names each object, its mask and the edit it came from. Outside the chain and the parcel, every pixel of each midwinter painting is the everyday painting's, so the existing masks and crops apply and the parcel has the same outline in both states. The edits themselves are working files and are not kept.

Both are 1672×941. Each painting's exact prompt and provenance are in its JSON sidecar and embedded in the PNG. The pair loads only at the station, and only on a midwinter date.
