package com.homeremote.bravia.tv

/** Remote buttons, with the names the TV may report for them (first match wins). */
enum class TvKey(vararg val names: String, val repeats: Boolean = false) {
    UP("Up", repeats = true), DOWN("Down", repeats = true),
    LEFT("Left", repeats = true), RIGHT("Right", repeats = true),
    OK("Confirm", "DpadCenter", "Enter"), HOME("Home"), BACK("Return", "Back"), OPTIONS("Options", "ActionMenu"),
    VOLUME_UP("VolumeUp", repeats = true), VOLUME_DOWN("VolumeDown", repeats = true), MUTE("Mute"),
    PLAY("Play"), PAUSE("Pause"), PREVIOUS("Prev", "Previous"), NEXT("Next"),
    INPUT("Input"), POWER_OFF("PowerOff"), INTERNET_VIDEO("InternetVideo", "InternetVideos"),
    CHANNEL_UP("ChannelUp", repeats = true), CHANNEL_DOWN("ChannelDown", repeats = true), GUIDE("EPG", "GGuide", "Guide"),
    NUM_0("Num0"), NUM_1("Num1"), NUM_2("Num2"), NUM_3("Num3"), NUM_4("Num4"),
    NUM_5("Num5"), NUM_6("Num6"), NUM_7("Num7"), NUM_8("Num8"), NUM_9("Num9");
    companion object {
        val digits = listOf(NUM_0, NUM_1, NUM_2, NUM_3, NUM_4, NUM_5, NUM_6, NUM_7, NUM_8, NUM_9)
    }

    fun nameIn(codes: Map<String, String>) = names.firstOrNull { it in codes }
}

enum class Platform(val title: String) {
    SONY("Sony BRAVIA"), ANDROID("Android TV / Google TV"), SAMSUNG("Samsung"), LG("LG webOS"), PHILIPS("Philips JointSpace"), DLNA("DLNA playback")
}

data class SavedTv(
    val ip: String,
    val name: String = "Sony TV",
    val uuid: String? = null,
    val mac: String? = null,
    /** True only when the TV itself reported that Wake-on-LAN is enabled. */
    val wolEnabled: Boolean = false,
    val platform: Platform = Platform.SONY,
    val location: String? = null,
)

data class DiscoveredTv(
    val ip: String,
    val uuid: String? = null,
    val name: String? = null,

    val isSony: Boolean = true,
    val platform: Platform = Platform.SONY,
    val location: String? = null,
)

data class Volume(val level: Int, val max: Int, val muted: Boolean)
data class TvApp(val title: String, val uri: String)
data class SystemInfo(val model: String?, val mac: String?)

class TvException(val kind: Kind, message: String, cause: Throwable? = null) : Exception(message, cause) {
    enum class Kind { UNREACHABLE, AUTH, UNSUPPORTED, TV_OFF, REJECTED }
}
