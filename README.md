# Khmer Wordle · game.sunsovisal.com

The games website and the Khmer Wordle game. Only the `public/` folder goes online.

```
khmer-wordle/
  public/             upload this folder to Cloudflare Pages
    _headers          security headers Cloudflare adds to every page
    index.html        home page that lists the games
    assets/           home page fonts and scripts
    og-image.png      link preview image for the home page
    favicon.png, apple-touch-icon.png
    khmer-wordle/     the game
  tools/              build scripts, word sources and the game's README (not uploaded)
  README.md
```

Each game is its own folder inside `public/`, so it gets its own address: `game.sunsovisal.com/khmer-wordle/`. To add a game later, put its folder next to `public/khmer-wordle/` and add a card for it in `public/index.html` (copy the `<li>` for Khmer Wordle).

The home page and the games share the language and light/dark choice, because they're on the same site.

For how the game works, rebuilding the word lists and the pixel fonts, see `tools/README.md`.

## Try it on your Mac

```
cd ~/Documents/khmer-wordle/public
python3 -m http.server 8000
```

Open http://localhost:8000 for the home page and http://localhost:8000/khmer-wordle/ for the game.

Finder sometimes creates hidden `.DS_Store` files. They aren't part of the site; delete them before uploading if they appear.
