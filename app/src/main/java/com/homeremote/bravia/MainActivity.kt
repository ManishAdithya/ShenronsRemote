package com.homeremote.bravia

import android.os.Bundle
import androidx.compose.animation.core.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.*
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.*
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.*
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import com.homeremote.bravia.tv.Platform
import com.homeremote.bravia.tv.TvKey.*
import com.homeremote.bravia.tv.YouTubeGrid
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

private val icons = Icons.Rounded
/** Raise this to show the launch animation once more after an update. */
private const val INTRO = 3

class MainActivity : ComponentActivity() {
    private val remote by viewModels<Remote>()
    override fun onStart() { super.onStart(); remote.start() }
    override fun onStop() { remote.stop(); super.onStop() }
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge(SystemBarStyle.dark(0), SystemBarStyle.dark(0))
        setContent {
            ShenronTheme {
                val prefs = remember { getSharedPreferences("appearance", MODE_PRIVATE) }
                var intro by rememberSaveable { mutableStateOf(prefs.getInt("intro",0) < INTRO && android.animation.ValueAnimator.areAnimatorsEnabled()) }
                BoxWithConstraints(Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xff07130f),night,Color(0xff010403))))
                    .safeDrawingPadding().imePadding(), contentAlignment = Alignment.TopCenter) {
                    key(remote.setup) {
                        val enter = remember { Animatable(0f) }
                        LaunchedEffect(Unit) { enter.animateTo(1f,tween(380,easing=LinearOutSlowInEasing)) }
                        Box(Modifier.fillMaxSize().graphicsLayer {
                            alpha = enter.value
                            translationY = (1-enter.value)*32.dp.toPx()
                        },contentAlignment=Alignment.TopCenter) {
                            if (remote.setup) Setup(remote, this@BoxWithConstraints.maxHeight) else Controls(remote, this@BoxWithConstraints.maxWidth, this@BoxWithConstraints.maxHeight)
                        }
                    }
                }
                if (intro) OrbitIntro {
                    prefs.edit().putInt("intro",INTRO).apply()
                    intro=false
                }
            }
        }
    }
}

