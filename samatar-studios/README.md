# Samatar Studios: 3D gallery (concept)

A gallery you walk through: a front door, a foyer with three doors, and a room each for portraits, brands and travel.

- `index.html`: the page and its styles.
- `pictures.js`: one line per picture. `P('Name', 'camera file', 'photo address')` for portraits, `B('Shoot', [['camera file', 'photo address'], ...])` for brands, `T('camera file', 'photo address')` for travel. An optional last number is the shape (width / height) when a picture is not upright 2:3. A frame without a photo address shows a name card.
- `gallery.js`: the building, the walking and the cards, in sections (head, walls, room, foyer, walk, page, store, start). This file is the source; edit it directly.
- `vendor/three.min.js`: three.js r160. `fonts/`: Shrikhand, Bitter, IBM Plex Mono.
- `photos/`: each photo comes in up to three sizes. `p01.jpg` hangs in the room, `p01-s.jpg` is the light copy a phone hangs, and `p01-l.jpg` (2,000 px on the long side) is loaded for the one picture you step up to. Portraits and brands have all three, made from the 2,500 px files of samatarstudios.com.
- `photos/travel/`: the travel photographs are still screen captures from samatarstudios.com (about 900 × 1,350 px) and have no large copy. With the original files: save each as `t01.jpg` … `t20.jpg` at 1,600 px, a `-s.jpg` at 900 px and a `-l.jpg` at 2,000 px, and add `travel\/t\d\d` to the `big()` line in `pictures.js`.

Links: `#foyer`, `#portraits`, `#brands`, `#travel` open that place directly.

## On samatarstudios.com (Squarespace)
The studio's own site shows this gallery full screen on its home page. In Squarespace that is one page ("Gallery") whose
settings > Advanced > Page Header Code Injection holds the code in `squarespace-embed.html`. That code hides the Squarespace
page, loads this folder's `index.html?site=1` in a frame, and keeps the address (`#portraits` and so on) in step both ways.
With `?site` in the address, or inside a frame, the page does not send the concept visit ping.

- Change a picture, a name or the contact details: here, in `pictures.js` and `photos/`. The site follows on the next load.
- Take the gallery off the site: in Squarespace set another page as the homepage (the old one is still there as "Work").
- Inside the Squarespace editor the Gallery page looks empty. That is on purpose, so it stays a normal page you can edit.
