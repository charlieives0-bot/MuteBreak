# Standby

Mute your Roku TV for the ads, play your own music, and bring the TV back with one tap.

Standby never detects or skips ads. You decide when to tap.

## Using it

1. Open Standby in Chrome or Edge on a computer or Android phone, on the same Wi-Fi as the TV.
2. Enter the Roku's IP address (on the TV: Settings, Network, About) and tap **Test mute**. If the browser asks to reach devices on your local network, choose **Allow**.
3. Choose **Start Spotify for me** or **I'll play my own**.

Add `?demo` to the address to try it without a TV.

## Adding someone (owner only)

Standby is a free, personal project for the owner and up to five other people.

1. Ask for the name and email on their Spotify account. They need Spotify Premium.
2. Go to developer.spotify.com/dashboard, open the Standby app, then **Settings**, then **User Management**.
3. Add their name and email, and save.
4. Send them the Standby link and the three steps under "Using it".

Anyone who picks **I'll play my own** needs no spot on the list.

## Good to know

- **iPhone and iPad:** their browsers don't let a secure website talk to a TV on the home network, so Standby can't mute from there.
- **Spotify:** the owner needs Premium too. Spotify's rules don't allow selling an app that controls its playback, so keep this version free.
- **Mute is a toggle:** Roku doesn't report whether the TV is muted. If Standby and the TV get out of step (for example, someone used the remote), the small link under the main button presses mute once to line them up.

## Files

| File | What it does |
| --- | --- |
| `index.html`, `styles.css` | The two screens |
| `app.js` | The break, the timer and setup |
| `roku.js` | Sends the mute press to the TV |
| `spotify.js` | Spotify sign-in and playback |
| `store.js` | What Standby remembers in the browser |

There is no build step. GitHub Pages serves these files as they are. To run it locally: `python3 -m http.server 5173`.
