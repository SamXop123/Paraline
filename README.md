<div align="center">

<div align="center">

<h1 style="font-size: 64px; letter-spacing: 2px;">Paraline</h1>

</div>

### *A desktop audio visualizer that turns your screen edges into motion.*

![Platform](https://img.shields.io/badge/Platform-Windows-0f172a?style=for-the-badge)
![Version](https://img.shields.io/badge/Version-v3.0.0-0f172a?style=for-the-badge)
![Built With](https://img.shields.io/badge/Built%20With-Electron-0f172a?style=for-the-badge)
![Audio](https://img.shields.io/badge/Audio-WASAPI%20Loopback-0f172a?style=for-the-badge)
![License](https://img.shields.io/badge/License-GPL--3.0-0f172a?style=for-the-badge)
![Status](https://img.shields.io/badge/Status-Active-0f172a?style=for-the-badge)

Paraline is a Windows desktop visualizer that lives directly on your screen —  
not inside a music player, not trapped in a window, but woven into the desktop itself.

It transforms system audio into ambient waves, reactive borders, and flowing light around your display, built to feel atmospheric, polished, and comfortable enough to leave running for hours.

Star ⭐️ this repo to stay updated as we ship new features and improvements.

</div>

<div align="center">

### ⚡ Quick Navigation

[![Installation](https://img.shields.io/badge/Installation-yellow?style=for-the-badge)](#-installation)
[![Idea](https://img.shields.io/badge/Idea-yellow?style=for-the-badge)](#-the-idea)
[![Features](https://img.shields.io/badge/Features-yellow?style=for-the-badge)](#-core-features)
[![Themes](https://img.shields.io/badge/Themes-yellow?style=for-the-badge)](#-themes)
[![Notes](https://img.shields.io/badge/Notes-yellow?style=for-the-badge)](#-developer-notes)

</div>

---

## ✦ Preview

<div align="center">

<table>
<tr>
<td align="center" width="33%">
<strong>Ambient Wave</strong><br/>
<img src="./previews/ambient-wave-preview.svg" alt="Ambient Wave Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Reactive Border</strong><br/>
<img src="./previews/reactive-border-preview.svg" alt="Reactive Border Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Flow Border</strong><br/>
<img src="./previews/flow-border-preview.svg" alt="Flow Border Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Side Bars</strong><br/>
<img src="./previews/side-bars-preview.svg" alt="Side Bars Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Pulse Lines</strong><br/>
<img src="./previews/pulse-lines-preview.svg" alt="Pulse Lines Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Dot Particles</strong><br/>
<img src="./previews/dot-particles-preview.svg" alt="Dot Particles Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Ripple Flow</strong><br/>
<img src="./previews/ripple-flow-preview.svg" alt="Ripple Flow Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Snow Particles</strong><br/>
<img src="./previews/snow-particles-preview.svg" alt="Snow Particles Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Edge Crystals</strong><br/>
<img src="./previews/edge-crystals-preview.svg" alt="Edge Crystals Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Side Braids</strong><br/>
<img src="./previews/side-braids-preview.svg" alt="Side Braids Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Aurora Drift</strong><br/>
<img src="./previews/aurora-drift-preview.svg" alt="Aurora Drift Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Crimson Dusk</strong><br/>
<img src="./previews/crimson-dusk-preview.svg" alt="Crimson Dusk Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Synthwave Horizon</strong><br/>
<img src="./previews/synthwave-horizon-preview.svg" alt="Synthwave Horizon Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Polaris</strong> <code>v3.0</code><br/>
<img src="./previews/polaris-preview.svg" alt="Polaris Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Frostbite</strong> <code>v3.0</code><br/>
<img src="./previews/frostbite-preview.svg" alt="Frostbite Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Event Horizon</strong> <code>v3.0</code><br/>
<img src="./previews/event-horizon-preview.svg" alt="Event Horizon Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Liquid Chrome</strong> <code>v3.0</code><br/>
<img src="./previews/liquid-chrome-preview.svg" alt="Liquid Chrome Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Bioluminescence</strong> <code>v3.0</code><br/>
<img src="./previews/bioluminescence-preview.svg" alt="Bioluminescence Preview" width="260"/>

</td>
</tr>
<tr>
<td align="center" width="33%">
<strong>Patronus Mist</strong> <code>v3.0</code><br/>
<img src="./previews/patronus-mist-preview.svg" alt="Patronus Mist Preview" width="260"/>

</td>
<td align="center" width="33%">
<strong>Bloodlines</strong> <code>v3.0</code><br/>
<img src="./previews/bloodlines-preview.svg" alt="Bloodlines Preview" width="260"/>

</td>
<td align="center" width="33%">
</td>
</tr>
</table>

</div>

---

## ✦ Installation

1. Download the latest **Paraline** release
2. Run the `.exe` installer
3. Launch the app
4. Open the **system tray** to control themes and settings

Once started, Paraline runs as a transparent desktop overlay and reacts in real time to the audio playing through your current output device.

---

## ✦ The Idea

Most visualizers are designed to **grab attention**.

Paraline was built to do something more interesting:

> make the desktop feel alive without making it feel loud.

Instead of sitting in a separate player window, Paraline becomes part of the screen itself — subtle when it should be subtle, expressive when it needs to be expressive, and always shaped around the audio currently playing on your system.

It is less about showing sound as a spectacle,  
and more about turning sound into atmosphere.

---

## ✦ Why Paraline Feels Different

<table>
<tr>
<td>

### Traditional Visualizers
- live inside a player window  
- feel flashy and temporary  
- compete with the desktop  
- are often too loud visually  

</td>
<td>

### Paraline
- lives directly on the desktop  
- feels calm, architectural, and ambient  
- blends into your workspace  
- is built for cont. background use  

</td>
</tr>
</table>

---

## ✦ Core Features

### 🎧 Real Audio, Not a Demo Loop
Paraline reacts to **actual Windows system audio** using WASAPI loopback capture, so the visuals respond to whatever is really playing on your machine.

### 🖥️ Desktop-Native Overlay
The app runs as a **transparent, always-on-top, click-through overlay**, so the effect feels embedded into the screen instead of floating above your workflow.

### 🎨 20 Bespoke Visual Themes
Paraline ships with **20 hand-crafted themes** (13 classic presets plus 7 new Winter Update themes in v3.0.0), each built with its own visual identity, audio-band response, and deep custom controls.

### 🎵 Live Desktop Lyrics (Behind Open Apps)
Detects music from **Spotify and active Windows media players** and renders synced lyrics directly onto your wallpaper **behind open app windows**, while your screen-edge visualizer remains on top. Includes 5 typography styles (*Kinetic Reels Pop*, *Poster Emphasis*, *3D Depth Stack*, *Frosted Editorial*, *Beat Glow Line*), ±3000ms sync offset, pause auto-hide, and an instant **`Ctrl+Alt+L`** hotkey toggle.

### 🖥️ Multi-Monitor Studio
Coordinate visualizers across multi-display desks with **Panoramic Span** (seamless edge stitching with bezel seam suppression), **Desk Symmetry** (bilateral outward mirroring), **Display Split Themes**, and hotplug recovery.

### 🔀 Dual Theme Layering
Blend and combine any two visualizer themes simultaneously (Primary + Secondary) with isolated audio physics, customizable opacity, and layer blending for completely unique desktop aesthetics.

### ⚙️ Tray-Based Control
The visualizer stays lightweight and out of the way, with controls available directly from the **system tray**.

### 💾 Theme-Specific Settings
Each theme remembers its own configuration, so switching styles does not destroy your previous setup.

### 🚀 Optimized for Long Sessions
Paraline is designed to stay running in the background without feeling heavy or distracting.

---

## ✦ Themes

<table>
<tr>
<th align="left">Theme</th>
<th align="left">Style</th>
<th align="left">Controls</th>
</tr>
<tr>
<td><strong>Ambient Wave</strong></td>
<td>Soft ambient edge waves for minimal desktop motion.</td>
<td>Tone, edge mode, sensitivity, glow strength</td>
</tr>
<tr>
<td><strong>Reactive Border</strong></td>
<td>Full-border audio-reactive glow with stronger presence.</td>
<td>Color style, intensity, border thickness, glow strength</td>
</tr>
<tr>
<td><strong>Flow Border</strong></td>
<td>Directional light motion traveling around the screen perimeter.</td>
<td>Direction, speed mode, segment length, border width, glow strength, color style</td>
</tr>
<tr>
<td><strong>Side Bars</strong></td>
<td>Left-right edge bars with centered musical emphasis.</td>
<td>Color style, bar thickness, sensitivity, bar count</td>
</tr>
<tr>
<td><strong>Pulse Lines</strong></td>
<td>Center-origin pulse motion locked to the screen edges.</td>
<td>Mode, intensity, speed, color</td>
</tr>
<tr>
<td><strong>Dot Particles</strong></td>
<td>Full-border dot motion with beat-reactive energy and direction changes.</td>
<td>Density, motion style, direction behavior, glow strength</td>
</tr>
<tr>
<td><strong>Ripple Flow</strong></td>
<td>Symmetric edge wavefronts expanding outward from a center origin.</td>
<td>Mode, intensity, sensitivity, color</td>
</tr>
<tr>
<td><strong>Snow Particles</strong></td>
<td>Glowing snow and bubble-like particles falling down your screen sides or full width.</td>
<td>Fall Area, Density, Motion Style, Glow Strength, Particle Size</td>
</tr>
<tr>
<td><strong>Edge Crystals</strong></td>
<td>Sharp geometric crystal-like strokes on screen edges that flutter and expand inward.</td>
<td>Color Style, Flutter Style, Density, Glow Strength, Edge Mode</td>
</tr>
<tr>
<td><strong>Side Braids</strong></td>
<td>Intertwined glowing neon strands braiding and flowing vertically along screen edges.</td>
<td>Color Style, Braid Density, Motion Style, Glow Strength, Braid Width, Flow Direction</td>
</tr>
<tr>
<td><strong>Crimson Dusk</strong></td>
<td>Warm ember and crimson glow along screen edges, inspired by desert sunsets.</td>
<td>Bar Mode (bottom/side/both), Bar Thickness, Bar Count, Glow Strength, Sensitivity, Film Grain (optional)</td>
</tr>
<tr>
<td><strong>Aurora Drift</strong></td>
<td>Cinematic aurora curtains rising from the bottom edge with layered folds and shimmer.</td>
<td>Gradient stops sculptor (2-6 stops), Glow radius/bloom, primary/secondary frequency & internal complexity, response smoothing, active curtains layer count, ambient fine-tuners, saved presets</td>
</tr>
<tr>
<td><strong>Synthwave Horizon</strong></td>
<td>Retro-futuristic perspective grid and horizon neon glow, anchored to the bottom edge and fading to ambient transparency at idle.</td>
<td>Color Style (Outrun, Neon Cyan, Cyber Violet, Sunset, Custom), Speed, Horizon Height, Sun Pulse, Glow Strength, Custom Grid & Color Fine-Tuners</td>
</tr>
<tr>
<td><strong>Polaris</strong> <em>(v3.0)</em></td>
<td>Drifting glacial mist curtains along the upper bezel with frozen light pools and frost particles.</td>
<td>Color Temperature (Polar, Glacial, Twilight, Custom), Ambient Intensity, Mist Density, Movement Speed, Frost Particles</td>
</tr>
<tr>
<td><strong>Frostbite</strong> <em>(v3.0)</em></td>
<td>Crystalline hexagonal ice ferns nucleating from corners and expanding to the beat.</td>
<td>Ice Tint (Glacier, Silver, Midnight, Custom), Frost Density, Expansion Intensity, Maximum Inward Reach, Ice Glow, Audio Sensitivity</td>
</tr>
<tr>
<td><strong>Event Horizon</strong> <em>(v3.0)</em></td>
<td>Relativistic photon ring and Doppler-shifted accretion filaments blooming from the bezel.</td>
<td>Color Style (Gargantua, Singularity, Crimson Nova, Monolith, Custom), Edge Mode, Horizon Scale, Sensitivity, Motion Style, Glow Strength</td>
</tr>
<tr>
<td><strong>Liquid Chrome</strong> <em>(v3.0)</em></td>
<td>Obsidian liquid mercury meniscus gliding along the screen edge with iridescent titanium sheen.</td>
<td>Color Style (Iridescent, Mercury, Obsidian Chrome, Rose Titanium, Custom), Edge Mode, Border Thickness, Motion Style, Sensitivity, Glow Strength, Body Opacity</td>
</tr>
<tr>
<td><strong>Bioluminescence</strong> <em>(v3.0)</em></td>
<td>Translucent abyssal jellyfish veils, swaying harmonic tendrils, and treble-sparkling plankton.</td>
<td>Color Style (Abyssal, Seafoam, Coral Violet, Moon Jelly, Custom), Edge Mode, Veil Density, Motion Style, Sensitivity, Glow Strength</td>
</tr>
<tr>
<td><strong>Patronus Mist</strong> <em>(v3.0)</em></td>
<td>Ethereal silver-blue mist ribbons and stardust swelling softly on bass hits.</td>
<td>Color Style (Silver, Ice Blue, Moonlight, Twilight, Custom), Edge Mode, Mist Density, Sensitivity, Motion Style, Glow Strength</td>
</tr>
<tr>
<td><strong>Bloodlines</strong> <em>(v3.0)</em></td>
<td>Carved bronze edge channels coursed by velvet-crimson streams, astrolabe corner dials, and molten-gold crests.</td>
<td>Color Style (Bloodline, Winter Blood, Wildfire, Obsidian Gold, Custom), Edge Mode, Channel Density, Motion Style, Sensitivity, Glow Strength</td>
</tr>
</table>

---

## ✦ Experience

Paraline is built for a very specific feeling:

- the desktop should stay usable  
- the visuals should stay elegant  
- the sound should feel present  
- the effect should feel like part of the OS  

That balance is the whole point.

You can leave it running while:
- working
- coding
- studying
- listening casually
- sitting in a dark room with music on and nothing else open

And it should still feel good.

---


## ✦ Usage

### Tray Controls

Paraline is designed to stay visually present but operationally invisible.

From the tray, you can:

- pause or resume the visualizer
- switch between themes
- open theme-specific settings
- change each theme’s behavior independently
- quit the app cleanly

---

## Theme-Specific Settings

Each theme owns its own settings.

That means you can keep:

- **Ambient Wave** soft and minimal  
- **Reactive Border** brighter and more intense  
- **Flow Border** smoother and more directional  

Switching themes does **not** wipe the others.

Your setup stays remembered the way you left it.

---

## ✦ Built With

Paraline combines desktop UI rendering with native Windows audio capture.

- **Electron** — desktop shell and overlay window
- **Node.js** — app/runtime logic
- **Canvas-based rendering** — visual output and animation
- **C# helper process** — Windows audio capture layer
- **WASAPI loopback** — real-time system audio input

---

## ✦ Why This Project Exists

Most audio visualizers fall into one of three extremes:

- too flashy  
- too gimmicky  
- too disconnected from the desktop  

Paraline started from a different question:

> what if a visualizer felt less like an app, and more like a part of the screen?

The goal was not just to make sound visible,  
but to make the desktop itself feel more alive —  
more atmospheric, more intentional, and more beautiful to sit in.

---

## ✦ Roadmap

- screensaver & lock-adjacent ambient lyrics exploration  
- additional Desktop Lyrics styles & animations  
- expanded community presets and shader effects  
- multi-platform exploration  

---

## ✦ Developer Notes

If you want to explore the implementation details, local setup, or development workflow:

**[Open Developer Notes](./docs/DEVELOPMENT.md)**

For the complete build, packaging, and distribution workflow — including how to compile the audio helper, generate a packaged app, and produce a Windows installer:

**[Open Build & Distribution Guide](./BUILD.md)**

---

## ✦ Troubleshooting & Support

If you encounter any setup or runtime issues with audio capture, visualizer reaction, C# compilation, or background behavior:

**[Open Troubleshooting Guide](./docs/TROUBLESHOOTING.md)**

---

<div align="center">

### Paraline is not a media player visualizer.

It is a layer of motion for the desktop itself.

</div>

---

## ✦ License

Paraline is licensed under the **[GNU General Public License v3.0 (GPL-3.0)](./LICENSE)**.

---

## 👥 Contributors

Thanks to all contributors ❤️

[![Contributors](https://contrib.rocks/image?repo=SamXop123/Paraline)](https://github.com/SamXop123/Paraline/graphs/contributors)