@Composable private fun Setup(r: Remote, height: Dp) {
    val androidPin = r.pinNeeded && r.platform == Platform.ANDROID
    var pin by remember(r.pinNeeded) { mutableStateOf("") }
    BackHandler(r.pinNeeded || r.saved != null || r.busy) {
        if (r.pinNeeded || r.busy) r.settings() else { r.setup = false; r.connect(auto = true) }
    }
    val ready = !r.busy && (!r.pinNeeded || if (androidPin) pin.length == 6 else pin.isNotEmpty())
    fun submit() { if (ready) r.connect(pin.takeIf { r.pinNeeded }) }
    val hero = if (height < 480.dp) 44.dp else 68.dp
    Column(Modifier.widthIn(max = 460.dp).fillMaxWidth().verticalScroll(rememberScrollState())
        .padding(horizontal = 22.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(Modifier.padding(vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Dragon(hero)
            Spacer(Modifier.width(12.dp))
            Text("SHENRON’S REMOTE", fontWeight = FontWeight.Bold, letterSpacing = 2.sp, fontSize = 15.sp)
        }
        Column(verticalArrangement = Arrangement.spacedBy(7.dp)) {
            Text(if (androidPin) "Enter TV code" else if (r.pinNeeded) "Enter TV PIN" else "Connect your TV", Modifier.semantics { heading() },
                style = MaterialTheme.typography.headlineLarge)
            Text(if (r.pinNeeded) "Enter the code shown on the TV at ${r.address}."
                else "Turn on the TV and connect your phone to the same Wi-Fi.", color = soft)
        }
        if (!r.pinNeeded) Column(Modifier.fillMaxWidth().panel(26.dp).clip(RoundedCornerShape(26.dp)).background(glass)) {
            Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 8.dp, top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                Text("Nearby TVs", Modifier.weight(1f), style = MaterialTheme.typography.titleMedium)
                TextButton(r::discover, Modifier.heightIn(min = 48.dp), enabled = !r.scanning && !r.busy) {
                    if (r.scanning) {
                        CircularProgressIndicator(Modifier.size(16.dp), color = emerald, strokeWidth = 2.dp)
                        Spacer(Modifier.width(8.dp))
                    }
                    Text(if (r.scanning) "Searching…" else "Scan again")
                }
            }
            if (r.devices.isEmpty()) Text(if (r.scanning) "Looking for nearby TVs…" else "No TV found. Try its IP address below.",
                Modifier.padding(start = 18.dp, end = 18.dp, bottom = 20.dp, top = 2.dp), color = soft,
                style = MaterialTheme.typography.bodyMedium)
            else Column(Modifier.padding(start = 8.dp, end = 8.dp, bottom = 8.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                r.devices.forEach { tv ->
                    Row(Modifier.fillMaxWidth().heightIn(min = 68.dp).clip(RoundedCornerShape(19.dp)).background(jade)
                        .clickable(enabled = !r.busy, role = Role.Button) { r.select(tv) }.padding(horizontal = 16.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically) {
                        Icon(icons.Tv, null, Modifier.size(28.dp), emerald)
                        Column(Modifier.weight(1f).padding(horizontal = 14.dp)) {
                            Text(tv.name ?: tv.platform.title, style = MaterialTheme.typography.titleMedium,
                                maxLines = 1, overflow = TextOverflow.Ellipsis)
                            Text("${tv.platform.title} · ${tv.ip}", color = Color(0xFFB8C1CD), style = MaterialTheme.typography.bodyMedium)
                        }
                        Icon(icons.KeyboardArrowRight, null, Modifier.size(26.dp), emerald)
                    }
                }
            }
        }
        if (!r.pinNeeded) {
            if (r.history.isNotEmpty()) {
                var list by remember { mutableStateOf(false) }
                SecondaryButton("Saved TVs", enabled = !r.busy) { list = true }
                if (list) Sheet("Saved TVs", { list = false }) {
                    r.history.forEach { device ->
                        SecondaryButton("${device.name} · ${device.ip}") { list = false; r.switchTo(device) }
                    }
                }
            }
            var picking by remember { mutableStateOf(false) }
            Box {
                OutlinedButton({ picking = true }, Modifier.fillMaxWidth().heightIn(min = 54.dp), enabled = !r.busy) {
                    Text(r.platform.title, Modifier.weight(1f))
                    Icon(icons.ArrowDropDown, "Change TV type")
                }
                DropdownMenu(picking, { picking = false }) {
                    Platform.entries.forEach { item ->
                        DropdownMenuItem({ Text(item.title) }, { r.platform = item; r.error = ""; picking = false })
                    }
                }
            }
            Text(when (r.platform) {
                Platform.ANDROID -> "Android TV and Google TV with Remote Service v2. Enter the six-character code shown on the TV."
                Platform.SONY -> "For BRAVIA models with Sony IP control."
                Platform.SAMSUNG -> "For Samsung TVs with local WebSocket control on port 8001. Approve the prompt on the TV."
                Platform.LG -> "Enable LG Connect Apps and approve the phone on the TV. Requires webOS on port 3000."
                Platform.PHILIPS -> "For TVs with JointSpace v1 enabled on port 1925."
                Platform.DLNA -> "Select a discovered renderer. Only playback controls are available."
            }, color = soft, style = MaterialTheme.typography.bodyMedium)
        }
        OutlinedTextField(if (r.pinNeeded) pin else r.address, {
            if (androidPin) pin = it.uppercase().filter { c -> c in '0'..'9' || c in 'A'..'F' }.take(6)
            else if (r.pinNeeded) pin = it.filter(Char::isDigit).take(12) else r.address = it.trim().take(15)
        }, Modifier.fillMaxWidth(), enabled = !r.busy, label = { Text(if (androidPin) "TV code (0–9, A–F)" else if (r.pinNeeded) "TV PIN" else "TV IP address") },
            singleLine = true, shape = RoundedCornerShape(20.dp),
            textStyle = LocalTextStyle.current.copy(fontSize = if (r.pinNeeded) 24.sp else 18.sp, fontWeight = FontWeight.Bold,
                letterSpacing = if (r.pinNeeded) 6.sp else 0.sp),
            visualTransformation = if (r.pinNeeded) PasswordVisualTransformation() else VisualTransformation.None,
            keyboardOptions = KeyboardOptions(keyboardType = if (androidPin) KeyboardType.Ascii else if (r.pinNeeded) KeyboardType.NumberPassword else KeyboardType.Decimal,
                imeAction = ImeAction.Go),
            keyboardActions = KeyboardActions(onGo = { submit() }))
        if (r.error.isNotEmpty()) Notice(r.error, red)
        PrimaryButton(if (r.busy) "Connecting…" else if (r.pinNeeded) "Pair phone" else "Connect", enabled = ready) { submit() }
        if (!r.busy && !r.pinNeeded && r.platform == Platform.ANDROID && r.pairedAndroid())
            SecondaryButton("Pair again", action = r::pairAgain)
        if (r.pinNeeded || r.busy) SecondaryButton("Cancel") { r.settings() }
        else if (r.saved != null) SecondaryButton("Back to remote") { r.setup = false; r.connect(auto = true) }
        Row(Modifier.align(Alignment.CenterHorizontally), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(7.dp)) {
            Icon(icons.Wifi, null, Modifier.size(17.dp), emerald)
            Text("Local Wi-Fi only", color = soft, style = MaterialTheme.typography.bodyMedium)
        }
    }
}

@Composable private fun Notice(text: String, tint: Color, actions: @Composable RowScope.() -> Unit = {}) {
    Row(Modifier.fillMaxWidth().heightIn(min = 60.dp).clip(RoundedCornerShape(20.dp))
        .background(if (tint == red) redDeep else jade).padding(start = 16.dp, end = 6.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically) {
        Icon(if (tint == red) icons.ErrorOutline else icons.Info, null, Modifier.size(21.dp), tint)
        Text(text, Modifier.weight(1f).padding(horizontal = 11.dp).semantics { liveRegion = LiveRegionMode.Polite },
            fontSize = 13.5.sp, lineHeight = 18.sp)
        actions()
    }
}

@Composable private fun PhoneKeyboard(r: Remote, close: () -> Unit) {
    var query by remember { mutableStateOf("") }
    var grid by remember { mutableStateOf(r.gridAvailable) }
    var slow by remember { mutableStateOf(false) }
    var count by remember { mutableIntStateOf(0) }
    var done by remember { mutableStateOf(false) }
    var sending by remember { mutableStateOf(false) }
    var problem by remember { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val focus = remember { FocusRequester() }
    Sheet(if (grid) "YouTube search" else "Direct text", close, locked = sending) {
        val keyboard = LocalSoftwareKeyboardController.current
        fun send() {
            if (sending || done || query.isBlank()) return
            val text = query.trim()
            val keys = if (grid) runCatching { YouTubeGrid.plan(text) }.getOrNull() else null
            if (grid && keys == null) {
                problem = "This layout supports English letters, spaces, hyphens and apostrophes."
                return
            }
            keyboard?.hide()
            count = 0
            problem = null
            sending = true
            scope.launch {
                problem = if (keys != null) r.typeOnGrid(keys, slow) { count = it } else r.typeText(query)
                sending = false
                if (problem == null) {
                    if (grid) done = true else close()
                }
            }
        }
        if (grid && (sending || done)) {
            val total = query.trim().length
            Text(query.trim(), color = emerald, style = MaterialTheme.typography.titleLarge)
            LinearProgressIndicator(progress = { count.toFloat() / total },
                modifier = Modifier.fillMaxWidth().height(8.dp), color = emerald, trackColor = edge)
            Text(when {
                done -> "Check the TV. If Search is highlighted, press OK on the remote. If letters were missed, clear the field and retry at slow speed."
                count == total -> "Moving to Search…"
                else -> "Sending keys · $count of $total characters. Keep this screen open."
            }, color = soft)
            if (done) PrimaryButton("Back to remote", action = close) else SecondaryButton("Stop", action = close)
        } else {
            if (r.keyboard && r.gridAvailable) Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                @Composable fun mode(n: Int, on: Boolean, label: String) = Box(Modifier.weight(1f).heightIn(min = 52.dp)
                    .clip(RoundedCornerShape(12.dp)).background(if (on) jade else obsidian)
                    .semantics { selected = on }
                    .clickable(enabled = !sending, role = Role.Tab) { grid = n == 0; problem = null },
                    contentAlignment = Alignment.Center) {
                    Text(label, color = if (on) emerald else soft, style = MaterialTheme.typography.labelLarge)
                }
                mode(0, grid, "YouTube grid")
                mode(1, !grid, "Direct text")
            }
            Text(if (grid) "Open YouTube Search. Empty the field and highlight A on the TV’s A–G row. Leave it there."
                else "Select a TV text field that accepts Sony keyboard input.", color = soft)
            OutlinedTextField(query, { query = it; problem = null },
                Modifier.fillMaxWidth().focusRequester(focus), singleLine = true, readOnly = sending,
                label = { Text("Search text") }, shape = RoundedCornerShape(20.dp),
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = { send() }))
            if (grid) Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(16.dp))
                .toggleable(slow, role = Role.Switch) { slow = it }, verticalAlignment = Alignment.CenterVertically) {
                Text("Slow speed", Modifier.weight(1f))
                Switch(slow, null, colors = SwitchDefaults.colors(checkedThumbColor = night, checkedTrackColor = emerald,
                    uncheckedTrackColor = obsidian))
            }
            problem?.let { Notice(it, red) }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                SecondaryButton(if (sending) "Stop" else "Cancel", Modifier.weight(.7f).height(58.dp), action = close)
                PrimaryButton(if (sending) "Sending…" else if (grid) "Start typing" else "Send to TV", Modifier.weight(1f),
                    enabled = query.isNotBlank() && !sending) { send() }
            }
        }
        LaunchedEffect(Unit) {
            delay(150) // Let the sheet's window take focus first.
            runCatching { focus.requestFocus() }
            keyboard?.show()
        }
    }
}

