package com.homeremote.bravia

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.*
import androidx.compose.foundation.interaction.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import com.homeremote.bravia.tv.TvKey
import com.homeremote.bravia.tv.TvKey.*
import kotlinx.coroutines.delay
import kotlin.math.*


@Composable internal fun Dragon(size: Dp) {
    Image(painterResource(R.drawable.shenron), null, Modifier.size(size).clip(CircleShape))
}

/** A TV key. Tap sends once; keys that repeat keep sending while held. */
@Composable internal fun Key(r: Remote, key: TvKey, label: String, modifier: Modifier, shape: Shape,
                             fill: Brush? = null, ink: Color = ivory, shrink: Boolean = true,
                             content: @Composable (Color) -> Unit) {
    val enabled = r.online && key.nameIn(r.codes) != null
    val source = remember { MutableInteractionSource() }
    val held by source.collectIsPressedAsState()
    val haptic = LocalHapticFeedback.current
    var repeated by remember { mutableStateOf(false) }
    LaunchedEffect(held, enabled) {
        if (held && enabled) {
            repeated = false
            if (key.repeats) {
                delay(390)
                repeated = true
                while (true) { r.press(key, true); delay(if (key == VOLUME_UP || key == VOLUME_DOWN) 180 else 145) }
            }
        }
    }
    val scale by animateFloatAsState(if (held && shrink) .94f else 1f, tween(90), label = "press")
    val glow by animateColorAsState(if (held) emerald.copy(alpha = .38f) else emerald.copy(alpha = 0f), tween(if (held) 45 else 280), label = "glow")
    Box(modifier.graphicsLayer { scaleX = scale; scaleY = scale }.clip(shape)
        .then(if (fill != null) Modifier.background(fill) else Modifier).background(Brush.radialGradient(listOf(glow.copy(alpha=glow.alpha*.26f),glow)))
        .drawWithContent {
            drawContent()
            if (!shrink && glow.alpha > 0f) {
                val focus = when(key) {
                    UP -> Offset(size.width/2,0f)
                    DOWN -> Offset(size.width/2,size.height)
                    LEFT -> Offset(0f,size.height/2)
                    else -> Offset(size.width,size.height/2)
                }
                drawRect(Brush.radialGradient(listOf(Color.White.copy(alpha=glow.alpha*2f),Color.Transparent),focus,size.minDimension*.65f))
            }
        }
        .semantics { contentDescription = label }
        .clickable(source, indication = ripple(), enabled = enabled, role = Role.Button) {
            if (!repeated) r.press(key)
            repeated = false
            haptic.performHapticFeedback(HapticFeedbackType.LongPress)
        }, contentAlignment = Alignment.Center) { content(if (enabled) ink else dim) }
}

@Composable internal fun KeyFace(icon: ImageVector, label: String?, ink: Color, size: Dp = 25.dp) {
    Column(Modifier.padding(horizontal = 2.dp), horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Icon(icon, null, Modifier.size(size), ink)
        if (label != null) Text(label, color = if (ink == ivory) Color(0xFFCED4DA) else ink,
            style = MaterialTheme.typography.labelSmall, maxLines = 1, overflow = TextOverflow.Ellipsis,
            textAlign = TextAlign.Center)
    }
}

@Composable internal fun Shortcut(modifier: Modifier, shape: Shape, icon: ImageVector, label: String, enabled: Boolean,
                                  ink: Color, description: String = label, action: () -> Unit) {
    Box(modifier.fillMaxHeight().clip(shape).background(Color.Transparent)
        .semantics { contentDescription = description }
        .clickable(enabled = enabled, role = Role.Button, onClick = action), contentAlignment = Alignment.Center) {
        KeyFace(icon, label, if (enabled) ink else dim)
    }
}

