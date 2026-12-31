package com.homeremote.bravia

import androidx.compose.animation.core.*
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.layout.*
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.*
import kotlin.math.*

internal val glass = Brush.linearGradient(listOf(Color(0xff1b2926),Color(0xff0f1817),Color(0xff0b1211)))
internal fun Modifier.panel(round: Dp) = border(1.dp, Brush.linearGradient(listOf(
    Color(0x385d8175),Color(0x11244036),Color(0x28557266))), androidx.compose.foundation.shape.RoundedCornerShape(round))

private val glints = Brush.sweepGradient(
    0f to Color(0xff075337),.075f to emerald,.103f to Color.White,.13f to Color(0xff04b576),
    .22f to Color(0xff002e22),.34f to Color(0xff16ef92),.351f to Color.White,
    .38f to Color(0xff039968),.48f to Color(0xff013026),.58f to Color(0xff00bf69),
    .614f to Color.White,.64f to Color(0xff1dfaa2),.72f to Color(0xff003324),
    .83f to Color(0xff00b471),.873f to Color.White,.9f to emerald,1f to Color(0xff075337))

@Composable internal fun OrbitRim(diameter: Dp, online: Boolean) {
    val entry = remember { Animatable(0f) }
    LaunchedEffect(online) { entry.snapTo(0f); entry.animateTo(1f,tween(920,easing=LinearOutSlowInEasing)) }
    val spot = LocalOrbitSpot.current
    DisposableEffect(spot) { onDispose { spot.bounds = null } }
    Canvas(Modifier.size(diameter).onGloballyPositioned { spot.bounds = it.boundsInRoot() }.alpha(if (online) 1f else .42f)) {
        val r = size.minDimension/2
        val t = r*.078f
        drawCircle(Brush.radialGradient(listOf(Color(0xff010504),Color(0xff081612),Color(0xff01100c)),radius=r))
        rotate(84f * (1-entry.value)) {
            drawCircle(glints,r-t/2,style=Stroke(t))
            drawCircle(Brush.radialGradient(.0f to Color.Transparent,.92f to Color.Transparent,
                .939f to Color(0x99001911),.966f to Color(0x58003022),1f to Color.Transparent,radius=r),r)
            drawCircle(glints,r-t,style=Stroke(1.dp.toPx()))
            drawCircle(glints,r-1f,style=Stroke(2f))
            rotate(9f) { drawOval(glints,Offset(t*.22f,t*.5f),Size(r*2-t*.44f,r*2-t),.68f,Stroke(1.6f)) }
            // Thin overlapping caustics follow the curvature of the polished edge.
            rotate(24f) {
                drawOval(glints,Offset(t*.08f,t*.87f),Size(2*r-t*.16f,2*r-t*1.74f),.74f,Stroke(.65.dp.toPx()))
            }
            for (a in listOf(37f,126f,221f,314f)) rotate(a) {
                val p = Offset(r*2-t*.47f,r)
                scale(.55f,1.25f,p) {
                    drawCircle(Brush.radialGradient(listOf(Color(0x4d41ffae),Color.Transparent),p,t*4.6f),t*4.6f,p)
                }
                scale(.24f,1.15f,p) {
                    drawCircle(Brush.radialGradient(listOf(Color(0xddffffff),Color(0x6641ffae),Color.Transparent),p,t*2.25f),t*2.25f,p)
                }
                drawArc(Color(0xccdefff2),-6f,12f,false,Offset(t*.125f,t*.125f),Size(2*r-t*.25f,2*r-t*.25f),style=Stroke(.65.dp.toPx()))
            }
        }
    }
}

/** Where the live pad's rim sits, so the launch ring can land exactly on it. Null while no pad is shown. */
internal class OrbitSpot { var bounds by mutableStateOf<Rect?>(null) }
internal val LocalOrbitSpot = staticCompositionLocalOf { OrbitSpot() }

private const val LAND = 1450f     // ribbon closes into the ring
private const val HANDOFF = 2850f  // ring lifts off towards the pad
private const val END = 3600f
private const val SEGMENTS = 168

private fun ease(x: Float): Float { val t = x.coerceIn(0f, 1f); return t * t * (3 - 2 * t) }
private fun swift(x: Float): Float { val t = 1 - x.coerceIn(0f, 1f); return 1 - t * t * t * t }
private fun mix(a: Float, b: Float, t: Float) = a + (b - a) * t
private fun span(ms: Float, from: Float, to: Float) = (ms - from) / (to - from)

