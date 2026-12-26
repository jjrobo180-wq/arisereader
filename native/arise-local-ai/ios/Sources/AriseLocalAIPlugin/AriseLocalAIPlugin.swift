// Arise Intelligence on the iPhone itself: Apple's on-device language model (the Foundation Models framework, iOS 26 and
// later, on iPhones with Apple Intelligence turned on). Free, private (nothing leaves the phone) and offline.
// The web app decides what to ask (client/src/lib/localAi.ts, shared/lifeAssistant.ts) and falls back to the
// cloud AI whenever this says no.
//   status()                                   -> { available, reason }  reason: "device" | "off" | "downloading" | "os" | ""
//   respond({ instructions, prompt, maxTokens }) -> { text }               rejects when it can't answer
// Talking to Arise Intelligence (talk mode, Siri): speech to text and reading answers aloud, with Apple's own speech
// recognizer (on the iPhone itself when it can) and voices.
//   listen()        -> starts; "speech" events { text, final }, then "speechEnd" { error }   rejects: speech_denied, mic_denied
//   stopListening() -> stops; the last "speech" event comes with final: true
//   speak({ text }) -> resolves when it's done speaking (or stopped)
//   stopSpeaking()
import Foundation
import Capacitor
import Speech
import AVFoundation
import Photos
import UIKit
import Vision
import PDFKit
// Reading words in pictures for offline Ari (Dec 25, 2026): Apple's text recognition (the Vision framework), on the
// iPhone itself, with no internet. Photos, receipts and scanned PDF pages.
//   readText({ image (base64 or data URL) })        -> { text, lines }                 rejects when there's no picture
//   readPdfText({ pdf (base64), maxPages = 20 })    -> { text, pages }                 each page drawn and read
//   saveFile({ name, data (base64), photo }) -> { saved: "photos" | "shared" | "cancelled" }
//     A file made in the app (a design, a PDF, a spreadsheet): pictures go straight to Photos; other files open the
//     share sheet, where "Save to Files" keeps them. (A web page's download link does nothing in the iPhone app.)
#if canImport(FoundationModels)
import FoundationModels
#endif