/** One quarter of the pad ring, sized to its own bounds so touch and TalkBack match what is drawn. */
private class Wedge(private val key: TvKey, private val hub: Float) : Shape {
    override fun createOutline(size: Size, layoutDirection: LayoutDirection, density: Density): Outline {
        val outer = max(size.width, size.height) / sqrt(2f)
        val inner = outer * hub
        val (center, middle) = when (key) {
            UP -> Offset(size.width / 2, outer) to 270f
            DOWN -> Offset(size.width / 2, size.height - outer) to 90f
            LEFT -> Offset(outer, size.height / 2) to 180f
            else -> Offset(size.width - outer, size.height / 2) to 0f
        }
        val half = with(density) { 2.dp.toPx() }
        fun trim(radius: Float) = Math.toDegrees(asin(half / radius).toDouble()).toFloat()
        return Outline.Generic(Path().apply {
            arcTo(Rect(center, outer), middle - 45 + trim(outer), 90 - 2 * trim(outer), true)
            arcTo(Rect(center, inner), middle + 45 - trim(inner), -(90 - 2 * trim(inner)), false)
            close()
        })
    }
}


@Composable internal fun DirectionPad(r: Remote, diameter: Dp) {
    val hub = .425f
    val bezel = 8.dp
    val radius = diameter / 2 - bezel
    Box(Modifier.size(diameter), contentAlignment = Alignment.Center) {
        OrbitRim(radius * 2,r.online)
        val long = radius * 1.41421f
        val deep = radius * (1 - hub * .7071f)
        @Composable fun wedge(key: TvKey, icon: ImageVector, label: String, place: Modifier) =
            Key(r, key, label, place, remember(key) { Wedge(key, hub) }, shrink = false) {
                Icon(icon, null, Modifier.size(46.dp), it)
            }
        wedge(UP, Icons.Rounded.KeyboardArrowUp, "Up",
            Modifier.align(Alignment.TopCenter).offset(y = bezel).size(long, deep))
        wedge(DOWN, Icons.Rounded.KeyboardArrowDown, "Down",
            Modifier.align(Alignment.BottomCenter).offset(y = -bezel).size(long, deep))
        wedge(LEFT, Icons.Rounded.KeyboardArrowLeft, "Left",
            Modifier.align(AbsoluteAlignment.CenterLeft).absoluteOffset(x = bezel).size(deep, long))
        wedge(RIGHT, Icons.Rounded.KeyboardArrowRight, "Right",
            Modifier.align(AbsoluteAlignment.CenterRight).absoluteOffset(x = -bezel).size(deep, long))
        Box(Modifier.size(radius * 1.14f).background(Brush.radialGradient(0f to Color.Transparent,.61f to Color(0x3015ff99),1f to Color.Transparent), CircleShape))
        Key(r, OK, "OK", Modifier.size(radius * hub * 2 - 12.dp).border(2.dp, Brush.verticalGradient(listOf(ivory,Color(0xff19825b),emerald)), CircleShape), CircleShape,
            Brush.verticalGradient(listOf(Color(0xff31594b),Color(0xff08110f),Color(0xff076743))), ivory) {
            Text("OK", color = it, fontSize = 27.sp, fontWeight = FontWeight.Black, letterSpacing = (-.5).sp)
        }
    }
}