/**
 * A band of cut glass in 3D, projected on the CPU. The same band is the falling ribbon, the pedestal and
 * finally the rim of the directional pad. Buffers are reused, so a frame allocates next to nothing.
 */
private class GlassBand {
    private val x = FloatArray(SEGMENTS + 1); private val y = FloatArray(SEGMENTS + 1)
    private val ex = FloatArray(SEGMENTS + 1); private val ey = FloatArray(SEGMENTS + 1)
    private val depth = FloatArray(SEGMENTS + 1); private val shine = FloatArray(SEGMENTS + 1)
    private val show = FloatArray(SEGMENTS + 1)
    private val mesh = FloatArray(SEGMENTS * 12); private val tint = IntArray(SEGMENTS * 12)
    private val paint = android.graphics.Paint().apply { isAntiAlias = true; color = android.graphics.Color.WHITE }
    private val glintAt = floatArrayOf(37f, 126f, 221f, 314f)
    private val solid = android.os.Build.VERSION.SDK_INT >= 29

    fun pose(ms: Float, w: Float, centre: Offset, radius: Float, morph: Float, strand: Int) {
        val head = swift(ms / LAND)
        val settle = ease(span(ms, LAND - 620f, LAND + 90f))
        val spin = (1 - morph) * (ms / 1000f * 1.5f + strand * 2.2f)
        val headAngle = head * 19f + spin
        val sweep = mix(11.5f, 2 * PI.toFloat(), settle)
        val tilt = mix(.19f + .1f * (1 - settle), 1f, morph)
        val upright = sqrt(1 - tilt * tilt)
        val lens = .36f * (1 - morph)
        val band = mix(w * mix(.1f, .066f, settle), radius * .078f, morph)
        for (i in 0..SEGMENTS) {
            val u = i / SEGMENTS.toFloat()
            val back = (1 - u) * (1 - settle)
            val a = headAngle - (1 - u) * sweep
            // Loose near the tail, drawn tight by the time it lands
            val r = radius * (1 + back * (.42f + .22f * sin(a * .7f + strand)) + (1 - head) * .5f)
            val rise = -w * (1.5f * back + 1.7f * (1 - head)) + strand * w * .05f * (1 - settle)
            val c = cos(a); val s = sin(a)
            val twist = (1 - settle) * sin(u * 7f + ms * .002f) * .8f
            val flat = mix(twist, 1f, morph)
            val z = r * s
            val p = 1 / (1 - z / w * lens)
            x[i] = centre.x + r * c * p
            y[i] = centre.y + (rise * upright + z * tilt) * p
            val taper = if (settle >= 1f) 1f else mix(min(1f, u * 5f) * min(1f, (1 - u) * 14f + .1f), 1f, settle)
            val thick = band * taper
            // Edge offset: up the side of the pedestal, turning inwards to become a flat rim
            ex[i] = -c * thick * flat * p
            ey[i] = (-upright * thick * (1 - abs(flat)) - s * thick * flat * tilt) * p
            depth[i] = s
            show[i] = mix(min(1f, u * 3f), 1f, settle)
            var g = 0f
            val degrees = Math.toDegrees((a - spin * .4f).toDouble()).toFloat()
            for (k in glintAt) {
                val d = ((degrees - k) % 360f + 540f) % 360f - 180f
                g += exp(-d * d / 150f)
            }
            shine[i] = (g + .55f * (.5f + .5f * sin(a * 3 - ms * .004f)).pow(7) * (1 - morph)).coerceAtMost(1f)
        }
    }

    private fun argb(alpha: Float, white: Float, bright: Float): Int {
        val glow = white.coerceIn(0f, 1f); val light = bright.coerceIn(0f, 1f)
        val r = mix(mix(1f, 38f, light), 236f, glow); val g = mix(mix(58f, 205f, light), 255f, glow); val b = mix(mix(41f, 132f, light), 246f, glow)
        return android.graphics.Color.argb((alpha.coerceIn(0f, 1f) * 255).toInt(), r.toInt(), g.toInt(), b.toInt())
    }