@Composable private fun Controls(r: Remote, width: Dp, height: Dp) {
    var help by remember { mutableStateOf(false) }
    var power by remember { mutableStateOf(false) }
    var typing by remember(r.online) { mutableStateOf(false) }
    var tuning by remember { mutableStateOf(false) }
    val openCast = castSheet(r)
    if (tuning && r.channels) Channels(r) { tuning = false }
    if (typing && (r.keyboard || r.gridAvailable)) PhoneKeyboard(r) { typing = false }

    // Hold the last reason on screen while the app retries, so the layout doesn't jump.
    var reason by remember { mutableStateOf("") }
    LaunchedEffect(r.online, r.error) { if (r.online) reason = "" else if (r.error.isNotBlank()) reason = r.error }
    val message = when {
        r.error.isNotBlank() -> r.error
        r.online -> ""
        r.status == "Standby" -> "TV is in standby."
        reason.isNotBlank() -> reason
        r.busy || r.status == "Connecting" -> ""
        else -> r.status
    }

    val text = LocalDensity.current.fontScale.coerceIn(1f, 1.3f)
    val side = if (width < 370.dp) 16.dp else 20.dp
    val row = (height * .1f).coerceIn(62.dp, 84.dp) * text
    val strip = 66.dp * text
    val top: @Composable ColumnScope.() -> Unit = {
        Header(r) { power = true }
        if (message.isNotEmpty()) Notice(message, if (r.online) red else emerald) {
            if (!r.online) {
                val wake = r.saved?.wolEnabled == true
                if (wake) TextButton(r::wake, Modifier.heightIn(min = 48.dp)) { Text("Wake TV") }
                if (wake) IconButton({ r.connect(auto = true) }, Modifier.size(48.dp), enabled = !r.busy) {
                    Icon(icons.Refresh, "Reconnect", tint = if (r.busy) dim else emerald)
                } else TextButton({ r.connect(auto = true) }, Modifier.heightIn(min = 48.dp), enabled = !r.busy) {
                    Text(if (r.busy) "Retrying…" else "Reconnect")
                }
            }
        }
        HorizontalDivider(color = edge.copy(alpha=.52f))
        Sources(r, strip, { typing = true }, { help = true }, { tuning = true }, openCast)
    }

    if (width > height && width >= 560.dp) {
        Row(Modifier.fillMaxSize().padding(horizontal = side), verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(24.dp, Alignment.CenterHorizontally)) {
            if (r.saved?.platform != Platform.DLNA) DirectionPad(r, minOf(height - 8.dp, width * .44f).coerceIn(208.dp, 380.dp))
            Column(Modifier.weight(1f, fill = false).widthIn(max = 480.dp).verticalScroll(rememberScrollState()).padding(vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)) {
                top()
                Deck(r, row)
            }
        }
    } else {
        val used = 24.dp + 58.dp + 25.dp + strip + (if (message.isEmpty()) 0.dp else 82.dp) + row * 2 + 4.dp + 28.dp
        val pad = minOf(height - used, width - side * 2, 360.dp).coerceAtLeast(208.dp)
        Column(Modifier.widthIn(max = 460.dp).fillMaxWidth().verticalScroll(rememberScrollState())
            .heightIn(min = height).padding(horizontal = side, vertical = 12.dp),
            horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.SpaceBetween) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp), content = top)
            if (r.saved?.platform != Platform.DLNA) Box(Modifier.padding(vertical = 14.dp)) { DirectionPad(r, pad) }
            else Text("Control media already playing on this device.", color = soft)
            Deck(r, row)
        }
    }

    if (help) Sheet("Watching YouTube", { help = false }) {
        Text("Direct launch hasn’t been confirmed. Use Home or Internet Video to look for YouTube. If the app is available, open Settings → Link with TV code. On your phone, open YouTube → Cast → Link with TV code and enter the code there.",
            color = soft)
        PrimaryButton("Got it") { help = false }
    }
    if (power) {
        val wake = r.saved?.wolEnabled == true
        Sheet(if (r.online) "Turn off TV?" else "TV power", { power = false }) {
            Text(if (wake) "The TV reports Wake-on-LAN is enabled. Waking requires network standby."
                else "Wake-on-LAN hasn’t been confirmed. Use the TV button or original remote to turn it on.", color = soft)
            if (r.online || wake) PrimaryButton(if (r.online) "Turn off" else "Send wake request", danger = r.online) {
                power = false
                if (r.online) r.press(POWER_OFF) else r.wake()
            }
            SecondaryButton("Close") { power = false }
        }
    }
}

