# Samatar Studios: 3D gallery (concept)

A gallery you walk through: a front door, a foyer with three doors, and a room each for portraits, brands and travel.

- `index.html`: the page and its styles.
- `pictures.js`: one line per picture. `P('Name', 'camera file', 'photo address')` for portraits, `B('Shoot', [['camera file', 'photo address'], ...])` for brands, `T('camera file', 'photo address')` for travel. An optional last number is the shape (width / height) when a picture is not upright 2:3. A frame without a photo address shows a name card.
- `gallery.js`: the building, the walking and the cards, in sections (head, walls, room, foyer, walk, page, store, start).
- `vendor/three.min.js`: three.js r160. `fonts/`: Shrikhand, Bitter, IBM Plex Mono.
- `photos/travel/`: the travel photographs, as screen captures from samatarstudios.com.

Links: `#foyer`, `#portraits`, `#brands`, `#travel` open that place directly.
