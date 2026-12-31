# Shenron's Remote

**Your TV. One remote.** A free Android remote for compatible Sony BRAVIA, Samsung, LG webOS, Philips, Android TV and Google TV models. It works over your home Wi-Fi with no ads, account, subscription or trackers.

**[Visit the website](https://shenrons-remote.vercel.app)** · **[Download v2.4](https://shenrons-remote.vercel.app/ShenronsRemote-2.4.apk)** (2.1 MB, Android 8 or later)

[![The website, with the emerald dragon coiled around a phone running the app](docs/images/website.webp)](https://shenrons-remote.vercel.app)

| Remote | YouTube typing | Casting | Saved TVs |
| --- | --- | --- | --- |
| ![Remote screen with a glass directional pad](site/assets/screens/remote.webp) | ![YouTube search typed from the phone keyboard](site/assets/screens/keyboard.webp) | ![Casting and screen mirroring options](site/assets/screens/cast.webp) | ![Switching between saved TVs](site/assets/screens/saved.webp) |

- **Everyday controls** — directional pad, volume, playback, input and power. Hold an arrow or volume key to repeat it.
- **Channels** — channel up and down, a number pad and the TV guide, where the TV supports them.
- **YouTube typing** — write a search on the phone and the app enters it on the TV's letter grid.
- **Casting** — play a local photo, video or audio file, or open Android screen mirroring.
- **Several TVs** — save up to ten and switch between them.
- **Local only** — commands go straight from the phone to the TV. Written in Kotlin and Jetpack Compose.

Available buttons depend on the TV. Fire TV and Roku are not supported.

**Contents:** [Deployments](#deployments) · [Compatibility](#compatibility-and-switching-tvs) · [Install](#install-and-pair) · [Casting](#casting) · [Typing](#updating-and-typing) · [Build](#build-and-test) · [Website](#jade-orbit-website-and-app)

## Deployments

Major releases only. Smaller updates (v1.1, v1.2 and v1.5 to v1.7) are left out. Each APK below is on the [Releases page](https://github.com/ManishAdithya/ShenronsRemote/releases).

| Version | Date | What changed | Download |
| --- | --- | --- | --- |
| **v2.4** (current) | 31 Dec 2026 | Channel up and down, a number pad and a guide key. | [APK](https://shenrons-remote.vercel.app/ShenronsRemote-2.4.apk) |
| **v2.3** | 31 Dec 2026 | New launch animation. The website became a real-time 3D scene. | [APK](https://shenrons-remote.vercel.app/ShenronsRemote-2.3.apk) |
| **v2.2** | 31 Dec 2026 | Jade Orbit design with a glass directional pad and touch lighting. First public website, on Vercel. | [APK](https://shenrons-remote.vercel.app/ShenronsRemote-2.2.apk) |
| **v2.1** | 31 Dec 2026 | Android TV and Google TV support, with six-character pairing and encrypted reconnection. | [Release](https://github.com/ManishAdithya/ShenronsRemote/releases/tag/v2.1) |
| **v2.0** | 31 Dec 2026 | Beyond Sony: Samsung, LG webOS, Philips and DLNA, plus saved TVs. | [Release](https://github.com/ManishAdithya/ShenronsRemote/releases/tag/v2.0) |
| **v1.4** | 30 Dec 2026 | Casting for local photos, videos and music, and a screen mirroring shortcut. | [Release](https://github.com/ManishAdithya/ShenronsRemote/releases/tag/v1.4) |
| **v1.3** | 30 Dec 2026 | YouTube grid typing. | [Release](https://github.com/ManishAdithya/ShenronsRemote/releases/tag/v1.3) |
| **v1.0** | 30 Dec 2026 | First release, as Home Remote for the Sony BRAVIA KDL-50W900B: discovery, PIN pairing, live volume and reconnection. | [Release](https://github.com/ManishAdithya/ShenronsRemote/releases/tag/v1.0) |

Every version updates in place and keeps your paired TV.

| v1.1 | v1.6 | v2.3 |
| --- | --- | --- |
| ![Blue first design](docs/images/app-v1.1.webp) | ![Green dragon-scale pad with a gold OK button](docs/images/app-v1.6.webp) | ![Jade Orbit glass design](docs/images/app-v2.3.webp) |

The website runs at [shenrons-remote.vercel.app](https://shenrons-remote.vercel.app). The `site/` folder is published to Vercel as it is, with no build step.

![The website's interactive pad controlling a preview TV](docs/images/website-tv.webp)

## Compatibility and switching TVs

Use the gear icon to scan or choose the TV type and enter its private IPv4 address. Approve the connection on the TV if asked. Use Saved TVs to switch between up to ten recent devices. One TV is controlled at a time. Your existing Sony connection survives the update. If a device changes address, scan again or enter the new IP.

| TV type | Required local interface | What to expect |
| --- | --- | --- |
| Sony BRAVIA | Sony REST and IRCC-IP | PIN pairing, TV-reported keys, volume and optional app, wake and media features |
| Android TV / Google TV | Android TV Remote Service v2 on TCP 6467 and 6466 | Pair using the six-character TV code. Includes compatible sticks and set-top boxes. |
| Samsung | Local remote WebSocket on 8001 | Approve on screen. Models requiring encrypted port 8002 only are unsupported. |
| LG webOS | Local SSAP on 3000 | Enable LG Connect Apps and approve the phone. Models requiring 3001 only are unsupported. |
| Philips | JointSpace v1 on 1925 | Compatible older models only. Authenticated v6 is unsupported. |
| DLNA | SSDP MediaRenderer with AVTransport v1 | Local file sharing and playback commands only. No navigation, power or volume. |

The non-Sony profiles are experimental and tested against simulated devices. Individual commands can vary by firmware. Use DLNA mode with the discovered IP if a brand profile is unavailable and the TV advertises a renderer. The app does not implement Roku, Fire TV or infrared. A TV running one of these systems may still offer an independent compatible interface. Keep security features enabled. Use only on trusted Wi-Fi because these local protocols use unencrypted HTTP or WebSocket traffic.

## Android TV and Google TV

1. Turn on the TV or streaming device. Connect both devices to the same Wi-Fi. Check that Android TV Remote Service is enabled and up to date.
2. Tap the gear and select the discovered Android TV / Google TV entry. If the TV also appears as a DLNA renderer, select its Android TV entry for full control. Alternatively choose Android TV / Google TV in the dropdown and enter the TV's IP address.
3. Enter the six characters from the TV (0–9 and A–F) and tap Pair phone. The app uses mutual TLS, keeps its private key in Android Keystore, and remembers the TV public key for that IP. It never saves the displayed code. If you reset or replace the TV, verify the address and choose Pair again.
4. Use arrows, OK, Back, Home and media buttons. The app requests volume and sleep controls if advertised. A box may only adjust its own output. HDMI input and TV power depend on the device. YouTube grid typing assumes the same English layout as the Sony and is optional.

No ADB or developer settings are required. Original Cast-only Chromecast models and Fire TV Stick do not provide this remote protocol.

## Install and pair

1. [Download the APK](https://shenrons-remote.vercel.app/ShenronsRemote-2.4.apk) on the phone and open it. If prompted, allow your browser or file manager to install unknown apps. You can turn this permission back off after installation.
2. Turn the TV on. On Sony, leave Remote Device / Renderer enabled. Connect the phone to the same trusted home Wi-Fi as the TV. Guest isolation or a VPN may interfere.
3. Open **Shenron's Remote** and tap the discovered TV. Alternatively choose a TV type and check the editable address (initially `192.168.1.5`) and tap **Connect**.
4. If the TV displays a PIN, enter it in the app and tap **Pair phone**. Sony may recognize an existing registration without a new PIN. The PIN is never saved.
5. Check that **Connected** appears. Tap volume up once, confirm the reading changes, then tap volume down. Try Home, arrows, OK and Back. Close and reopen the app to check automatic reconnection. Test power-off last.

## Casting

Tap **Cast** on the top row.

- **Screen mirroring** — choose Input → Screen mirroring on the BRAVIA, then tap Screencast and select the TV in Android. If needed, search for Screencast in the OnePlus settings. Stop through the phone’s casting controls. Mirroring depends on the phone, TV and streaming app. Protected content may be blocked and the picture retains the phone’s aspect ratio.
- **Local media** — select a local photo, video or audio file, wait for reconnection after the picker closes, then tap Cast selected file. Start with a small JPEG or H.264 MP4. Keep Shenron’s Remote open. Back to remote leaves sharing active for playback controls. Tap Sharing → Stop sharing to close the stream. Leaving the app or switching networks also closes it. A TV may keep displaying buffered content.
- Only the selected file is served over Wi-Fi to the paired TV address. On Sony, the app checks the W900B DLNA renderer on port 52323 and can also request playback via the paired Sony API. If refused, check the phone’s entry under Renderer Access Control. The app does not transcode or cast downloads locked inside streaming apps.

## Updating and typing

Install ShenronsRemote-2.4.apk over the existing app and choose Update. Keep the old app installed so the existing pairing survives. The TV may still show the old registration name.

Open YouTube Search until the English A–G keyboard appears. Clear the field and leave **A** highlighted. On the phone tap Keyboard in the top row → **YouTube grid**, enter a query such as **tamil songs**, then tap **Start typing**. Keep the phone open and avoid other remote presses. Check the result before pressing OK on Search.

Grid mode sends individual arrows and OK over local Wi-Fi. It supports English letters, spaces, hyphens and straight apostrophes. It assumes the key above SPACE is W. The phone cannot observe the TV cursor. If it drifts, tap Stop, clear the field, return to A and try Slow speed. Other layouts may need manual input.

Direct text is still available for TV apps that support Sony text fields. Avoid entering passwords.

For network wake, look under HOME → Settings → Network → Home Network Setup → Remote Start → On. Reopen the app while the TV is on to refresh capability detection.

## Channels and set-top boxes

[See it on the website](https://shenrons-remote.vercel.app/channels.html). Tap **Channels** in the top row. Sony shows only the keys the TV reports. Philips has no guide key, and DLNA has no channel keys.

<img src="docs/images/app-channels.webp" width="260" alt="Channel keys, guide and number pad">

These keys go to the TV. A set-top box on HDMI responds only if the TV passes them on over HDMI-CEC and the box accepts them:

1. Turn on HDMI-CEC in the box's settings, if it has the option.
2. On a BRAVIA, open Settings → External Inputs → HDMI Set-up → Device Control Keys and choose **Tuning Keys**. Names vary by model.
3. Switch the TV to the box's input and try **Ch +**.

If the box still ignores the keys, the app cannot control it through the TV. An Android TV or Google TV box on the same Wi-Fi can be added as its own device instead. The app has no infrared.

## Using the remote

- Hold an arrow or volume key to repeat it. On Sony, the app polls volume about every 1.2 seconds in the foreground. Grey buttons indicate an unavailable connection or missing TV button code.
- Tap the gear to scan again, change the IP or pair again. Automatic address changes require a matching Sony SSDP identifier. If discovery is blocked, enter the TV's current IP manually.
- Direct **YouTube** launch is offered only if the TV advertises app launch and lists a YouTube URI. If launch fails, try **Home** or **Video**. If YouTube still works on the TV, choose Settings → Link with TV code there, then Cast → Link with TV code in YouTube on the phone. This is separate from the pairing PIN.
- Power-off asks for confirmation. Wake is offered only if the TV reports enabled Wake-on-LAN and a MAC address. Otherwise use the original remote or TV button. Network standby also needs to remain available.

Sony's legacy protocol uses unencrypted HTTP. Use only on trusted Wi-Fi. Requests use private, directly connected IPv4 addresses over Wi-Fi with redirects and proxies disabled. The per-install ID, TV details and host-scoped session cookies stay in app-private preferences excluded from backup. Clearing app storage removes them.

## Build and test

Open in Android Studio with SDK 36 and JDK 21. On Windows run `gradlew.bat testDebugUnitTest assembleRelease`. The output is `app/build/outputs/apk/release/app-release.apk`. For personal sideloading this build uses the local Android debug signing key. Keep that same key for updates.

Optional emulator fixture with Node.js and free loopback port 80 — run `node tools/mock.cjs`, connect the emulator to `10.0.2.2` and use the printed simulated PIN. Add `--apps` to simulate YouTube support. The fixture is separate from the APK.

Offline tests and emulator checks use simulated TV responses. Actual pairing, discovery, command acceptance, app availability and standby behavior still need confirmation on the physical TV and phone.

## Jade Orbit website and app

The app plays a new launch animation once, for new installs and for updates. Tap or press Back to skip it. It stays off when Android animations are disabled, and later launches go straight to the remote. To show it again after a future update, raise `INTRO` in `MainActivity.kt`.

The site is a static page in `site/` with a real-time WebGL scene. One scroll moves the camera through ten scenes: the phone in the dragon's coil, typing, casting, switching between three televisions, a pad to try, changing channels, the comparison, compatibility, setup and the download. The phone and the televisions are geometry built in code, and the phone screens are captures of the app. The dragon is the Jade Orbit artwork with a depth map, baked by `web/dragon-map.py` from `site/assets/dragon.png` in commit 714414d. Everything on the television is a simulation, and the sample photo is painted in code. Reduced motion or Pause motion switches to still compositions. Browsers without hardware WebGL 2, or without scripts, get the same page with pictures. The second page, `site/channels.html`, uses the same scene for a number pad to try, a set-top box checker and the HDMI-CEC steps.

Build the APK as above, then copy it to `site/ShenronsRemote-2.4.apk`. APKs are excluded from Git. Run `node tools/site.cjs` and visit http://127.0.0.1:8772 for an hour. Opening `site/index.html` directly shows the still version, because browsers block WebGL textures from local files. For a trusted home network, pass the computer's private IPv4 address as an argument. The server restricts requests to the same IPv4 /24. The site and Android app work independently.

The scene's source is in `web/`. After editing it run `npm ci` and `npm run build` there to regenerate `site/motion.js`. `site/index.html` and `site/style.css` are edited directly. `node check.mjs` takes pictures of any scene in Chrome, and `node test.mjs` checks the menu, pad, brand panels, downloads, screen sizes and fallbacks. Deployment needs no build step. Set `PAGE=channels.html` to take pictures of the second page.
