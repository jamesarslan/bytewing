# Bytewing

**[Play in your browser](https://jamesarslan.com/fun/bytewing/)** · [Download Bytewing.html](https://github.com/jamesarslan/bytewing/releases/latest/download/Bytewing.html) · [MITNC-1.0 license](LICENSE)

A little yellow plane, three airfields and a chain of islands in one **75,195-byte HTML file**. Take the Lark 7 through Sunbreak Bay, follow the ridge into Needle Pass or cut back across the harbor in a timed race.

[![The Lark 7 banking toward a gate over Sunbreak Bay, with a lighthouse, a suspension bridge and a hot-air balloon](docs/preview.webp)](https://jamesarslan.com/fun/bytewing/)

## First flight

Select **Fly now**. The first gate is straight ahead. Make a short correction left for the second gate, then release the controls to level off. Gold marks the active gate and ivory marks the next. If you miss one, turn back or retry from the previous gate with a four-second penalty.

- **Racing** has 47 gates across three courses. Only manual flights can set personal bests.
- **Free flight** has six stars hidden around the islands. The compass points toward the nearest one and the chart gives its altitude. Collect all six to unlock the Aurora paint scheme.
- **North Field** starts on the runway. Hold climb at full power through 34 m/s and level off above the coast.
- **Final approach** starts lined up for landing. Aim for 35–45 m/s, keep the wings level, descend at less than 6 m/s and brake after touchdown.
- **Autopilot** flies any race or the final approach using the same physics as the player. Take over by steering. Open the flight chart to see where you have been.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Select flight | ← / → | D-pad left / right |
| Launch | Enter | A |
| Bank or taxi | A / D or ← / → | Left stick |
| Climb or dive | W / S or ↑ / ↓ | Left stick up / down |
| Reduce or add power | Q / E or − / + | LT / RT |
| Brake | Hold Space | Hold A |
| Camera | C | Y |
| Start with autopilot | G | X |
| Pause or resume | Esc or P | Start |
| Chart or help | M / H | |
| Paint or sky | V / L | |
| Restart or full screen | R / F | |

**Touch and mouse** work by dragging on the sky. Before takeoff, drag sideways to look around your plane. Touchscreens also get a thumbstick. Change power with the slider or the + and − buttons. Tap the camera for cockpit and wide chase views. The pause menu gives access to the chart, controls and paint options. You can bank and adjust power together without pinching the page. If the browser restores a zoomed tab, the [viewport code](src/viewport.js) fits the flight and menus back on screen.

## How it fits

[Handwritten WebAssembly](src/flight.wat) advances the plane at 120 fixed steps per simulated second. The 1,039-byte module handles thrust, drag, banked turns, stalls, braking and taxiing. JavaScript handles terrain contact, navigation, input and rendering. The dynamics are tuned for arcade play.

The [landscape](src/world.js), [aircraft](src/plane.js), [sky](src/sky.js) and [instruments](src/cockpit.js) are drawn from code. The scene uses WebGL with adaptive resolution. A [software rasterizer](src/render.js) draws the same geometry to a 2D canvas when WebGL is unavailable. The screenshot above is only for this README and the portfolio.

The uncompressed release file is 75,195 bytes (34,613 bytes with gzip at level 9). The build fails above 100,000 bytes. The portfolio adds discovery metadata and applies the same size limit.

## Run or self-host

Open the downloaded HTML file in a current browser with JavaScript and WebAssembly enabled. All game resources are embedded. No installation, account, API key or network connection is required. Times, stars, paint and sky preferences stay in local browser storage when available. Local HTML support and gamepad access depend on the browser and operating system.

To build from source, use Node.js 24 and npm.

```sh
npm ci
npm test
npm run build
npm start
```

Open [localhost](http://127.0.0.1:8321/) or copy `dist/index.html` to any static host. The server is optional. If you use a restrictive content security policy, permit WebAssembly compilation and authorize the inline game script and style. The only build dependencies are WABT and esbuild.

The test suite exercises flight physics, collision and gate detection, retry penalties, the entire autopilot route on each course, takeoff, landing, star collection and simulated controller input.

Made by [James Arslan](https://jamesarslan.com/).