/** Frequent keys in the thumb zone: a joined 4 x 2 block beside a tall volume rocker. */
@Composable internal fun Deck(r: Remote, row: Dp) {
    if (r.saved?.platform == com.homeremote.bravia.tv.Platform.DLNA) {
        Row(Modifier.fillMaxWidth().height(row).panel(16.dp).clip(RoundedCornerShape(16.dp)).background(glass)) {
            listOf(PREVIOUS to Icons.Rounded.SkipPrevious, PLAY to Icons.Rounded.PlayArrow,
                PAUSE to Icons.Rounded.Pause, NEXT to Icons.Rounded.SkipNext).forEach { (key, icon) ->
                Key(r, key, key.names.first(), Modifier.weight(1f).fillMaxHeight(), RoundedCornerShape(12.dp)) {
                    KeyFace(icon, null, it, 32.dp)
                }
            }
        }
        return
    }
    val gap = 9.dp
    Row(Modifier.fillMaxWidth().height(row * 2 + gap), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(gap)) {
            val muted = r.volume?.muted == true
            Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(gap)) {
                val fill = glass
                @Composable fun key(key: TvKey, icon: ImageVector, label: String, ink: Color = ivory, back: Brush = fill) =
                    Key(r, key, label, Modifier.weight(1f).fillMaxHeight().panel(16.dp), RoundedCornerShape(16.dp), back, ink) {
                        KeyFace(icon, label, it)
                    }
                key(BACK, Icons.Rounded.KeyboardReturn, "Back")
                key(HOME, Icons.Rounded.Home, "Home")
                key(INPUT, Icons.Rounded.Input, "Input")
                key(MUTE, if (muted) Icons.Rounded.VolumeOff else Icons.Rounded.VolumeUp, "Mute",
                    if (muted) red else ivory, if (muted) SolidColor(redDeep) else fill)
            }
            Row(Modifier.weight(1f).panel(16.dp).clip(RoundedCornerShape(16.dp)).background(glass)) {
                @Composable fun key(key: TvKey, icon: ImageVector, label: String, main: Boolean = false) =
                    Key(r, key, label, Modifier.weight(1f).fillMaxHeight(), RoundedCornerShape(12.dp),
                        ink = if (main) ivory else soft) {
                        KeyFace(icon, null, it, if (main) 34.dp else 29.dp)
                    }
                key(PREVIOUS, Icons.Rounded.SkipPrevious, "Previous")
                key(PLAY, Icons.Rounded.PlayArrow, "Play", true)
                key(PAUSE, Icons.Rounded.Pause, "Pause", true)
                key(NEXT, Icons.Rounded.SkipNext, "Next")
            }
        }
        val v = r.volume
        Column(Modifier.width(66.dp).fillMaxHeight().panel(18.dp).clip(RoundedCornerShape(18.dp))
            .background(glass),
            horizontalAlignment = Alignment.CenterHorizontally) {
            Key(r, VOLUME_UP, "Volume up", Modifier.weight(1f).fillMaxWidth(), RoundedCornerShape(18.dp)) {
                Icon(Icons.Rounded.Add, null, Modifier.size(30.dp), it)
            }
            Column(Modifier.clearAndSetSemantics {
                contentDescription = when { v == null -> "Volume unknown"; v.muted -> "Volume ${v.level}, muted"; else -> "Volume ${v.level}" }
            }, horizontalAlignment = Alignment.CenterHorizontally) {
                if (row >= 74.dp) Text(if (v?.muted == true) "Muted" else "Volume", maxLines = 1,
                    color = if (r.online) Color(0xFFAEB6BF) else dim, style = MaterialTheme.typography.labelSmall)
                Text(v?.level?.toString() ?: "–", color = when { v == null -> dim; v.muted -> soft; else -> emerald },
                    fontSize = 21.sp, lineHeight = 24.sp, fontWeight = FontWeight.Black)
            }
            Key(r, VOLUME_DOWN, "Volume down", Modifier.weight(1f).fillMaxWidth(), RoundedCornerShape(18.dp)) {
                Icon(Icons.Rounded.Remove, null, Modifier.size(30.dp), it)
            }
        }
    }
}