    private var at = 0
    private fun point(px: Float, py: Float, color: Int) { mesh[at * 2] = px; mesh[at * 2 + 1] = py; tint[at++] = color }
    private fun quad(i: Int, a: Float, b: Float, near: Int, far: Int, near2: Int, far2: Int) {
        val j = i + 1
        val ax = x[i] + ex[i] * a; val ay = y[i] + ey[i] * a; val bx = x[i] + ex[i] * b; val by = y[i] + ey[i] * b
        val cx = x[j] + ex[j] * b; val cy = y[j] + ey[j] * b; val dx = x[j] + ex[j] * a; val dy = y[j] + ey[j] * a
        point(ax, ay, near); point(bx, by, far); point(cx, cy, far2)
        point(ax, ay, near); point(cx, cy, far2); point(dx, dy, near2)
    }
    private fun flush(canvas: android.graphics.Canvas) {
        canvas.drawVertices(android.graphics.Canvas.VertexMode.TRIANGLES, at * 2, mesh, 0, null, 0, tint, 0, null, 0, 0, paint)
        at = 0
    }

    /** [front] picks the half nearer the viewer, so the mark can stand inside the ring. */
    fun draw(canvas: android.graphics.Canvas, front: Boolean, alpha: Float, line: Float) {
        fun mine(i: Int) = (depth[i] + depth[i + 1] >= 0) == front
        if (solid) {
            for (i in 0 until SEGMENTS) if (mine(i)) {
                val a = alpha * .2f * show[i]; val none = argb(0f, 0f, 1f)
                val m = argb(a * (.45f + shine[i]), .1f, 1f); val n = argb(a * (.45f + shine[i + 1]), .1f, 1f)
                quad(i, .5f, 2.4f, m, none, n, none)
            }
            flush(canvas)
            for (i in 0 until SEGMENTS) if (mine(i)) {
                val a = alpha * .2f * show[i]; val none = argb(0f, 0f, 1f)
                val m = argb(a * (.45f + shine[i]), .1f, 1f); val n = argb(a * (.45f + shine[i + 1]), .1f, 1f)
                quad(i, .5f, -1.4f, m, none, n, none)
            }
            flush(canvas)
            for (i in 0 until SEGMENTS) if (mine(i)) {
                val body = alpha * show[i] * if (front) .94f else .7f
                val g = shine[i] * shine[i]; val h = shine[i + 1] * shine[i + 1]
                quad(i, 0f, 1f, argb(body, g * .75f, .2f + g), argb(body, g, .55f + g), argb(body, h * .75f, .2f + h), argb(body, h, .55f + h))
            }
            flush(canvas)
        }
        paint.style = android.graphics.Paint.Style.STROKE
        paint.strokeCap = android.graphics.Paint.Cap.ROUND
        for (i in 0 until SEGMENTS) if (mine(i)) {
            val g = shine[i]
            if (!solid) { // Hardware canvases before Android 10 cannot draw meshes
                paint.strokeWidth = hypot(ex[i], ey[i]) + line
                paint.color = argb(alpha * show[i] * .8f, g * g * .8f, .25f + g)
                canvas.drawLine(x[i] + ex[i] / 2, y[i] + ey[i] / 2, x[i + 1] + ex[i + 1] / 2, y[i + 1] + ey[i + 1] / 2, paint)
            }
            paint.color = argb(alpha * show[i] * (.55f + .45f * g), .12f + g * .88f, 1f)
            paint.strokeWidth = line * (.8f + g * 1.1f)
            canvas.drawLine(x[i], y[i], x[i + 1], y[i + 1], paint)
            canvas.drawLine(x[i] + ex[i], y[i] + ey[i], x[i + 1] + ex[i + 1], y[i + 1] + ey[i + 1], paint)
        }
        paint.style = android.graphics.Paint.Style.FILL
        paint.color = android.graphics.Color.WHITE
    }
}

private val markFilter = ColorFilter.colorMatrix(ColorMatrix(floatArrayOf(
    1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 0f, 0f, 1f, 0f, 0f, 4f, 4f, 4f, 0f, -96f)))

