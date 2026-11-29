// Arise AI on the iPhone itself: Apple's on-device language model (the Foundation Models framework, iOS 26 and
// later, on iPhones with Apple Intelligence turned on). Free, private (nothing leaves the phone) and offline.
// The web app decides what to ask (client/src/lib/localAi.ts, shared/lifeAssistant.ts) and falls back to the
// cloud AI whenever this says no.
//   status()                                   -> { available, reason }  reason: "device" | "off" | "downloading" | "os" | ""
//   respond({ instructions, prompt, maxTokens }) -> { text }               rejects when it can't answer
import Foundation
import Capacitor
#if canImport(FoundationModels)
import FoundationModels
#endif

@objc(AriseLocalAIPlugin)
public class AriseLocalAIPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AriseLocalAIPlugin"
    public let jsName = "AriseLocalAI"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respond", returnType: CAPPluginReturnPromise)
    ]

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
