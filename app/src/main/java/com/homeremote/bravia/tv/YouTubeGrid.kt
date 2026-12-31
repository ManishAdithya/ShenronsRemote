package com.homeremote.bravia.tv

import com.homeremote.bravia.tv.TvKey.*

/** English YouTube TV layout shown on the W900B. Start with A focused.
 * Cross the wide SPACE key through its centre (W). Never select CLEAR or submit.
 */
object YouTubeGrid {
    val required = listOf(UP, DOWN, LEFT, RIGHT, OK)
    private const val letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ-'"

    fun plan(text: String): List<TvKey> {
        require(text.isNotBlank() && text.all { it.uppercaseChar() in letters || it == ' ' })
        return buildList {
            var row = 0
            var col = 0
            fun move(index: Int) {
                val y = index / 7
                val x = index % 7
                while (row < y) { add(DOWN); row++ }
                while (row > y) { add(UP); row-- }
                while (col < x) { add(RIGHT); col++ }
                while (col > x) { add(LEFT); col-- }
            }
            for (letter in text) {
                if (letter == ' ') {
                    move(letters.indexOf('W'))
                    add(DOWN)
                    add(OK)
                    add(UP)
                } else {
                    move(letters.indexOf(letter.uppercaseChar()))
                    add(OK)
                }
            }
            // Leave Search highlighted for the user to check the text and press OK.
            move(letters.indexOf('W'))
            add(DOWN)
            add(RIGHT)
            add(RIGHT)
        }
    }
}
