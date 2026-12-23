# Standby

Mute your Roku TV for the ads, play your own music, and bring the TV back with one tap.

Standby never detects or skips ads. You decide when to tap.

## Using it

1. Open Standby in Chrome or Edge on a computer or Android phone, on the same Wi-Fi as the TV.
2. Enter the Roku's IP address (on the TV: Settings, Network, About) and tap **Test mute**. If the browser asks to reach devices on your local network, choose **Allow**.
3. Choose **Start Spotify for me** or **I'll play my own**.

Add `?demo` to the address to try it without a TV.

## Good to know

- **iPhone and iPad:** their browsers don't let a secure website talk to a TV on the home network, so Standby can't mute from there.
- **Spotify:** the app is on Spotify's Personal tier. The owner needs Premium, and up to five other people can be added under User Management in the Spotify developer dashboard. Playing your own music has no such limit.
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
