# Voice input: the private routes, and the one we built

Darren asked to speak to the wall tablet and chose privacy over convenience. That rules out the browser's own speech recognition (Chrome streams the audio to Google, and it does not work inside Fully Kiosk Browser anyway) and every cloud speech-to-text API. Two routes keep the audio under his control.

## (a) On-device: Whisper running in the browser — **built**

[transformers.js](https://huggingface.co/docs/transformers.js) runs OpenAI's Whisper as ONNX inside the page, on the tablet's own CPU via WebAssembly.

- **Privacy**: complete. The recording is decoded, resampled and transcribed in the page; no byte of audio leaves the tablet. The only network traffic is a one-time download of the model weights (public files from huggingface.co) and the library (jsdelivr CDN), both cached in the browser afterwards, so later use works with the wifi off.
- **Needs**: nothing extra at home. Works with the laptop off, which is why the hub is served from GitHub Pages in the first place.
- **Cost**: speed and accuracy on a cheap tablet. `whisper-tiny.en` quantised is about 41 MB and single-threaded in WebAssembly (GitHub Pages does not send the cross-origin-isolation headers that WebAssembly threads need, and Android WebView has no usable WebGPU on a Rockchip chip). Expect a few seconds of "thinking" for a short phrase on the ApoloSign; a laptop does it in well under a second. Tiny mishears names and quiet speech more than bigger models; `whisper-base.en` (about 77 MB, roughly twice as slow) is offered in Settings for a better trade.
- **First use**: downloads the model (one minute on home wifi) and asks for microphone permission once.

## (b) A speech-to-text server on an always-on box on the LAN — **supported as an option, not built as a server**

whisper.cpp or faster-whisper behind a small HTTP endpoint on a Raspberry Pi, NAS or desktop.

- **Privacy**: audio crosses the home network to a machine Darren owns, then stops. Private, but one more thing to keep running and patched.
- **Speed**: a desktop CPU or a Pi 5 with the `small` model beats the tablet by an order of magnitude, with better accuracy.
- **Blocker, mixed content**: the hub is HTTPS (GitHub Pages) and a LAN endpoint is plain `http://`, which Chrome blocks as mixed content. Ways around it: serve the hub itself from that same LAN box over plain http (then the laptop-off requirement moves to that box), give the box a local HTTPS certificate the tablet trusts (fiddly on Android), or allow mixed content in Fully Kiosk Browser (Settings → Advanced Web Settings → *Allow Mixed Content*; a one-tap setting, and the tablet is the only client that needs it).
- **Needs**: an always-on machine. There is none today, which is the deciding factor.

## Decision

Route (a), with a hook for (b). On-device needs no new hardware and matches the "works when the laptop is off" rule the hub already lives by. Its weakness is speed on the Rockchip CPU, which cannot be known until it is tried, so the hub also accepts a **Transcription server URL** in Settings → Voice. When one is set, the recording is POSTed there instead of being transcribed in the page, and the on-device model is skipped. That turns route (b) into a configuration change rather than another development session.

The server contract is deliberately tiny so any tool can satisfy it: `POST <url>` with the raw audio as the body (`Content-Type: audio/webm` or whatever the tablet's recorder produced), reply `200` with JSON `{ "text": "..." }`. A faster-whisper endpoint that meets it is about fifteen lines of Python:

```python
# pip install faster-whisper flask
from flask import Flask, request, jsonify
from faster_whisper import WhisperModel
import tempfile
app = Flask(__name__)
model = WhisperModel("small.en", compute_type="int8")

@app.post("/transcribe")
def transcribe():
    with tempfile.NamedTemporaryFile(suffix=".webm") as f:
        f.write(request.get_data()); f.flush()
        segments, _ = model.transcribe(f.name, language="en")
        return jsonify({"text": " ".join(s.text.strip() for s in segments)})

app.run(host="0.0.0.0", port=8790)
```

Remember the mixed-content step in Fully Kiosk before pointing the hub at `http://<box>:8790/transcribe`.

## What the hub does with the words

The microphone button sits in the top bar next to "Catch a thought". Tap to record, tap again (or wait, it stops itself at 20 seconds) to finish.

1. **Dictation**: if a text field was focused when the mic was tapped (any form in a modal, or the capture box), the words are typed into it at the caret. Nothing else happens.
2. **Otherwise a small command parser** (`parseVoiceCommand` in `logic.js`, unit-tested) reads the sentence and proposes an action in a confirmation sheet with the transcript editable, so a misheard word is a quick fix rather than a wrong entry:
   - "add milk to the grocery list", "groceries: eggs and butter" → grocery items (split on "and" / commas)
   - "note …" / "remember …" → a sticky note
   - "plan dentist tomorrow at 3", "remind me to call Mum on Friday", "schedule …" → a plan item with the day and time filled in
   - anything else → the inbox, like a caught thought

Everything is saved under the existing `homehub.v1` key; the only new state is `settings.voice` (`model`, `serverUrl`).

## Honest unknowns

- Real speed on the ApoloSign is unmeasured. If tiny.en takes more than about ten seconds, switch on route (b) rather than waiting on it.
- Android WebView must allow `getUserMedia` inside Fully Kiosk: *Web Content Settings → Enable Microphone Access* plus Android's own microphone permission for the Fully app. See the README for the tablet steps.
- The first model download is from huggingface.co; if that host is ever blocked at home, the model can be self-hosted by setting `env.remoteHost` in `app.js`.
