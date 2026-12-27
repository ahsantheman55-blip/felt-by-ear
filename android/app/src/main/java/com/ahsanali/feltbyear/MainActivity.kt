package com.ahsanali.feltbyear

import android.Manifest
import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.media.SoundPool
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.SeekBar
import android.widget.Spinner
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

class MainActivity : AppCompatActivity(), TextToSpeech.OnInitListener {
    private lateinit var engine: WebView
    private lateinit var status: TextView
    private lateinit var setupPane: LinearLayout
    private lateinit var gamePane: LinearLayout
    private lateinit var listenBtn: Button
    private val handler = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var speaking = false
    private var afterSpeech: (() -> Unit)? = null
    private var recognizer: SpeechRecognizer? = null
    private var listening = false
    private var wantListen = false
    private var soundPool: SoundPool? = null
    private val sounds = mutableMapOf<String, Int>()
    private var crowd: MediaPlayer? = null
    private var engineReady = false
    private var pendingJs = mutableListOf<String>()
    private var lastState = JSONObject()
    private var loopToken = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        status = findViewById(R.id.status)
        setupPane = findViewById(R.id.setup)
        gamePane = findViewById(R.id.game)
        listenBtn = findViewById(R.id.listen)
        engine = findViewById(R.id.engine)
        tts = TextToSpeech(this, this)
        setupSounds()
        setupSpinners()
        setupSliders()
        setupButtons()
        setupEngine()
        restoreStore()
    }

    override fun onInit(statusCode: Int) {
        ttsReady = statusCode == TextToSpeech.SUCCESS
        tts?.language = Locale.UK
        tts?.setSpeechRate(0.95f)
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) { speaking = true }
            override fun onDone(utteranceId: String?) {
                speaking = false
                handler.post {
                    val next = afterSpeech
                    afterSpeech = null
                    next?.invoke()
                    if (wantListen && !speaking) startListen()
                }
            }
            override fun onError(utteranceId: String?) {
                speaking = false
                handler.post {
                    val next = afterSpeech
                    afterSpeech = null
                    next?.invoke()
                }
            }
        })
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupEngine() {
        engine.settings.javaScriptEnabled = true
        engine.settings.allowFileAccess = true
        engine.settings.domStorageEnabled = true
        engine.addJavascriptInterface(Bridge(), "AndroidBridge")
        engine.webViewClient = object : android.webkit.WebViewClient() {
            override fun onPageFinished(view: WebView?, url: String?) {
                engineReady = true
                val dump = getSharedPreferences("felt", MODE_PRIVATE).getString("store", "{}") ?: "{}"
                callEngine(JSONObject().put("op", "persist-load").put("store", dump)) { }
                callEngine(JSONObject().put("op", "boot")) { handleResult(it, continueLoop = false) }
                pendingJs.toList().forEach { raw ->
                    pendingJs.remove(raw)
                    evaluate(raw)
                }
            }
        }
        engine.loadUrl("file:///android_asset/engine.html")
    }

    inner class Bridge {
        @JavascriptInterface
        fun log(message: String) { }
    }

    private fun setupSpinners() {
        findViewById<Spinner>(R.id.variant).adapter = ArrayAdapter(
            this, android.R.layout.simple_spinner_dropdown_item,
            listOf("No-limit Texas Hold'em", "Fixed-limit Texas Hold'em", "Five-card draw")
        )
        findViewById<Spinner>(R.id.level).adapter = ArrayAdapter(
            this, android.R.layout.simple_spinner_dropdown_item,
            listOf("Easy", "Normal", "Hard")
        )
        findViewById<Spinner>(R.id.level).setSelection(1)
        findViewById<Spinner>(R.id.format).adapter = ArrayAdapter(
            this, android.R.layout.simple_spinner_dropdown_item,
            listOf("Standard table", "Sit-and-go", "Multi-table event")
        )
    }

    private fun setupSliders() {
        val size = findViewById<SeekBar>(R.id.sizeSlider)
        val pace = findViewById<SeekBar>(R.id.paceSlider)
        size.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                val secondsLabel = sizeSpeech(progress / 100.0)
                findViewById<TextView>(R.id.sizeLabel).text = secondsLabel
                size.contentDescription = secondsLabel
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                pushSetup()
            }
        })
        pace.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                val seconds = 1.0 + (progress / 40.0) * 4.0
                val label = "Hand gap ${"%.1f".format(Locale.UK, seconds)} seconds"
                findViewById<TextView>(R.id.paceLabel).text = label
                pace.contentDescription = label
            }
            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) { pushSetup() }
        })
        size.progress = 15
        pace.progress = 20
    }

    private fun sizeSpeech(size: Double): String {
        if (size <= 0.001) return "Tournament size: two players sharing ten dollars, winner takes twenty."
        if (size >= 0.999) return "Tournament size: one hundred million strict necessities."
        val players = Math.round(2 + size * 998).toInt()
        return "Tournament size: $players players."
    }

    private fun setupButtons() {
        listenBtn.setOnClickListener { toggleListen() }
        findViewById<Button>(R.id.start).setOnClickListener {
            pushSetup {
                callEngine(JSONObject().put("op", "ui").put("control", "start")) { handleResult(it, true) }
            }
        }
        findViewById<Button>(R.id.resume).setOnClickListener {
            callEngine(JSONObject().put("op", "voice").put("transcripts", JSONArray().put("resume game"))) { handleResult(it, true) }
        }
        findViewById<Button>(R.id.training).setOnClickListener {
            callEngine(JSONObject().put("op", "voice").put("transcripts", JSONArray().put("odds training"))) { handleResult(it, false) }
        }
        findViewById<Button>(R.id.match).setOnClickListener { ui("match") }
        findViewById<Button>(R.id.fold).setOnClickListener { ui("fold") }
        findViewById<Button>(R.id.raise).setOnClickListener { ui("raise-min") }
        findViewById<Button>(R.id.allin).setOnClickListener { ui("all-in") }
        findViewById<Button>(R.id.hand).setOnClickListener { info("hand") }
        findViewById<Button>(R.id.odds).setOnClickListener { info("odds") }
        findViewById<Button>(R.id.advice).setOnClickListener {
            callEngine(JSONObject().put("op", "voice").put("transcripts", JSONArray().put("tips"))) { handleResult(it, false) }
        }
        findViewById<Button>(R.id.review).setOnClickListener { ui("review") }
        findViewById<Button>(R.id.risk).setOnClickListener { ui("risk") }
        findViewById<Button>(R.id.repeat).setOnClickListener { ui("repeat") }
        findViewById<Button>(R.id.next).setOnClickListener {
            callEngine(JSONObject().put("op", "next-hand")) { handleResult(it, true) }
        }
        findViewById<Button>(R.id.save).setOnClickListener {
            callEngine(JSONObject().put("op", "voice").put("transcripts", JSONArray().put("save and quit"))) { handleResult(it, false) }
        }
    }

    private fun ui(control: String) {
        callEngine(JSONObject().put("op", "ui").put("control", control)) { handleResult(it, true) }
    }

    private fun info(kind: String) {
        callEngine(JSONObject().put("op", "ui").put("control", "info").put("kind", kind)) { handleResult(it, false) }
    }

    private fun pushSetup(done: (() -> Unit)? = null) {
        val variant = when (findViewById<Spinner>(R.id.variant).selectedItemPosition) {
            1 -> "fl"; 2 -> "draw"; else -> "nl"
        }
        val level = when (findViewById<Spinner>(R.id.level).selectedItemPosition) {
            0 -> "Easy"; 2 -> "Hard"; else -> "Normal"
        }
        val format = when (findViewById<Spinner>(R.id.format).selectedItemPosition) {
            1 -> "sng"; 2 -> "mtt"; else -> "standard"
        }
        val size = findViewById<SeekBar>(R.id.sizeSlider).progress / 100.0
        val pace = 1.0 + (findViewById<SeekBar>(R.id.paceSlider).progress / 40.0) * 4.0
        val setup = JSONObject()
            .put("variant", variant)
            .put("level", level)
            .put("format", format)
            .put("tournamentSize", size)
            .put("paceSeconds", pace)
        callEngine(JSONObject().put("op", "setup").put("setup", setup)) {
            if (done != null) done() else handleResult(it, false)
        }
    }

    private fun callEngine(payload: JSONObject, callback: (JSONObject) -> Unit) {
        val js = "FeltAndroid.command(${JSONObject.quote(payload.toString())})"
        if (!engineReady) {
            pendingJs.add(js)
            return
        }
        engine.evaluateJavascript(js) { raw ->
            val text = unwrapJs(raw)
            val obj = try { JSONObject(text) } catch (_: Exception) {
                JSONObject().put("ok", false).put("speech", "The table did not answer.")
            }
            handler.post { callback(obj) }
        }
    }

    private fun evaluate(js: String) {
        engine.evaluateJavascript(js) { }
    }

    private fun unwrapJs(raw: String?): String {
        if (raw == null || raw == "null") return "{}"
        var text: String = raw
        if (text.startsWith("\"") && text.endsWith("\"")) {
            text = JSONObject("{\"v\":$text}").getString("v")
        }
        return text
    }

    private fun handleResult(result: JSONObject, continueLoop: Boolean) {
        persistStore()
        val speech = result.optString("speech")
        val cue = result.optString("cue")
        if (cue.isNotBlank() && cue != "null") playCue(cue)
        if (result.optBoolean("unrecognised")) playCue("soft")
        result.optJSONObject("haptic")?.let { vibrate(it.optString("pattern")) }
        lastState = result.optJSONObject("state") ?: lastState
        renderState(lastState)
        val wait = result.optString("wait", "none")
        val timings = result.optJSONObject("timings")
        speak(speech) {
            if (!continueLoop) return@speak
            when (wait) {
                "human" -> { }
                "bot", "street" -> {
                    val delay = (timings?.optLong("handover") ?: 250L) +  (if (wait == "street") timings?.optLong("ms") ?: 800L else 0L)
                    scheduleStep(delay)
                }
                "next-hand" -> {
                    val gap = timings?.optLong("dealGap") ?: 3000L
                    val token = ++loopToken
                    handler.postDelayed({
                        if (token != loopToken) return@postDelayed
                        callEngine(JSONObject().put("op", "next-hand")) { handleResult(it, true) }
                    }, gap)
                }
            }
            if (wait == "human") {
                val calc = timings?.optLong("ms") ?: 0L
                if (calc > 0) {
                    // calculation time is available; the player may act during it
                }
            }
        }
        if (speech.isNotBlank()) status.text = speech
    }

    private fun scheduleStep(delay: Long) {
        val token = ++loopToken
        handler.postDelayed({
            if (token != loopToken) return@postDelayed
            callEngine(JSONObject().put("op", "step")) { handleResult(it, true) }
        }, delay.coerceAtLeast(80L))
    }

    private fun renderState(state: JSONObject) {
        val inGame = state.optBoolean("inGame")
        setupPane.visibility = if (inGame) View.GONE else View.VISIBLE
        gamePane.visibility = if (inGame) View.VISIBLE else View.GONE
        val yourTurn = state.optBoolean("yourTurn")
        findViewById<Button>(R.id.match).isEnabled = yourTurn
        findViewById<Button>(R.id.fold).isEnabled = yourTurn
        findViewById<Button>(R.id.raise).isEnabled = yourTurn && state.optBoolean("canRaise")
        findViewById<Button>(R.id.allin).isEnabled = yourTurn
        val call = state.optInt("call")
        findViewById<Button>(R.id.match).text = if (call > 0) "Call $call strict necessities" else "Check"
        findViewById<Button>(R.id.next).visibility = if (state.optBoolean("done") && state.optBoolean("canContinue")) View.VISIBLE else View.GONE
        if (state.optBoolean("hapticsOn") && yourTurn) {
            // haptic already applied from result
        }
        updateCrowd(state.optJSONObject("setup")?.optDouble("crowdLevel") ?: 0.4)
    }

    private fun speak(message: String, done: () -> Unit) {
        if (message.isBlank()) {
            done()
            return
        }
        afterSpeech = done
        if (!ttsReady) {
            handler.postDelayed({
                afterSpeech = null
                done()
            }, 400)
            return
        }
        tts?.speak(message, TextToSpeech.QUEUE_FLUSH, null, UUID.randomUUID().toString())
    }

    private fun toggleListen() {
        if (wantListen) {
            wantListen = false
            stopListen()
            listenBtn.setText(R.string.enable_voice)
            speak("Voice commands off.") {}
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.RECORD_AUDIO), 7)
            return
        }
        wantListen = true
        listenBtn.setText(R.string.stop_voice)
        speak("Voice commands on. Say take a seat, or voice help.") {}
        startListen()
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 7 && grantResults.isNotEmpty() && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
            toggleListen()
        } else if (requestCode == 7) {
            speak("Microphone permission is needed for voice commands. You can still use the buttons.", {})
        }
    }

    private fun startListen() {
        if (!wantListen || speaking || listening) return
        if (!SpeechRecognizer.isRecognitionAvailable(this)) return
        if (recognizer == null) {
            recognizer = SpeechRecognizer.createSpeechRecognizer(this)
            recognizer?.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) { listening = true }
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() { listening = false }
                override fun onError(error: Int) {
                    listening = false
                    if (wantListen && !speaking) handler.postDelayed({ startListen() }, 350)
                }
                override fun onResults(results: Bundle?) {
                    listening = false
                    val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) ?: arrayListOf()
                    if (list.isNotEmpty()) {
                        val arr = JSONArray()
                        list.take(8).forEach { arr.put(it) }
                        callEngine(JSONObject().put("op", "voice").put("transcripts", arr)) { handleResult(it, true) }
                    }
                    if (wantListen && !speaking) handler.postDelayed({ startListen() }, 250)
                }
                override fun onPartialResults(partialResults: Bundle?) {}
                override fun onEvent(eventType: Int, params: Bundle?) {}
            })
        }
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-GB")
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 8)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, false)
        }
        try { recognizer?.startListening(intent) } catch (_: Exception) { listening = false }
    }

    private fun stopListen() {
        listening = false
        try { recognizer?.stopListening() } catch (_: Exception) {}
        try { recognizer?.cancel() } catch (_: Exception) {}
    }

    private fun setupSounds() {
        val attrs = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        soundPool = SoundPool.Builder().setMaxStreams(4).setAudioAttributes(attrs).build()
        sounds["shuffle"] = soundPool!!.load(this, R.raw.shuffle, 1)
        sounds["deal"] = soundPool!!.load(this, R.raw.deal, 1)
        sounds["fold"] = soundPool!!.load(this, R.raw.fold, 1)
        sounds["chips"] = soundPool!!.load(this, R.raw.chips, 1)
        sounds["raise"] = soundPool!!.load(this, R.raw.raise, 1)
        sounds["turn"] = soundPool!!.load(this, R.raw.turn, 1)
        sounds["soft"] = soundPool!!.load(this, R.raw.soft, 1)
        sounds["cheer"] = sounds["chips"] ?: 0
    }

    private fun playCue(kind: String) {
        val id = sounds[kind] ?: sounds["chips"] ?: return
        soundPool?.play(id, 0.7f, 0.7f, 1, 0, 1f)
    }

    private fun updateCrowd(level: Double) {
        if (level <= 0.01) {
            crowd?.pause()
            return
        }
        if (crowd == null) {
            crowd = MediaPlayer.create(this, R.raw.crowd_room)
            crowd?.isLooping = true
        }
        crowd?.setVolume((level * 0.55).toFloat(), (level * 0.55).toFloat())
        if (crowd?.isPlaying != true) crowd?.start()
    }

    private fun vibrate(pattern: String) {
        val vibrator = if (android.os.Build.VERSION.SDK_INT >= 31) {
            getSystemService(VibratorManager::class.java).defaultVibrator
        } else {
            @Suppress("DEPRECATION") getSystemService(VIBRATOR_SERVICE) as Vibrator
        }
        val effect = when (pattern) {
            "fold" -> VibrationEffect.createOneShot(40, 80)
            "check" -> VibrationEffect.createOneShot(30, 60)
            "call" -> VibrationEffect.createWaveform(longArrayOf(0, 40, 50, 40), -1)
            "raise" -> VibrationEffect.createWaveform(longArrayOf(0, 30, 40, 50, 40, 80), -1)
            "oscillate" -> VibrationEffect.createWaveform(longArrayOf(0, 35, 35, 35, 35, 35, 35, 35), -1)
            "settle" -> VibrationEffect.createOneShot(90, 120)
            else -> return
        }
        vibrator.vibrate(effect)
    }

    private fun persistStore() {
        callEngine(JSONObject().put("op", "persist-dump")) { obj ->
            val store = obj.optString("store")
            if (store.isNotBlank()) getSharedPreferences("felt", MODE_PRIVATE).edit().putString("store", store).apply()
        }
    }

    private fun restoreStore() { }

    override fun onDestroy() {
        loopToken++
        wantListen = false
        stopListen()
        recognizer?.destroy()
        tts?.shutdown()
        crowd?.release()
        soundPool?.release()
        super.onDestroy()
    }
}
