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
    Canvas(Modifier.size(diameter).alpha(if (online) 1f else .42f)) {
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

@Composable internal fun OrbitIntro(finish: () -> Unit) {
    val time = remember { Animatable(0f) }
    LaunchedEffect(Unit) {
        time.animateTo(1f,tween(1750,easing=LinearEasing))
        finish()
    }
    Box(Modifier.fillMaxSize().graphicsLayer { alpha = ((1f-time.value)*5f).coerceIn(0f,1f) }
        .background(night).clickable(onClickLabel="Skip intro",onClick=finish),contentAlignment=Alignment.Center) {
        Canvas(Modifier.fillMaxSize()) {
            val p = time.value
            val w = size.minDimension
            val settle = FastOutSlowInEasing.transform(((p-.21f)*2.45f).coerceIn(0f,1f))
            val y = center.y+w*.36f
            drawCircle(Brush.radialGradient(listOf(Color(0x5500a468),Color.Transparent),center,w*.64f),w*.64f)
            // Project a tapering helix into a low, elliptical pedestal as the mark arrives.
            for (layer in 0..2) {
                var prev = Offset.Zero
                for (i in 0..180) {
                    val f = i/180f
                    val a = f*2*PI*(3-2*settle) + p*6
                    val depth = sin(a).toFloat()
                    val pt = Offset(center.x+w*(.34f+.035f*cos(a*2).toFloat()*(1-settle))*cos(a).toFloat(),
                        y + w*(depth*.066f - (1-f)*.93f*(1-settle)))
                    if (i>0) {
                        val shine = (.5f+.5f*cos(a*3-p*10).toFloat()).pow(5)
                        val color = when(layer) {
                            0 -> Color(0x0b00ff90)
                            1 -> lerp(Color(0xff026341),emerald,shine)
                            else -> lerp(emerald,Color.White,shine)
                        }
                        drawLine(color,prev,pt,w*when(layer){0->.063f;1->.013f;else->.002f}*(1+depth*.56f),
                            StrokeCap.Round,alpha=(f*4+settle).coerceAtMost(1f))
                    }
                    prev = pt
                }
            }
        }
        Column(Modifier.graphicsLayer {
            val reveal = FastOutSlowInEasing.transform(((time.value-.27f)*3.15f).coerceIn(0f,1f))
            alpha=reveal
            scaleX=.73f+.27f*reveal
            scaleY=scaleX
            translationY=-size.height*.12f*reveal
        }, horizontalAlignment=Alignment.CenterHorizontally) {
            Box(Modifier.fillMaxWidth(.46f).aspectRatio(1f)) {
                Image(androidx.compose.ui.res.painterResource(R.drawable.shenron),null,
                    Modifier.fillMaxSize().graphicsLayer { compositingStrategy=CompositingStrategy.Offscreen }
                        .drawWithContent { drawContent(); drawRect(Brush.radialGradient(.63f to Color.Black,1f to Color.Transparent,radius=size.width*.5f),blendMode=BlendMode.DstIn) })
            }
            Text("Shenron’s Remote",fontSize=26.sp,fontWeight=FontWeight.Bold,letterSpacing=(-.8).sp)
        }
    }
}