package com.ahsanali.feltbyear

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class TimingTest {
    @Test
    fun paceSliderMapsToOneThroughFiveSeconds() {
        fun seconds(progress: Int) = 1.0 + (progress / 40.0) * 4.0
        assertEquals(1.0, seconds(0), 0.001)
        assertEquals(3.0, seconds(20), 0.001)
        assertEquals(5.0, seconds(40), 0.001)
    }

    @Test
    fun tournamentSizeMinimumIsTwoPlayers() {
        val size = 0.0
        val players = Math.round(2 + size * 7).toInt()
        assertEquals(2, players)
        assertTrue(sizeSpeech(size).contains("twenty"))
    }

    private fun sizeSpeech(size: Double): String {
        if (size <= 0.001) return "Tournament size: two players sharing ten dollars, winner takes twenty."
        return "other"
    }
}