@Composable internal fun OrbitIntro(finish: () -> Unit) {
    val time = remember { Animatable(0f) }
    val leave = remember { Animatable(1f) }
    var skipped by remember { mutableStateOf(false) }
    val spot = LocalOrbitSpot.current
    val main = remember { GlassBand() }
    val wisp = remember { GlassBand() }
    val sparks = remember { kotlin.random.Random(7).let { r -> Array(54) { floatArrayOf(r.nextFloat(), r.nextFloat(), r.nextFloat(), r.nextFloat()) } } }
    var origin by remember { mutableStateOf(Offset.Zero) }

    LaunchedEffect(skipped) {
        if (skipped) leave.animateTo(0f, tween(220))
        else {
            // Let the cold start settle, otherwise the opening frames are dropped.
            repeat(3) { withFrameNanos { } }
            time.animateTo(END, tween(END.toInt(), easing = LinearEasing))
        }
        finish()
    }
    androidx.activity.compose.BackHandler { skipped = true }

    fun morph() = ease(span(time.value, HANDOFF, END - 150f))
    /** Ring centre and radius: resting under the mark, then flying to the pad (or out past the screen edge). */
    fun DrawScope.ring(): Pair<Offset, Float> {
        val w = min(size.width, size.height * .62f)
        val rest = Offset(center.x, center.y + w * .47f)
        val pad = spot.bounds
        val m = morph()
        return if (pad == null) lerp(rest, center, m) to w * mix(.35f, 1.5f, m)
        else lerp(rest, pad.center - origin, m) to mix(w * .35f, pad.width / 2, m)
    }

    Box(Modifier.fillMaxSize().onGloballyPositioned { origin = it.positionInRoot() }
        .graphicsLayer { alpha = leave.value }
        .clickable(remember { androidx.compose.foundation.interaction.MutableInteractionSource() }, null, onClickLabel = "Skip intro") { skipped = true },
        contentAlignment = Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val ms = time.value
            val w = min(size.width, size.height * .62f)
            val out = morph()
            val (centre, radius) = ring()
            // The remote is already running underneath. Uncover it as the ring takes its place.
            drawRect(night, alpha = 1 - ease(if (spot.bounds == null) out * 1.8f - .3f else out * 6f - 5f))
            val lit = ease(ms / 900f) * (1 - out)
            drawCircle(Brush.radialGradient(listOf(Color(0x6600a468), Color(0x2200603c), Color.Transparent), center, w * .95f), w * .95f, center, alpha = lit * (.8f + .2f * sin(ms * .003f)))
            // Pool of light on the floor
            val landed = ease(span(ms, LAND - 260f, LAND + 240f)) * (1 - ease(out * 2.4f))
            if (landed > 0) scale(1f, .2f, centre) {
                drawCircle(Brush.radialGradient(listOf(Color(0x8829f59a), Color(0x33009d5f), Color.Transparent), centre, radius * 2f), radius * 2f, centre, alpha = landed)
            }
            // Shock rings leave the pedestal on impact
            for (k in 0..2) {
                val f = span(ms, LAND + k * 130f, LAND + 900f + k * 170f)
                if (f in 0f..1f) scale(1f, .2f, centre) {
                    drawCircle(emerald, radius * (1 + swift(f) * (1.5f + k * .5f)), centre, alpha = (1 - f) * (1 - f) * .75f, style = Stroke((1 - f) * 7.dp.toPx() + 1f))
                }
            }
            val visible = if (spot.bounds == null) 1 - ease(out * 1.35f) else 1f
            wisp.pose(ms, w, centre, radius * mix(1.32f, 1f, max(out, ease(span(ms, LAND - 200f, LAND + 200f)))), out, 1)
            val veil = visible * (1 - ease(span(ms, LAND - 100f, LAND + 200f)))
            main.pose(ms, w, centre, radius, out, 0)
            drawIntoCanvas {
                if (veil > .01f) wisp.draw(it.nativeCanvas, false, veil * .4f, 1.dp.toPx())
                main.draw(it.nativeCanvas, false, visible, 1.2.dp.toPx())
            }
        }
        // The mark climbs out of the ring behind a line of light
        Column(Modifier.graphicsLayer {
            val rise = swift(span(time.value, LAND + 20f, LAND + 900f)); val go = ease(morph() * 2.1f)
            alpha = ease(span(time.value, LAND + 20f, LAND + 260f)) * (1 - go)
            translationY = -size.height * .1f + (1 - rise) * size.height * .26f + go * size.height * .2f
            scaleX = mix(.78f, 1f, rise) * (1 - go * .45f); scaleY = scaleX
            rotationX = (1 - rise) * -32f; cameraDistance = 14 * density
        }, horizontalAlignment = Alignment.CenterHorizontally) {
            Image(androidx.compose.ui.res.painterResource(R.drawable.shenron), null,
                Modifier.widthIn(max = 300.dp).fillMaxWidth(.64f).aspectRatio(1f).graphicsLayer { compositingStrategy = CompositingStrategy.Offscreen }
                    .drawWithContent {
                        // The artwork is on near-black, which the filter turns into transparency.
                        scale(1.36f) { this@drawWithContent.drawContent() }
                        val line = size.height * (1.08f - 1.3f * ease(span(time.value, LAND + 60f, LAND + 820f)))
                        drawRect(Brush.verticalGradient(listOf(Color.Transparent, Color.Black), line, line + size.height * .14f), blendMode = BlendMode.DstIn)
                        drawRect(Brush.verticalGradient(0f to Color.Transparent, .5f to Color(0xffb6ffe0), 1f to Color.Transparent,
                            startY = line + size.height * .02f, endY = line + size.height * .22f), blendMode = BlendMode.SrcAtop, alpha = .8f)
                        // A last glint across the finished mark
                        val glint = size.width * mix(-.6f, 1.6f, ease(span(time.value, 2200f, HANDOFF)))
                        drawRect(Brush.linearGradient(listOf(Color.Transparent, Color(0x66ffffff), Color.Transparent), Offset(glint - size.width * .2f, 0f), Offset(glint + size.width * .2f, size.width * .16f)), blendMode = BlendMode.SrcAtop)
                    }, colorFilter = markFilter)
            Text("Shenron’s Remote", Modifier.graphicsLayer {
                    compositingStrategy = CompositingStrategy.Offscreen
                    translationY = (1 - swift(span(time.value, LAND + 420f, LAND + 1000f))) * 18.dp.toPx()
                }.drawWithContent {
                    drawContent()
                    val edge = size.width * mix(-.35f, 1.35f, ease(span(time.value, LAND + 420f, LAND + 1100f)))
                    drawRect(Brush.horizontalGradient(listOf(Color.Black, Color.Transparent), edge - size.width * .3f, edge), blendMode = BlendMode.DstIn)
                },
                fontSize = 29.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-1).sp, color = ivory)
        }
        // Near half of the ring, plus embers, in front of the mark
        Canvas(Modifier.fillMaxSize()) {
            val ms = time.value
            val out = morph()
            val (centre, radius) = ring()
            val visible = if (spot.bounds == null) 1 - ease(out * 1.35f) else 1f
            drawIntoCanvas { main.draw(it.nativeCanvas, true, visible, 1.2.dp.toPx()) }
            val burst = span(ms, LAND - 40f, LAND + 1500f)
            if (burst in 0f..1f) for (s in sparks) {
                val a = s[0] * 2 * PI.toFloat(); val f = swift(burst * (.7f + s[1] * .6f))
                val far = radius * (1 + f * (.25f + s[2] * .9f))
                val at = Offset(centre.x + cos(a) * far, centre.y + sin(a) * far * .2f - f * radius * (.3f + s[3] * 1.9f) + burst * burst * radius * .4f)
                val fade = (1 - burst) * (.5f + .5f * sin(ms * .012f + s[1] * 40)) * (1 - out)
                drawCircle(Color(0x4436efa2), (2 + s[2] * 5).dp.toPx(), at, alpha = fade.coerceIn(0f, 1f))
                drawCircle(if (s[3] > .75f) Color(0xffffe08a) else Color(0xffc9ffe6), (.7f + s[2] * 1.3f).dp.toPx(), at, alpha = fade.coerceIn(0f, 1f))
            }
            // White-hot moment as the ribbon closes, and a softer one as the pad locks in
            val hit = exp(-((ms - LAND) / 110f).pow(2)) * .8f + exp(-((ms - END + 170f) / 90f).pow(2)) * .3f * visible
            if (hit > .01f) scale(1f, mix(.3f, 1f, out), centre) {
                drawCircle(Brush.radialGradient(.0f to Color(0x99eafff5), .4f to Color(0x5536efa2), 1f to Color.Transparent, center = centre, radius = radius * 1.7f), radius * 1.7f, centre, alpha = hit.coerceIn(0f, 1f))
            }
        }
        Text("Tap to skip", Modifier.align(Alignment.BottomCenter).navigationBarsPadding().padding(bottom = 22.dp)
            .graphicsLayer { alpha = ease(span(time.value, 500f, 1000f)) * (1 - ease(span(time.value, HANDOFF - 350f, HANDOFF))) * .8f },
            color = soft, fontSize = 14.sp)
    }
}
