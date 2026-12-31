package com.homeremote.bravia

import com.homeremote.bravia.tv.TvKey.*
import com.homeremote.bravia.tv.YouTubeGrid
import org.junit.Assert.*
import org.junit.Test

class GridTest {
    @Test fun simulateTv() {
        val rows = listOf("ABCDEFG", "HIJKLMN", "OPQRSTU", "VWXYZ-'")
        for (query in listOf("tamil songs", "A", "cool songs", "AZAZ", "abc def ghi", "A-Z's", rows.joinToString(" "))) {
            var x = 0
            var y = 0
            val typed = StringBuilder()
            for (key in YouTubeGrid.plan(query)) {
                when (key) {
                    UP -> { if (y == 4) x = 1; y-- }
                    DOWN -> { y++; if (y == 4) { assertEquals(1,x); x = 0 } }
                    LEFT -> x--
                    RIGHT -> x++
                    OK -> if (y == 4) {
                        assertEquals(0,x)
                        typed.append(' ')
                    } else typed.append(rows[y][x])
                    else -> fail("Unexpected command")
                }
                assertTrue(y in 0..4 && x in 0..(if (y == 4) 2 else 6))
            }
            assertEquals(query.uppercase(),typed.toString())
            assertEquals(4,y)
            assertEquals(2,x)
        }
    }

    @Test fun rejectUnknownLayoutBeforeSending() {
        for (query in listOf("   ", "test123", "தமிழ்", "a!")) {
            assertTrue(runCatching { YouTubeGrid.plan(query) }.isFailure)
        }
    }
}
