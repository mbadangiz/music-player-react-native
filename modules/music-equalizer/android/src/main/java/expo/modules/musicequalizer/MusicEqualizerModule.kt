package expo.modules.musicequalizer

import android.media.audiofx.Equalizer
import android.os.Handler
import android.os.Looper
import android.util.Log
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef
import java.lang.ref.WeakReference
import java.lang.reflect.Method
import java.lang.reflect.Modifier
import kotlin.math.ln
import kotlin.math.roundToInt

class MusicEqualizerModule : Module() {
  private val mainHandler = Handler(Looper.getMainLooper())
  private var equalizer: Equalizer? = null
  private var attachedSessionId: Int = 0
  private var lastPlaylistRef: WeakReference<SharedRef<*>>? = null
  private var lastEnabled: Boolean = false
  private var lastBands: List<Double> = listOf(0.0, 0.0, 0.0, 0.0, 0.0)
  private var retryRunnable: Runnable? = null

  // Center frequencies in milliHertz matching UI bands: 60Hz, 230Hz, 910Hz, 3.6kHz, 14kHz
  private val targetFreqsMhz = doubleArrayOf(
    60_000.0,
    230_000.0,
    910_000.0,
    3_600_000.0,
    14_000_000.0
  )

  override fun definition() = ModuleDefinition {
    Name("MusicEqualizer")

    AsyncFunction("applyToPlaylist") { playlistRef: SharedRef<*>, enabled: Boolean, bands: List<Double>, promise: Promise ->
      runOnMainThread {
        lastPlaylistRef = WeakReference(playlistRef)
        lastEnabled = enabled
        lastBands = bands
        val applied = applyCurrentSettings(attempt = 0)
        promise.resolve(applied)
      }
    }

    Function("release") {
      runOnMainThread {
        cancelRetry()
        releaseEqualizer()
        lastPlaylistRef = null
      }
    }

    OnDestroy {
      runOnMainThread {
        cancelRetry()
        releaseEqualizer()
        lastPlaylistRef = null
      }
    }
  }

  private fun runOnMainThread(block: () -> Unit) {
    if (Looper.myLooper() == Looper.getMainLooper()) {
      block()
    } else {
      mainHandler.post(block)
    }
  }

  private fun cancelRetry() {
    retryRunnable?.let { mainHandler.removeCallbacks(it) }
    retryRunnable = null
  }

  private fun scheduleRetry(attempt: Int) {
    cancelRetry()
    val runnable = Runnable {
      retryRunnable = null
      applyCurrentSettings(attempt)
    }
    retryRunnable = runnable
    mainHandler.postDelayed(runnable, RETRY_DELAY_MS)
  }

  private fun applyCurrentSettings(attempt: Int): Boolean {
    cancelRetry()

    if (!lastEnabled && equalizer == null) {
      return true
    }

    val playlistRef = lastPlaylistRef?.get() ?: return false
    val sessionId = getAudioSessionId(playlistRef.ref)

    if (sessionId <= 0) {
      if (lastEnabled && attempt < MAX_RETRY_ATTEMPTS) {
        scheduleRetry(attempt + 1)
      }
      return false
    }

    return try {
      if (equalizer == null || attachedSessionId != sessionId) {
        releaseEqualizer()
        equalizer = Equalizer(0, sessionId)
        attachedSessionId = sessionId
      }

      val eq = equalizer ?: return false
      val numBands = eq.numberOfBands.toInt()
      val levelRange = eq.bandLevelRange
      val minLevel = levelRange[0].toInt()
      val maxLevel = levelRange[1].toInt()

      for (bandIndex in 0 until numBands) {
        val levelMb = if (lastEnabled) {
          val centerFreqMhz = eq.getCenterFreq(bandIndex.toShort()).toDouble()
          val gainDb = interpolateGainDb(centerFreqMhz, lastBands)
          (gainDb * 100.0).roundToInt().coerceIn(minLevel, maxLevel)
        } else {
          0
        }
        eq.setBandLevel(bandIndex.toShort(), levelMb.toShort())
      }

      eq.enabled = lastEnabled
      true
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to apply equalizer settings for session=$sessionId", e)
      releaseEqualizer()
      false
    }
  }

  private fun interpolateGainDb(centerFreqMhz: Double, bands: List<Double>): Double {
    if (bands.isEmpty()) return 0.0
    if (bands.size == 1 || centerFreqMhz <= targetFreqsMhz.first()) {
      return bands.first()
    }
    val lastIdx = minOf(bands.size, targetFreqsMhz.size) - 1
    if (centerFreqMhz >= targetFreqsMhz[lastIdx]) {
      return bands[lastIdx]
    }

    for (i in 0 until lastIdx) {
      val f0 = targetFreqsMhz[i]
      val f1 = targetFreqsMhz[i + 1]
      if (centerFreqMhz in f0..f1) {
        val ratio = (ln(centerFreqMhz) - ln(f0)) / (ln(f1) - ln(f0))
        return bands[i] + ratio * (bands[i + 1] - bands[i])
      }
    }
    return 0.0
  }

  private fun getAudioSessionId(player: Any?): Int {
    if (player == null) return 0
    return try {
      val method = findPublicMethod(player.javaClass, "getAudioSessionId") ?: return 0
      (method.invoke(player) as? Int) ?: 0
    } catch (e: Throwable) {
      Log.w(TAG, "Failed to read audioSessionId", e)
      0
    }
  }

  private fun findPublicMethod(clazz: Class<*>, name: String): Method? {
    var current: Class<*>? = clazz
    while (current != null) {
      for (iface in current.interfaces) {
        try {
          return iface.getMethod(name)
        } catch (_: NoSuchMethodException) {
        }
      }
      if (Modifier.isPublic(current.modifiers)) {
        try {
          return current.getMethod(name)
        } catch (_: NoSuchMethodException) {
        }
      }
      current = current.superclass
    }
    return try {
      clazz.getMethod(name).apply { isAccessible = true }
    } catch (_: NoSuchMethodException) {
      null
    }
  }

  private fun releaseEqualizer() {
    try {
      equalizer?.enabled = false
      equalizer?.release()
    } catch (_: Throwable) {
    } finally {
      equalizer = null
      attachedSessionId = 0
    }
  }

  companion object {
    private const val TAG = "MusicEqualizer"
    private const val RETRY_DELAY_MS = 200L
    private const val MAX_RETRY_ATTEMPTS = 8
  }
}