/** Bottom sheet used for every secondary task, so its actions stay under the thumb. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable internal fun Sheet(title: String, close: () -> Unit, locked: Boolean = false,
                               content: @Composable ColumnScope.() -> Unit) {
    val hold by rememberUpdatedState(locked)
    val allow = remember { { next: SheetValue -> next != SheetValue.Hidden || !hold } }
    ModalBottomSheet(onDismissRequest = close,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true, confirmValueChange = allow),
        shape = RoundedCornerShape(topStart = 32.dp, topEnd = 32.dp), sheetMaxWidth = 520.dp,
        containerColor = obsidian, contentColor = ivory, scrimColor = Color(0xB3000000),
        dragHandle = { Box(Modifier.padding(top = 12.dp, bottom = 16.dp).size(44.dp, 5.dp).background(edge, CircleShape)) }) {
        Column(Modifier.fillMaxWidth().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp).padding(bottom = 18.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)) {
            Text(title, Modifier.semantics { heading() }, style = MaterialTheme.typography.headlineSmall)
            content()
        }
    }
}

@Composable internal fun PrimaryButton(text: String, modifier: Modifier = Modifier.fillMaxWidth(), enabled: Boolean = true,
                                       danger: Boolean = false, action: () -> Unit) {
    Button(action, modifier.heightIn(min = 58.dp), enabled, RoundedCornerShape(20.dp), ButtonDefaults.buttonColors(
        containerColor = if (danger) red else emerald, contentColor = if (danger) Color(0xFF3A0907) else night,
        disabledContainerColor = obsidianHigh, disabledContentColor = dim)) {
        Text(text, fontSize = 17.sp, fontWeight = FontWeight.ExtraBold, textAlign = TextAlign.Center)
    }
}

@Composable internal fun SecondaryButton(text: String, modifier: Modifier = Modifier.fillMaxWidth(), enabled: Boolean = true,
                                         action: () -> Unit) {
    Button(action, modifier.heightIn(min = 54.dp), enabled, RoundedCornerShape(20.dp), ButtonDefaults.buttonColors(
        containerColor = obsidianHigh, contentColor = ivory,
        disabledContainerColor = obsidian, disabledContentColor = dim)) {
        Text(text, style = MaterialTheme.typography.labelLarge, textAlign = TextAlign.Center)
    }
}

/** Channel keys and number pad. Stays open so channels can be changed one after another. */
@Composable internal fun Channels(r: Remote, close: () -> Unit) = Sheet("Channels", close) {
    var box by remember { mutableStateOf(false) }
    val shape = RoundedCornerShape(16.dp)
    fun has(key: TvKey) = key.nameIn(r.codes) != null
    @Composable fun RowScope.key(key: TvKey, label: String, face: @Composable (Color) -> Unit) =
        Key(r, key, label, Modifier.weight(1f).height(62.dp).panel(16.dp), shape, glass, content = face)
    @Composable fun RowScope.digit(n: Int) = key(TvKey.digits[n], "$n") {
        Text("$n", color = it, fontSize = 25.sp, fontWeight = FontWeight.Bold)
    }
    val line = Arrangement.spacedBy(9.dp)
    if (!r.online) Text(r.status, color = soft)
    if (has(CHANNEL_UP) || has(CHANNEL_DOWN) || has(GUIDE)) Row(Modifier.fillMaxWidth(), line) {
        key(CHANNEL_DOWN, "Channel down") { KeyFace(Icons.Rounded.KeyboardArrowDown, "Ch −", it) }
        if (has(GUIDE)) key(GUIDE, "Guide") { KeyFace(Icons.Rounded.CalendarViewDay, "Guide", it) }
        key(CHANNEL_UP, "Channel up") { KeyFace(Icons.Rounded.KeyboardArrowUp, "Ch +", it) }
    }
    if (TvKey.digits.any(::has)) Column(verticalArrangement = line) {
        listOf(1..3, 4..6, 7..9).forEach { row ->
            Row(Modifier.fillMaxWidth(), line) { row.forEach { digit(it) } }
        }
        Row(Modifier.fillMaxWidth(), line) {
            key(BACK, "Back") { KeyFace(Icons.Rounded.KeyboardReturn, null, it) }
            digit(0)
            key(OK, "OK") { Text("OK", color = it, fontSize = 20.sp, fontWeight = FontWeight.Black) }
        }
    }
    if (box) Text(if (r.sony) "Turn on HDMI-CEC in the box’s settings. On the TV, open Settings → External Inputs → HDMI Set-up → Device Control Keys and choose Tuning Keys. Names vary by model. If the box still ignores these keys, it can’t be controlled through the TV."
        else "These keys go to the device you connected to. It must pass them to the box over HDMI-CEC, and the box must accept them. An Android TV or Google TV box can be added as its own device instead.", color = soft)
    else TextButton({ box = true }, Modifier.heightIn(min = 48.dp)) { Text("Using a set-top box?") }
}
