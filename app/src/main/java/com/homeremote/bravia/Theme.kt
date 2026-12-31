package com.homeremote.bravia

import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.sp


internal val night = Color(0xFF0C0E10)
internal val obsidian = Color(0xFF191C20)
internal val obsidianHigh = Color(0xFF22262B)
internal val edge = Color(0xFF32363B)
internal val emerald = Color(0xFF49E2AB)
internal val jade = Color(0xFF13382D)
internal val ivory = Color(0xFFF7F8FA)
internal val soft = Color(0xFFAEB6BF)
internal val dim = Color(0xFF77818A)
internal val red = Color(0xFFFF827A)
internal val redDeep = Color(0xFF341F21)

private val base = Typography()
private val type = base.copy(
    headlineLarge = TextStyle(fontSize = 34.sp, lineHeight = 38.sp, fontWeight = FontWeight.Black, letterSpacing = (-1).sp),
    headlineSmall = TextStyle(fontSize = 24.sp, lineHeight = 29.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-.5).sp),
    titleLarge = TextStyle(fontSize = 21.sp, lineHeight = 26.sp, fontWeight = FontWeight.ExtraBold, letterSpacing = (-.4).sp),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 21.sp, fontWeight = FontWeight.Bold),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 23.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelLarge = TextStyle(fontSize = 15.sp, lineHeight = 20.sp, fontWeight = FontWeight.Bold),
    labelSmall = TextStyle(fontSize = 12.sp, lineHeight = 14.sp, fontWeight = FontWeight.SemiBold),
)

@Composable internal fun ShenronTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = darkColorScheme(
        primary = emerald, onPrimary = night, primaryContainer = jade, onPrimaryContainer = emerald,
        secondary = emerald, onSecondary = night, secondaryContainer = jade, onSecondaryContainer = emerald,
        background = night, onBackground = ivory, surface = obsidian, onSurface = ivory,
        surfaceContainerLow = Color(0xFF15181B), surfaceContainer = obsidian, surfaceContainerHigh = obsidianHigh,
        surfaceVariant = edge, onSurfaceVariant = soft, surfaceTint = Color.Transparent,
        outline = Color(0xFF59616B), outlineVariant = edge, error = red, onError = Color(0xFF3A0907)
    ), typography = type) {
        CompositionLocalProvider(LocalContentColor provides ivory,
            LocalTextStyle provides type.bodyLarge, content = content)
    }
}
