# ពាក្យ · Khmer Wordle

A daily Khmer word game for `game.sunsovisal.com/khmer-wordle/`. It's plain HTML, CSS and JS with no backend and no build step needed to play.

## Files

The game is in `public/khmer-wordle/`. This `tools/` folder is for building it and is not uploaded.

| File | What it is |
| --- | --- |
| `public/khmer-wordle/index.html` | The page |
| `public/khmer-wordle/style.css` | Styles, light and dark mode |
| `public/khmer-wordle/game.js` | Tile splitting, filtered keyboard, scoring, daily word, stats, share |
| `public/khmer-wordle/i18n.js` | All interface text in English and Khmer. Edit translations here |
| `public/khmer-wordle/theme-init.js` | Applies the saved theme and language before the page draws |
| `public/khmer-wordle/words.js` | Generated word lists (1,500 daily answers, scrambled, and about 29,000 allowed guesses) |
| `public/khmer-wordle/fonts/` | Self-hosted fonts (SIL Open Font License): Kantumruy Pro for the guesses and the answer, pixel fonts for everything else |
| `public/khmer-wordle/licenses/` | License notices for the word lists |
| `public/khmer-wordle/og-image.png`, `favicon.png`, `apple-touch-icon.png` | Link preview picture and site icons |
| `tools/build_words.py` | Rebuilds `words.js` |
| `tools/pixelate_font.py` | Makes the Khmer pixel fonts |
| `tools/sources/` | Word lists the script reads, with their licenses |

After changing `style.css`, `game.js`, `i18n.js`, `theme-init.js` or `words.js`, raise the `?v=` number on its line in `public/khmer-wordle/index.html` so browsers load the new version.

## How the game works

- Every word is split into tiles: one per consonant, vowel, sign and subscript. The main row follows the order you see on screen, so េ ែ ៃ come before their consonant. Subscripts go in the box under their consonant, shown as the full letter so ្ដ and ្ត can't be confused.
- The board's shape comes from the answer, and only words with the same shape can be guessed.
- The on-screen keyboard uses the iPhone Khmer layout (standard NiDA key positions), with ⇧ for the second layer and ឥឦឧ for rare vowels and signs. Keys that can't make a real word with the boxes already filled are greyed out, so every finished guess is a real word.
- Two-character keys such as ាំ and ុះ are left out, because each box holds one character. Players type ា and ំ separately.
- ្ works like it does when typing: it jumps to the box under the letter, and the next consonant goes there as a subscript.
- Everyone gets the same word each day. The order is fixed by a seed in the build script, and puzzle #1 is 27 Nov 2026 (set `EPOCH` in `game.js` to change that).
- The answer list in `words.js` is scrambled so it can't be read at a glance. This only stops casual peeking: someone who reads `game.js` can still unscramble it, which is true of any game without a server.
- The header has a language button (English / ខ្មែរ) and a light/dark button. The first visit follows the phone's language and theme. After that, the player's choices are remembered. Khmer mode also shows numbers in Khmer digits.
- Stats and today's progress are kept in the browser's localStorage.
- In the browser console, `KW.play("ក្មេង")` starts a game with any word, which is handy for testing.

## Change the word lists

Run these from the main `khmer-wordle` folder (the one that holds `public/` and `tools/`). The script writes `public/khmer-wordle/words.js`.

```
pip install khmer-nltk
python3 tools/build_words.py
```

Daily answers have to be a single noun, verb or adjective. With khmer-nltk installed, the script drops a word when:

- **it's really two words**: khmer-nltk splits it (ហើយដែល);
- **it isn't a noun, verb or adjective**: khmer-nltk tags it as something else (ដូចជា, ពីលើ), or it's a pronoun, counter or question word from the list in the script (ខ្ញុំ, គាត់, នាក់, នរណា);
- **it's a phrase**: it's a common word joined to a grammar word such as ឲ្យ, បាន, គ្នា or ខាង (ធ្វើឲ្យ, ដូចគ្នា, ខាងក្រៅ).

Every build writes `tools/answers-review.txt`: the 1,500 answers in frequency order, then each group of dropped words. The checks are automatic and not perfect, so skim it:

- A bad answer (a piece of a longer word, a name, anything odd): add it to `tools/sources/exclude.txt`.
- A good word that was wrongly dropped: add it to `tools/sources/include.txt`.

Then run the script again. Both files take one word per line. Excluded words can still be typed as guesses.

Useful options:

- `--answers 2000` changes how many daily answers are kept.
- `--min-tiles 4 --max-tiles 6` sets the word length in tiles.
- `--pos n,v` changes which parts of speech are allowed (`n` noun, `v` verb, `a` adjective).
- `--corpus texts/*.txt` adds words from your own Khmer text. khmer-nltk splits the text into words and the counts are added to the frequency list.

Changing the answers reshuffles the daily order, so do it before launch. After rebuilding, raise the `?v=` number on the `words.js` line in `public/khmer-wordle/index.html`.

## Pixel fonts

There's no open-source Khmer pixel font, so `tools/pixelate_font.py` makes one. It redraws every letter of an existing font on a 16 px grid out of square pixels and keeps the font's shaping rules, so subscripts and vowels still stack correctly.

- `public/khmer-wordle/fonts/peak-pixel-khmer.woff2` is made from Kantumruy Pro (all UI text and keys).
- `public/khmer-wordle/fonts/peak-pixel-display.woff2` is made from Moul (the ពាក្យ title).
- English text uses Pixelify Sans.

To change the look, rebuild with a different grid (smaller = chunkier pixels) or threshold (lower = thicker strokes):

```
pip install fonttools brotli freetype-py
F=public/khmer-wordle/fonts
python3 tools/pixelate_font.py $F/kantumruy-pro-khmer-400-normal.woff2 $F/peak-pixel-khmer.woff2 --grid 16 --threshold 90 --name "Peak Pixel"
python3 tools/pixelate_font.py tools/sources/moul-khmer-400-normal.woff2 $F/peak-pixel-display.woff2 --grid 16 --threshold 110 --name "Peak Pixel Display"
cp $F/peak-pixel-*.woff2 public/assets/fonts/     # the home page uses them too
```

The new fonts have new names because the Open Font License doesn't let changed fonts keep the original name.

## Credits

- Word frequencies: SEALang Khmer list via [silnrsi/khmerlbdict](https://github.com/silnrsi/khmerlbdict) (MIT)
- Dictionary: ICU `khmerdict.txt` (Unicode License)
- Phrase filter: [khmer-nltk](https://github.com/VietHoang1512/khmer-nltk)
- Fonts: Kantumruy Pro, Moul and Pixelify Sans (SIL OFL 1.1). Peak Pixel and Peak Pixel Display are made from Kantumruy Pro and Moul.
