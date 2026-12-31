package com.homeremote.bravia

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.PermMedia
import androidx.compose.material.icons.rounded.ScreenShare
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.dp
import com.homeremote.bravia.tv.TvKey

/** Hosts casting and returns the action that opens it. Call above any layout switch so a picked file survives rotation. */
@Composable
internal fun castSheet(remote: Remote): () -> Unit {
    val context = LocalContext.current
    val view = LocalView.current
    var show by rememberSaveable { mutableStateOf(false) }
    var file by rememberSaveable { mutableStateOf<Uri?>(null) }
    var hint by remember { mutableStateOf("") }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) {
        file = it
        show = true
        remote.castStatus = ""
    }
    DisposableEffect(remote.casting) {
        val previous = view.keepScreenOn
        if (remote.casting) view.keepScreenOn = true
        onDispose { view.keepScreenOn = previous }
    }
    if (show) Sheet("Cast to TV", { show = false }) {
        if (remote.canShare) Section(Icons.Rounded.PermMedia, "Local media",
            "Keep this app open while sharing. Use the remote’s playback controls. The TV must support the file format.") {
            if (remote.castStatus.isNotEmpty()) Text(remote.castStatus, color = emerald, style = MaterialTheme.typography.titleMedium)
            if (remote.casting) {
                PrimaryButton("Stop sharing", danger = true) { remote.stopCast(); file = null }
            } else {
                if (!remote.online) Text("Waiting for a paired TV…", color = emerald, style = MaterialTheme.typography.bodyMedium)
                val choose = {
                    runCatching { picker.launch(arrayOf("video/*", "image/*", "audio/*")) }
                        .onFailure { remote.castStatus = "No file picker available." }
                    Unit
                }
                val selected = file
                if (selected == null) PrimaryButton("Choose video, photo or audio", action = choose)
                else {
                    PrimaryButton("Cast selected file", enabled = remote.online) { remote.cast(selected) }
                    SecondaryButton("Choose another file", action = choose)
                }
            }
        }
        if (!remote.casting) Section(Icons.Rounded.ScreenShare, "Mirror your phone",
            "On the TV, choose Input → Screen mirroring. Open Screencast on your phone and select the TV. Some streaming apps restrict mirroring.") {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SecondaryButton("Input", Modifier.weight(1f),
                    enabled = remote.online && TvKey.INPUT.nameIn(remote.codes) != null) { remote.press(TvKey.INPUT) }
                SecondaryButton("Screencast", Modifier.weight(1.3f)) {
                    val opened = listOf(Settings.ACTION_CAST_SETTINGS, "android.settings.WIFI_DISPLAY_SETTINGS")
                        .any { action -> runCatching { context.startActivity(Intent(action)) }.isSuccess }
                    if (!opened) hint = "Search for Screencast in phone Settings or use the Quick Settings tile."
                }
            }
            if (hint.isNotEmpty()) Text(hint, color = emerald, style = MaterialTheme.typography.bodyMedium)
        }
        TextButton({ show = false }, Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Back to remote") }
    }
    return { show = true }
}

@Composable
private fun Section(icon: ImageVector, title: String, body: String, content: @Composable ColumnScope.() -> Unit) {
    Column(Modifier.fillMaxWidth().background(Color(0xFF191C20), RoundedCornerShape(26.dp)).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Icon(icon, null, Modifier.size(24.dp), emerald)
            Text(title, style = MaterialTheme.typography.titleMedium)
        }
        Text(body, color = soft, style = MaterialTheme.typography.bodyMedium)
        content()
    }
}