@Composable private fun Header(r: Remote, power: () -> Unit) {
    Row(Modifier.fillMaxWidth().heightIn(min = 58.dp), verticalAlignment = Alignment.CenterVertically) {
        Row(Modifier.weight(1f).clip(RoundedCornerShape(20.dp))
            .semantics { stateDescription = r.status }.clickable(onClickLabel = "Choose TV") { r.settings() },
            verticalAlignment = Alignment.CenterVertically) {
            Dragon(46.dp)
            Spacer(Modifier.width(10.dp))
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(r.saved?.name ?: "Shenron", style = MaterialTheme.typography.titleLarge,
                    maxLines = 1, overflow = TextOverflow.Ellipsis)
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Box(Modifier.size(8.dp).background(if (r.online) emerald else soft, CircleShape))
                    Spacer(Modifier.width(7.dp))
                    Text(r.status, color = if (r.online) emerald else soft, style = MaterialTheme.typography.bodyMedium,
                        fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        IconButton(r::settings, Modifier.size(50.dp)) { Icon(icons.Settings, "TV settings", Modifier.size(25.dp), tint = soft) }
        Spacer(Modifier.width(4.dp))
        if (r.sony || POWER_OFF.nameIn(r.codes) != null) IconButton(power, Modifier.size(50.dp).background(obsidianHigh, CircleShape)) {
            Icon(icons.PowerSettingsNew, "Power", Modifier.size(25.dp), tint = red)
        }
    }
}

/** Ways to start watching. Only what this TV supports is shown. */
@Composable private fun Sources(r: Remote, height: Dp, type: () -> Unit, help: () -> Unit, tune: () -> Unit, cast: () -> Unit) {
    val keyboard = r.keyboard || r.gridAvailable
    val video = INTERNET_VIDEO.nameIn(r.codes) != null
    val shape = RoundedCornerShape(14.dp)
    Row(Modifier.fillMaxWidth().height(height), horizontalArrangement = Arrangement.spacedBy(4.dp)) {
        if (keyboard) Shortcut(Modifier.weight(1f), shape, icons.Keyboard, "Keyboard", r.online, ivory, action = type)
        if (video) Key(r, INTERNET_VIDEO, "Internet Video", Modifier.weight(1f).fillMaxHeight(),
            shape, SolidColor(Color.Transparent)) { KeyFace(icons.LiveTv, "Video", it) }
        if (r.channels) Shortcut(Modifier.weight(1f), shape, icons.Dialpad, "Channels", r.online, ivory, action = tune)
        val known = r.youtube != null
        if (r.sony) Shortcut(Modifier.weight(1f), shape, if (known) icons.SmartDisplay else icons.HelpOutline, "YouTube",
            r.online, if (known) ivory else soft, if (known) "YouTube" else "YouTube help") {
            if (r.youtube == null) help() else r.launchYoutube()
        }
        Shortcut(Modifier.weight(1f), shape, if (r.casting) icons.CastConnected else icons.Cast,
            if (r.casting) "Sharing" else "Cast", true, if (r.casting) emerald else ivory, action = cast)
    }
}
