# Break Control Babes 💧

A gentle break and hydration timer for people who get so absorbed in their work that they forget to look up.
Set it once, and it keeps nudging you to rest until you end your session. No setting a timer again and again.

**Live app:** [https://afseenarisha78-hue.github.io/Break-Control-Babes/](https://afseenarisha78-hue.github.io/Break-Control-Babes/)


---

## Why I made this

The idea came from a reel I came across saying that taking a break every 20 minutes helps your attention overall.

It landed because I have a habit of getting absorbed in what I'm doing until my eyes hurt and I feel stressed. I'm also too lazy to set a timer again and again. So I wanted something I could set once, that would simply remind me to take the break I need.

The interface design idea is also mine: a calm, layered look with candlelight, velvet, midnight and sakura moods, so that stopping to rest feels pleasant instead of annoying.

## Made with Claude

I made this with the help of **Claude** (by Anthropic). The idea, the concept and the interface design came from me, and Claude helped me turn them into working code, effects and fixes along the way.

---

## How to use it

### 1. Set it once
Open **Studio** and fill in:

| Field | What it does |
|---|---|
| **Interval (minutes)** | How long you focus before each break. Default is 20. |
| **Session length (minutes)** | Optional. Leave it blank to keep going until you end the session. |
| **Break duration (minutes)** | Optional. Leave it blank for a break that lasts until you tap **End Break**. |

Then tap **Start Session**.

### 2. While you focus
- **Pause / Resume** stops and restarts the clock.
- **Reset** restarts the current interval. Your session keeps going.
- **+1** logs a glass of water.
- **End Session** wraps everything up and shows your focus time and water logged.

### 3. Breaks
- When the interval ends, your break sound plays on a loop for up to 30 seconds and your phone vibrates.
- If you are in another app, you also get a notification with two buttons: **End break** and **End session**. Tap a button right from the notification, no need to open the app.
- With a **break duration**, a gentle chime plays when the time is up and the next focus interval starts by itself.
- With **no duration**, the break stays open until you tap **End Break**.

### 4. Keyboard shortcuts
Shortcuts stay quiet while you are typing in a field.

| Key | Action |
|---|---|
| `Space` | Pause / resume |
| `R` | Reset the interval |
| `W` | Log a glass of water |
| `Esc` | Close menus and the tutorial |

### 5. Make it yours
- Pick a look from **Theme** at the top right.
- Choose your break sound (Fountain, Ghost Bell or Timer Terminer) and switch notifications or ambient motion on and off in **Audio**.
- Scroll or swipe past the edge of a page to glide to the next one, or use the three-bar tab on the right edge.
- Tap **(?) Tutorial** any time for a quick walkthrough.

---

## Themes

| Theme | Mood |
|---|---|
| **Candlelight Amber** | A candle that burns down as your interval runs, with drifting dust and golden glitter |
| **Velvet Rose** | Red-velvet dusk with string lights that switch on and off |
| **Midnight Hourglass** | A big, clean hourglass that drains as you focus (no clock ring), with glowing blue jar lights and fireflies |
| **Cream Skyfall** | A pastel sakura street with petals drifting down |

## Extras
- Confetti and applause when a session ends
- A soft ring and dot trail that follows your mouse (turned off on touch screens and when reduced motion is on)
- Works offline once opened, and can be installed on a phone or tablet like an app
- Respects the **reduced motion** setting on your device

---

## Install it on your phone or tablet

- **Android / Chrome:** open the live link and tap **Install app** (or menu → *Add to Home screen*).
- **iPhone / iPad:** open the link in Safari, tap **Share**, then **Add to Home Screen**.
- **Computer:** in Chrome or Edge, click the install icon in the address bar.

## Getting alerts while you use other apps (Android)

- While a session is running you will see a small **"Focus session running"** media notification. That is normal. A near-silent sound plays in the background so Android does not put the app to sleep, which is what lets the break alert reach you in other apps.
- Please allow notifications for the app when asked.
- If alerts arrive late or not at all, set the app's battery usage to **Unrestricted** in your phone's settings (some phones are strict about background apps).
- On iPhone, web apps cannot vibrate and background alerts are limited.

## Run it on your own computer

Service workers and notifications need `http://` rather than opening the file directly, so start a tiny local server inside the project folder:

```
python -m http.server 8000
```

Then open http://localhost:8000

## Project structure

```
index.html      the page structure
style.css       themes, glass look, animations
script.js       timer, sounds, themes, tutorial, particles
fx.js / fx.css  extra motion: page gliding, tilt, glowing borders
sw.js           service worker for offline use and notification buttons
manifest.json   lets the app be installed
assets/         backgrounds, GIFs and sounds
icons/          app icons
```

## Built with
Plain **HTML, CSS and JavaScript**. There is no framework and no build step.
Fonts from Google Fonts (Cormorant Garamond, Plus Jakarta Sans, Nunito) and icons from [Lucide](https://lucide.dev).

## Credits
- **Idea, concept and interface design:** me
- **Coding help:** Claude by Anthropic
- Animations and sounds in `assets/` belong to their original creators.

---

*Take the break. Drink the water. 💧*