@objc(AriseLocalAIPlugin)
public class AriseLocalAIPlugin: CAPPlugin, CAPBridgedPlugin, AVSpeechSynthesizerDelegate {
    public let identifier = "AriseLocalAIPlugin"
    public let jsName = "AriseLocalAI"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respond", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "listen", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopListening", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stopSpeaking", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "saveFile", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readText", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "readPdfText", returnType: CAPPluginReturnPromise)
    ]

    // MARK: Reading words in pictures (Vision, on the iPhone)

    /// The lines of text Apple's text recognition finds in a picture, top to bottom.
    private func recognizeLines(_ cg: CGImage) -> [String] {
        var lines: [String] = []
        let request = VNRecognizeTextRequest { req, _ in
            lines = (req.results as? [VNRecognizedTextObservation] ?? []).compactMap { $0.topCandidates(1).first?.string }
        }
        request.recognitionLevel = .accurate
        request.usesLanguageCorrection = true
        if #available(iOS 16.0, *) { request.automaticallyDetectsLanguage = true }
        try? VNImageRequestHandler(cgImage: cg, options: [:]).perform([request])
        return lines
    }

    private func base64Data(_ raw: String?) -> Data? {
        guard let raw = raw, !raw.isEmpty else { return nil }
        return Data(base64Encoded: raw.components(separatedBy: ",").last ?? raw, options: .ignoreUnknownCharacters)
    }

    @objc func readText(_ call: CAPPluginCall) {
        guard let data = base64Data(call.getString("image")), let image = UIImage(data: data) else { call.reject("No picture to read."); return }
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            // Photos from the camera carry their rotation separately: draw it upright first so the lines read right.
            let upright: UIImage
            if image.imageOrientation == .up { upright = image } else {
                let renderer = UIGraphicsImageRenderer(size: image.size)
                upright = renderer.image { _ in image.draw(in: CGRect(origin: .zero, size: image.size)) }
            }
            guard let cg = upright.cgImage else { call.reject("No picture to read."); return }
            let lines = self.recognizeLines(cg)
            call.resolve(["text": lines.joined(separator: "\n"), "lines": lines.count])
        }
    }

    @objc func readPdfText(_ call: CAPPluginCall) {
        guard let data = base64Data(call.getString("pdf")), let doc = PDFDocument(data: data) else { call.reject("No PDF to read."); return }
        let maxPages = max(1, min(call.getInt("maxPages") ?? 20, 60))
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            var pages: [String] = []
            for i in 0..<min(doc.pageCount, maxPages) {
                guard let page = doc.page(at: i) else { continue }
                let box = page.bounds(for: .mediaBox)
                let scale = min(2.0, 2000.0 / max(box.width, box.height, 1))
                let picture = page.thumbnail(of: CGSize(width: box.width * scale, height: box.height * scale), for: .mediaBox)
                guard let cg = picture.cgImage else { continue }
                pages.append(self.recognizeLines(cg).joined(separator: "\n"))
            }
            call.resolve(["text": pages.joined(separator: "\n\n"), "pages": pages.count])
        }
    }

    // MARK: Saving files

    @objc func saveFile(_ call: CAPPluginCall) {
        let name = (call.getString("name") ?? "file").replacingOccurrences(of: "/", with: "-")
        guard let b64 = call.getString("data"), let data = Data(base64Encoded: b64, options: .ignoreUnknownCharacters), !data.isEmpty else { call.reject("no_data"); return }
        if call.getBool("photo") ?? false, let image = UIImage(data: data) {
            PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
                guard status == .authorized || status == .limited else { DispatchQueue.main.async { self.shareFile(name: name, data: data, call: call) }; return }
                PHPhotoLibrary.shared().performChanges({ PHAssetChangeRequest.creationRequestForAsset(from: image) }) { ok, _ in
                    if ok { call.resolve(["saved": "photos"]) } else { DispatchQueue.main.async { self.shareFile(name: name, data: data, call: call) } }
                }
            }
            return
        }
        DispatchQueue.main.async { self.shareFile(name: name, data: data, call: call) }
    }

    private func shareFile(name: String, data: Data, call: CAPPluginCall) {
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(name)
        do { try data.write(to: url, options: .atomic) } catch { call.reject("write_failed"); return }
        guard let top = bridge?.viewController else { call.reject("no_screen"); return }
        let sheet = UIActivityViewController(activityItems: [url], applicationActivities: nil)
        if let pop = sheet.popoverPresentationController { pop.sourceView = top.view; pop.sourceRect = CGRect(x: top.view.bounds.midX, y: top.view.bounds.maxY - 40, width: 1, height: 1); pop.permittedArrowDirections = [] }
        sheet.completionWithItemsHandler = { _, done, _, _ in call.resolve(["saved": done ? "shared" : "cancelled"]) }
        var shown = top
        while let next = shown.presentedViewController { shown = next }
        shown.present(sheet, animated: true)
    }

    // MARK: Talking

    // A new engine for each time it listens, made only after the audio session allows recording: an engine whose
    // microphone was first touched while the app's sound was "ambient" has a 0 Hz input, and tapping it crashed the app.
    private var engine: AVAudioEngine?
    private var request: SFSpeechAudioBufferRecognitionRequest?
    private var task: SFSpeechRecognitionTask?
    private lazy var recognizer: SFSpeechRecognizer? = SFSpeechRecognizer(locale: Locale.current) ?? SFSpeechRecognizer(locale: Locale(identifier: "en-US"))
    private let synth = AVSpeechSynthesizer()
    private var speakCall: CAPPluginCall?

    @objc func listen(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { status in
            guard status == .authorized else { call.reject("speech_denied"); return }
            AVAudioSession.sharedInstance().requestRecordPermission { ok in
                guard ok else { call.reject("mic_denied"); return }
                DispatchQueue.main.async { self.startListening(call) }
            }
        }
    }

    private func startListening(_ call: CAPPluginCall) {
        stopAudio(cancel: true)
        if synth.isSpeaking { synth.stopSpeaking(at: .immediate) }
        guard let recognizer = recognizer, recognizer.isAvailable else { call.reject("speech_unavailable"); return }
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .default, options: [.duckOthers, .defaultToSpeaker, .allowBluetooth])
            try session.setActive(true, options: .notifyOthersOnDeactivation)
            let eng = AVAudioEngine()
            let input = eng.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else {
                restoreSession()
                call.reject("mic_unavailable")
                return
            }
            engine = eng
            let req = SFSpeechAudioBufferRecognitionRequest()
            req.shouldReportPartialResults = true
            if recognizer.supportsOnDeviceRecognition { req.requiresOnDeviceRecognition = true }
            if #available(iOS 16.0, *) { req.addsPunctuation = true }
            request = req
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in req.append(buffer) }
            eng.prepare()
            try eng.start()
            task = recognizer.recognitionTask(with: req) { [weak self] result, error in
                guard let self = self else { return }
                if let r = result { self.notifyListeners("speech", data: ["text": r.bestTranscription.formattedString, "final": r.isFinal]) }
                if error != nil || result?.isFinal == true {
                    let why = error.map { "\($0.localizedDescription)" } ?? ""
                    DispatchQueue.main.async {
                        self.stopAudio(cancel: false)
                        self.notifyListeners("speechEnd", data: ["error": why])
                    }
                }
            }
            call.resolve(["listening": true])
        } catch {
            stopAudio(cancel: true)
            call.reject("listen_failed: \(error.localizedDescription)")
        }
    }

    private func stopAudio(cancel: Bool) {
        if let eng = engine {
            if eng.isRunning { eng.stop() }
            eng.inputNode.removeTap(onBus: 0)
            engine = nil
        }
        request?.endAudio()
        if cancel { task?.cancel() }
        request = nil
        if cancel { task = nil }
        restoreSession()
    }

    /// Back to the app's usual sound (mixes with music and podcasts), unless it's still speaking.
    private func restoreSession() {
        guard !synth.isSpeaking, !(engine?.isRunning ?? false) else { return }
        let session = AVAudioSession.sharedInstance()
        try? session.setCategory(.ambient, mode: .default, options: [.mixWithOthers])
        try? session.setActive(false, options: .notifyOthersOnDeactivation)
    }

    @objc func stopListening(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            // Ending the audio (not cancelling) lets the recognizer send its final words.
            if let eng = self.engine {
                if eng.isRunning { eng.stop() }
                eng.inputNode.removeTap(onBus: 0)
            }
            self.request?.endAudio()
            call.resolve()
        }
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = (call.getString("text") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { call.resolve(); return }
        DispatchQueue.main.async {
            if self.synth.isSpeaking { self.synth.stopSpeaking(at: .immediate) }
            self.speakCall?.resolve(["stopped": true])
            self.speakCall = call
            let session = AVAudioSession.sharedInstance()
            try? session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
            try? session.setActive(true)
            let u = AVSpeechUtterance(string: String(text.prefix(4000)))
            u.voice = AVSpeechSynthesisVoice(language: AVSpeechSynthesisVoice.currentLanguageCode())
            u.rate = AVSpeechUtteranceDefaultSpeechRate
            self.synth.delegate = self
            self.synth.speak(u)
        }
    }

    @objc func stopSpeaking(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if self.synth.isSpeaking { self.synth.stopSpeaking(at: .immediate) }
            call.resolve()
        }
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didFinish utterance: AVSpeechUtterance) {
        speakCall?.resolve(["stopped": false]); speakCall = nil; restoreSession()
    }

    public func speechSynthesizer(_ synthesizer: AVSpeechSynthesizer, didCancel utterance: AVSpeechUtterance) {
        speakCall?.resolve(["stopped": true]); speakCall = nil; restoreSession()
    }

    @objc func status(_ call: CAPPluginCall) {
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            switch SystemLanguageModel.default.availability {
            case .available:
                call.resolve(["available": true, "reason": ""])
            case .unavailable(let why):
                var reason = "unavailable"
                switch why {
                case .deviceNotEligible: reason = "device"
                case .appleIntelligenceNotEnabled: reason = "off"
                case .modelNotReady: reason = "downloading"
                @unknown default: reason = "unavailable"
                }
                call.resolve(["available": false, "reason": reason])
            @unknown default:
                call.resolve(["available": false, "reason": "unavailable"])
            }
            return
        }
        #endif
        call.resolve(["available": false, "reason": "os"])
    }

    @objc func respond(_ call: CAPPluginCall) {
        let instructions = call.getString("instructions") ?? ""
        let prompt = call.getString("prompt") ?? ""
        let maxTokens = max(50, min(call.getInt("maxTokens") ?? 500, 1000))
        guard !prompt.isEmpty else { call.reject("empty"); return }
        #if canImport(FoundationModels)
        if #available(iOS 26.0, *) {
            guard case .available = SystemLanguageModel.default.availability else { call.reject("local_unavailable"); return }
            Task {
                do {
                    // A fresh session each time: the web app sends what's needed (the picture, the last turns).
                    let session = LanguageModelSession(instructions: instructions)
                    let options = GenerationOptions(temperature: 0.3, maximumResponseTokens: maxTokens)
                    let response = try await session.respond(to: prompt, options: options)
                    call.resolve(["text": response.content])
                } catch {
                    // Too long for the on-device model, a safety refusal, or anything else: the cloud AI answers.
                    call.reject("local_failed: \(error.localizedDescription)")
                }
            }
            return
        }
        #endif
        call.reject("local_unavailable")
    }
}
