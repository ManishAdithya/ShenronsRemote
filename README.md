# Shenron's Remote

Native Kotlin and Compose remote for compatible network TVs, including the Sony BRAVIA KDL-50W900B. Runs directly on Android 8 or later over your home Wi-Fi. No laptop, cloud, ads, subscription or IR hardware needed.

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

## Install and pair on the OnePlus

1. Copy **ShenronsRemote-2.3.apk** to the phone and open it in Files. If prompted, allow that file manager to install unknown apps. You can turn this permission back off after installation.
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

Install ShenronsRemote-2.3.apk over the existing app and choose Update. Keep the old app installed so the existing pairing survives. The TV may still show the old registration name.

Open YouTube Search until the English A–G keyboard appears. Clear the field and leave **A** highlighted. On the phone tap Keyboard in the top row → **YouTube grid**, enter a query such as **tamil songs**, then tap **Start typing**. Keep the phone open and avoid other remote presses. Check the result before pressing OK on Search.

Grid mode sends individual arrows and OK over local Wi-Fi. It supports English letters, spaces, hyphens and straight apostrophes. It assumes the key above SPACE is W. The phone cannot observe the TV cursor. If it drifts, tap Stop, clear the field, return to A and try Slow speed. Other layouts may need manual input.

Direct text is still available for TV apps that support Sony text fields. Avoid entering passwords.

For network wake, look under HOME → Settings → Network → Home Network Setup → Remote Start → On. Reopen the app while the TV is on to refresh capability detection.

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

Version 2.3 plays a new launch animation once, for new installs and for updates. Tap or press Back to skip it. It stays off when Android animations are disabled, and later launches go straight to the remote. To show it again after a future update, raise `INTRO` in `MainActivity.kt`.

The site is a static page in `site/` with a real-time WebGL scene. The phone and TV are geometry built in code, and the phone screens are captures of the app. The dragon is the Jade Orbit artwork with a depth map, baked by `web/dragon-map.py` from `site/assets/dragon.png` in commit 714414d. The pad is a preview only. Reduced motion or Pause motion switches to still compositions. Browsers without hardware WebGL 2 get a rendered image and a flat pad.

Build the APK as above, then copy it to `site/ShenronsRemote-2.3.apk`. APKs are excluded from Git. Run `node tools/site.cjs` and visit http://127.0.0.1:8772 for an hour. Opening `site/index.html` directly shows the still version, because browsers block WebGL textures from local files. For a trusted home network, pass the computer's private IPv4 address as an argument. The server restricts requests to the same IPv4 /24. The site and Android app work independently.

The scene's source is in `web/`. After editing it run `npm ci` and `npm run build` there to regenerate `site/motion.js`. `site/index.html` and `site/style.css` are edited directly. `node check.mjs` renders the page in Chrome for visual checks. Deployment needs no build step.
