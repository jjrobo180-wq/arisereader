// The watch side of an Arise app's Apple Watch app. The iPhone app (native/arise-watch) sends one small
// JSON object with what to show; it's kept on the watch so the app opens instantly, even away from the
// phone. What's done on the watch goes back as actions (queued by the system until the phone is near),
// and is applied to the watch's copy at once so the screen doesn't wait for the phone.
import Foundation
import WatchConnectivity
import SwiftUI

@MainActor
final class AriseWatchLink: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = AriseWatchLink()
    @Published private(set) var payload: [String: Any] = [:]
    @Published private(set) var updated: Date?
    @Published private(set) var phoneNear = false
    /** Files on their way to the phone (a recorded meeting), by file name. Kept until the phone has them. */
    @Published private(set) var sending: [String] = []
    private let key = "arise.watch.payload"
    /** What to keep from a copy the iPhone sends, or nil to keep what's shown. Todo Super App sets it (Dec 13, 2026):
     *  the iPhone answers with the last copy it made, which can be hours older than the watch's own copy from the
     *  account, and taking it put back to-dos that had just been checked off on the watch. Other apps take it as is. */
    var fromPhone: (@MainActor ([String: Any]) -> [String: Any]?)?

    override init() {
        super.init()
        if let data = UserDefaults.standard.data(forKey: key) { load(data, at: UserDefaults.standard.object(forKey: key + ".at") as? Date) }
    }

    func start() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    /** Asks the phone for the newest copy (when it's near). */
    func refresh() {
        let s = WCSession.default
        guard s.activationState == .activated, s.isReachable else { return }
        s.sendMessage(["wantPayload": true], replyHandler: { reply in
            if let data = reply["payload"] as? Data { Task { @MainActor in self.store(data) } }
        }, errorHandler: nil)
    }

    /** Something done on the watch, for the phone app to apply: ["type": "toggle", "id": "..."] and so on. */
    func send(_ action: [String: Any], change: (inout [String: Any]) -> Void = { _ in }) {
        var a = action
        a["at"] = Date().timeIntervalSince1970 * 1000
        var p = payload
        change(&p)
        payload = p
        if let data = try? JSONSerialization.data(withJSONObject: p) { UserDefaults.standard.set(data, forKey: key) }
        guard WCSession.isSupported() else { return }
        let s = WCSession.default
        if s.isReachable {
            s.sendMessage(["action": a], replyHandler: nil) { _ in s.transferUserInfo(["action": a]) }
        } else {
            s.transferUserInfo(["action": a])
        }
    }

    /** Sends a file to the phone app (it arrives even if the phone is away now, once it's near again),
     *  with `info` (["type": "recording", ...]) for the app. The file is deleted here once the phone has it. */
    func sendFile(_ url: URL, info: [String: Any]) {
        guard WCSession.isSupported() else { return }
        var meta = info
        meta["at"] = meta["at"] ?? Date().timeIntervalSince1970 * 1000
        meta["file"] = url.lastPathComponent
        WCSession.default.transferFile(url, metadata: meta)
        if !sending.contains(url.lastPathComponent) { sending.append(url.lastPathComponent) }
    }
    /** Files still waiting to go (after the app was closed, the system keeps sending them). */
    func refreshSending() {
        guard WCSession.isSupported() else { return }
        sending = WCSession.default.outstandingFileTransfers.map { $0.file.fileURL.lastPathComponent }
    }

    /** Changes the watch's copy only: the app saves the change itself (Todo Super App saves to the account, Dec 13, 2026). */
    func changeLocal(_ change: (inout [String: Any]) -> Void) {
        var p = payload
        change(&p)
        payload = p
        if let data = try? JSONSerialization.data(withJSONObject: p) { UserDefaults.standard.set(data, forKey: key) }
    }
    /** An action for the phone app only (the watch's copy was already changed): it waits until the phone is near. */
    func sendToPhone(_ action: [String: Any]) {
        guard WCSession.isSupported() else { return }
        var a = action
        if a["at"] == nil { a["at"] = Date().timeIntervalSince1970 * 1000 }
        let s = WCSession.default
        guard s.activationState == .activated else { return }
        if s.isReachable { s.sendMessage(["action": a], replyHandler: nil) { _ in s.transferUserInfo(["action": a]) } }
        else { s.transferUserInfo(["action": a]) }
    }
    /** A newer copy the app fetched itself (from the account), kept like one from the phone. */
    func replace(_ obj: [String: Any]) {
        guard let data = try? JSONSerialization.data(withJSONObject: obj) else { return }
        save(data)
    }

    /** Shows `obj` without the phone: only for the simulator screenshots (launched with -watchSample YES). */
    func preview(_ obj: [String: Any]) { payload = obj; updated = Date() }

    // Reading the payload
    func list(_ name: String) -> [[String: Any]] { payload[name] as? [[String: Any]] ?? [] }
    func text(_ name: String) -> String { payload[name] as? String ?? "" }
    func number(_ name: String) -> Double { (payload[name] as? NSNumber)?.doubleValue ?? 0 }

    /** A copy from the iPhone (its last one, sent on or asked for). */
    private func store(_ data: Data) {
        if let decide = fromPhone {
            guard let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any], let keep = decide(obj),
                  let kept = try? JSONSerialization.data(withJSONObject: keep) else { return }
            save(kept)
        } else {
            save(data)
        }
    }
    private func save(_ data: Data) {
        UserDefaults.standard.set(data, forKey: key)
        UserDefaults.standard.set(Date(), forKey: key + ".at")
        load(data, at: Date())
    }
    private func load(_ data: Data, at: Date?) {
        if let obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] { payload = obj; updated = at }
    }

    // MARK: WCSessionDelegate
    nonisolated func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
        let ctx = session.receivedApplicationContext
        Task { @MainActor in
            self.phoneNear = session.isReachable
            if let data = ctx["payload"] as? Data { self.store(data) }
            self.refresh()
            self.refreshSending()
        }
    }
    nonisolated func sessionReachabilityDidChange(_ session: WCSession) {
        Task { @MainActor in self.phoneNear = session.isReachable; if session.isReachable { self.refresh() } }
    }
    nonisolated func session(_ session: WCSession, didFinish fileTransfer: WCSessionFileTransfer, error: Error?) {
        let url = fileTransfer.file.fileURL
        if error == nil { try? FileManager.default.removeItem(at: url) }
        let failed = error != nil
        Task { @MainActor in
            self.sending.removeAll { $0 == url.lastPathComponent }
            // Not delivered: tried again (the file is still here).
            if failed, FileManager.default.fileExists(atPath: url.path), let meta = fileTransfer.file.metadata { self.sendFile(url, info: meta) }
        }
    }
    nonisolated func session(_ session: WCSession, didReceiveApplicationContext ctx: [String: Any]) {
        if let data = ctx["payload"] as? Data { Task { @MainActor in self.store(data) } }
    }
}

/** "Updated 5 min ago" under a list, so it's clear how fresh the phone's copy is. */
struct AriseUpdatedNote: View {
    @ObservedObject var link = AriseWatchLink.shared
    var empty: String
    var body: some View {
        if link.updated == nil {
            Text(empty).font(.footnote).foregroundStyle(.secondary)
        } else if let at = link.updated {
            Text("From your iPhone \(at.formatted(.relative(presentation: .named)))").font(.caption2).foregroundStyle(.secondary)
        }
    }
}
