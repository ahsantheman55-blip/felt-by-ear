# Felt by Ear for Android

Native Android edition of Felt by Ear, based on the version 7 web game. The web game in `index.html` is unchanged.

This app is spoken in British English, playable with TalkBack, and playable by voice. Action commands have no prefix. Substitute words from version 7 still work.

## Install

Download the debug APK from the GitHub release, or from the Actions artifact named `felt-by-ear-debug`. Allow install from unknown sources if Android asks.

## Play

1. Open Felt by Ear.
2. Choose Enable voice commands and allow the microphone.
3. Say `take a seat`, `start sit and go`, or `start multi table`.
4. On your turn say `fold`, `check`, `call`, `raise`, `all in`, or the substitute words: `one`, `ninety-nine`, `eleven`, `fifty-five`, `shove`, and the rest of the version 7 list.

Chips are spoken as strict necessities.

## New in the Android edition

- Intelligent haptics for advice, or an oscillating pulse on a close decision.
- Continuous pace slider: about 1 second between hands for super-fast play, 3 seconds for quick, 5 seconds leisurely. Tournaments and high-stakes hands add a little extra pause.
- Tournament size slider from two players sharing ten dollars, winner takes twenty, up to one hundred million strict necessities.
- `review` for training questions such as everyone's strict necessities. Hidden cards stay hidden during a live hand.
- `odds training` for equity, outs, and pot odds practice.
- `this hand is wrong` for a risk conversation, an emergency plan, and a no-more-risks commitment.
- Minimum timings: reading time follows the speech synthesizer, then only the calculation pause needed for the street, pot, and number of players.

## Build

```
cd android
./gradlew assembleDebug
```

The APK is `android/app/build/outputs/apk/debug/app-debug.apk`.
