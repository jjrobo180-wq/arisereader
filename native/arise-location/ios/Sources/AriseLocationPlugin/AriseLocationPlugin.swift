// Family Safety's location sharing in the Todo Super App iPhone app (shared/familySafety.ts, server/familySafety.ts).
// It runs only after the person turns sharing on in Family Safety, and stops when they turn it off.
//
//   start({ token, url, places })  saves the sign-in token in the keychain, asks iOS for location (While Using,
//                                  then Always) and starts sending
//   stop()                         stops everything and forgets the token, the places and any unsent readings
//   status()                       -> { permission: "always" | "whenInUse" | "denied" | "notAsked", running }
//   setPlaces({ places })          the family's places to watch for arrivals and departures
//   openSettings()                 this app's page in the Settings app
//   snapshot({ width, height, points, dark })
//                                  -> { image, points: [{ x, y }] }: a real Apple Maps picture that fits every point,
//                                  and where each one is on it, for Family Safety's map (Dec 29, 2026). It needs no
//                                  location permission and sends nothing anywhere but Apple's map service.
//
// How it works while the app is closed: iOS wakes the app for significant moves (about 500 m) and when the phone
// crosses one of the family's places, and the app sends that reading. The app has no "location" background mode
// (App Review, guideline 2.5.4, Dec 24, 2026), so it never asks for continuous background updates
// (allowsBackgroundLocationUpdates stays false). While the app is open it listens closely for a few minutes, and for
// as long as the phone is going at driving speed (so the driving report has its speeds).
// Each reading is posted to the app's own server with the person's token. Readings that can't be sent wait (up to 50)
// and go with the next one. When the server says sharing is off, the phone stops.
import Foundation
import Capacitor
import CoreLocation
import MapKit
import Security
import UIKit

@objc(AriseLocationPlugin)
public class AriseLocationPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AriseLocationPlugin"
    public let jsName = "AriseLocation"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "status", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPlaces", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "snapshot", returnType: CAPPluginReturnPromise)
    ]

    override public func load() {
        // Started again when iOS opens the app in the background for a move or a place.
        DispatchQueue.main.async { FamilyLocationSender.shared.resumeIfOn() }
    }

    @objc func start(_ call: CAPPluginCall) {
        guard let token = call.getString("token"), !token.isEmpty, let url = call.getString("url"), url.hasPrefix("https://") else {
            call.reject("Family Safety needs you signed in."); return
        }
        let places = call.getArray("places") as? [[String: Any]] ?? []
        DispatchQueue.main.async {
            FamilyLocationSender.shared.turnOn(token: token, url: url, places: places)
            call.resolve(FamilyLocationSender.shared.statusInfo())
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { FamilyLocationSender.shared.turnOff(); call.resolve() }
    }

    @objc func status(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(FamilyLocationSender.shared.statusInfo()) }
    }

    @objc func setPlaces(_ call: CAPPluginCall) {
        let places = call.getArray("places") as? [[String: Any]] ?? []
        DispatchQueue.main.async { FamilyLocationSender.shared.watch(places: places); call.resolve() }
    }

    private func number(_ v: Any?) -> Double? {
        if let d = v as? Double { return d }
        if let n = v as? NSNumber { return n.doubleValue }
        return nil
    }

    @objc func snapshot(_ call: CAPPluginCall) {
        let width = min(1200, max(80, call.getDouble("width") ?? 360))
        let height = min(1200, max(80, call.getDouble("height") ?? 260))
        let dark = call.getBool("dark") ?? false
        let raw = call.getArray("points") as? [[String: Any]] ?? []
        var coords: [CLLocationCoordinate2D] = []
        for p in raw.prefix(60) {
            if let lat = number(p["lat"]), let lng = number(p["lng"]), abs(lat) <= 90, abs(lng) <= 180 {
                coords.append(CLLocationCoordinate2D(latitude: lat, longitude: lng))
            }
        }
        guard let first = coords.first else { call.reject("Nothing to show on the map."); return }
        var rect = MKMapRect.null
        for c in coords {
            let p = MKMapPoint(c)
            rect = rect.union(MKMapRect(x: p.x, y: p.y, width: 0, height: 0))
        }
        // At least about a kilometer across, and room around the edges so nobody sits on the border.
        let least = MKMapPointsPerMeterAtLatitude(first.latitude) * 1000
        if rect.size.width < least { rect = rect.insetBy(dx: -(least - rect.size.width) / 2, dy: 0) }
        if rect.size.height < least { rect = rect.insetBy(dx: 0, dy: -(least - rect.size.height) / 2) }
        rect = rect.insetBy(dx: -rect.size.width * 0.2, dy: -rect.size.height * 0.2)
        DispatchQueue.main.async {
            let options = MKMapSnapshotter.Options()
            options.mapRect = rect
            options.size = CGSize(width: width, height: height)
            options.traitCollection = UITraitCollection(userInterfaceStyle: dark ? .dark : .light)
            let shooter = MKMapSnapshotter(options: options)
            shooter.start(with: DispatchQueue.global(qos: .userInitiated)) { shot, error in
                guard let shot = shot, let data = shot.image.jpegData(compressionQuality: 0.85) else {
                    call.reject(error?.localizedDescription ?? "The map couldn't be drawn."); return
                }
                var points: [[String: Double]] = []
                for c in coords {
                    let at = shot.point(for: c)
                    points.append(["x": Double(at.x), "y": Double(at.y)])
                }
                call.resolve(["image": "data:image/jpeg;base64," + data.base64EncodedString(), "points": points, "width": width, "height": height])
            }
        }
    }

    @objc func openSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString) { UIApplication.shared.open(url) }
            call.resolve()
        }
    }
}

final class FamilyLocationSender: NSObject, CLLocationManagerDelegate {
    static let shared = FamilyLocationSender()

    private let manager = CLLocationManager()
    private let defaults = UserDefaults.standard
    private let onKey = "arise.familySafety.on"
    private let urlKey = "arise.familySafety.url"
    private let placesKey = "arise.familySafety.places"
    private let queueKey = "arise.familySafety.queue"
    private let askedAlwaysKey = "arise.familySafety.askedAlways"
    private let regionPrefix = "arise-safety-"
    private let keychainService = "com.arisereader.arisetodo.familysafety"

    /// Listening closely (after a wake, or while driving) until this time.
    private var closeUntil: Date?
    private var lastSentAt: Date?
    private var lastSent: CLLocation?
    private var sending = false
    private var tokenRefused = false

    private override init() {
        super.init()
        manager.delegate = self
        manager.pausesLocationUpdatesAutomatically = true
        manager.activityType = .otherNavigation
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        manager.distanceFilter = 100
    }

    private var isOn: Bool { defaults.bool(forKey: onKey) }

    private var permission: String {
        switch manager.authorizationStatus {
        case .authorizedAlways: return "always"
        case .authorizedWhenInUse: return "whenInUse"
        case .denied, .restricted: return "denied"
        case .notDetermined: return "notAsked"
        @unknown default: return "unknown"
        }
    }

    func statusInfo() -> [String: Any] { ["permission": permission, "running": isOn] }

    func turnOn(token: String, url: String, places: [[String: Any]]) {
        saveToken(token)
        tokenRefused = false
        defaults.set(true, forKey: onKey)
        defaults.set(url, forKey: urlKey)
        defaults.set(cleanPlaces(places), forKey: placesKey)
        begin()
    }

    func turnOff() {
        defaults.set(false, forKey: onKey)
        defaults.removeObject(forKey: placesKey)
        defaults.removeObject(forKey: queueKey)
        deleteToken()
        manager.stopUpdatingLocation()
        manager.stopMonitoringSignificantLocationChanges()
        for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) { manager.stopMonitoring(for: region) }
        closeUntil = nil
    }

    func resumeIfOn() { if isOn { begin() } }

    func watch(places: [[String: Any]]) {
        guard isOn else { return }
        defaults.set(cleanPlaces(places), forKey: placesKey)
        monitorPlaces()
    }

    private func begin() {
        switch manager.authorizationStatus {
        case .notDetermined:
            manager.requestWhenInUseAuthorization()
        case .authorizedWhenInUse:
            // Asked once for Always, after While Using, the way iOS expects. Without it sharing still works while
            // the app is open.
            if !defaults.bool(forKey: askedAlwaysKey) { defaults.set(true, forKey: askedAlwaysKey); manager.requestAlwaysAuthorization() }
            run()
        case .authorizedAlways:
            run()
        default:
            break
        }
    }

    private func run() {
        guard isOn else { return }
        let always = manager.authorizationStatus == .authorizedAlways
        if always && CLLocationManager.significantLocationChangeMonitoringAvailable() { manager.startMonitoringSignificantLocationChanges() }
        monitorPlaces()
        listenClosely(minutes: 3)
    }

    private func monitorPlaces() {
        guard manager.authorizationStatus == .authorizedAlways, CLLocationManager.isMonitoringAvailable(for: CLCircularRegion.self) else { return }
        let places = defaults.array(forKey: placesKey) as? [[String: Any]] ?? []
        for region in manager.monitoredRegions where region.identifier.hasPrefix(regionPrefix) { manager.stopMonitoring(for: region) }
        // iOS watches at most 20 regions for an app; the family can save 20 places, so the first 18 are watched.
        for p in places.prefix(18) {
            guard let id = p["id"] as? String, let lat = p["lat"] as? Double, let lng = p["lng"] as? Double else { continue }
            let radius = min(max((p["radius"] as? Double) ?? 150, 100), manager.maximumRegionMonitoringDistance)
            let region = CLCircularRegion(center: CLLocationCoordinate2D(latitude: lat, longitude: lng), radius: radius, identifier: regionPrefix + id)
            region.notifyOnEntry = true
            region.notifyOnExit = true
            manager.startMonitoring(for: region)
        }
    }

    private func cleanPlaces(_ places: [[String: Any]]) -> [[String: Any]] {
        places.prefix(20).compactMap { p in
            guard let id = p["id"] as? String, let lat = p["lat"] as? Double, let lng = p["lng"] as? Double else { return nil }
            return ["id": id, "lat": lat, "lng": lng, "radius": (p["radius"] as? Double) ?? 150]
        }
    }

    /// Full location updates for a few minutes (and for as long as the phone is driving).
    private func listenClosely(minutes: Double) {
        let wasQuiet = closeUntil == nil
        let end = Date().addingTimeInterval(minutes * 60)
        keepListening(until: max(end, closeUntil ?? end))
        if wasQuiet {
            manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
            manager.distanceFilter = 30
            manager.startUpdatingLocation()
        }
    }

    /// Moves the end of close listening, and checks again then (a phone that stopped moving sends no readings, so
    /// the end can't wait for one).
    private func keepListening(until: Date) {
        closeUntil = until
        DispatchQueue.main.asyncAfter(deadline: .now() + until.timeIntervalSinceNow + 1) { [weak self] in
            guard let self = self, let end = self.closeUntil, Date() >= end else { return }
            self.quietDown()
        }
    }

    private func quietDown() {
        closeUntil = nil
        manager.stopUpdatingLocation()
        manager.desiredAccuracy = kCLLocationAccuracyHundredMeters
        manager.distanceFilter = 100
    }

    // MARK: CLLocationManagerDelegate

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        if isOn { begin() }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard isOn else { manager.stopUpdatingLocation(); return }
        for loc in locations where loc.horizontalAccuracy >= 0 && loc.horizontalAccuracy <= 1000 { take(loc) }
        guard let last = locations.last else { return }
        // Driving speed keeps the close listening going; otherwise it ends when its time is up.
        if closeUntil == nil { listenClosely(minutes: 3) }
        else if last.speed >= 6.7 { keepListening(until: Date().addingTimeInterval(4 * 60)) }
    }

    func locationManager(_ manager: CLLocationManager, didEnterRegion region: CLRegion) { crossed(region) }
    func locationManager(_ manager: CLLocationManager, didExitRegion region: CLRegion) { crossed(region) }

    private func crossed(_ region: CLRegion) {
        guard isOn, region.identifier.hasPrefix(regionPrefix) else { return }
        listenClosely(minutes: 2)
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) { /* the next reading tries again */ }

    // MARK: Sending

    private func take(_ loc: CLLocation) {
        let driving = loc.speed >= 6.7
        // Not every reading is sent: while driving one every 10 seconds (for the driving report), otherwise when the
        // phone has moved 75 m or a minute has passed.
        if let at = lastSentAt, let prev = lastSent {
            let since = loc.timestamp.timeIntervalSince(at)
            let due = driving ? since >= 10 : (since >= 60 || loc.distance(from: prev) >= 75)
            if !due { return }
        }
        lastSentAt = loc.timestamp
        lastSent = loc
        UIDevice.current.isBatteryMonitoringEnabled = true
        let battery = UIDevice.current.batteryLevel
        var fix: [String: Any] = [
            "lat": loc.coordinate.latitude, "lng": loc.coordinate.longitude,
            "acc": loc.horizontalAccuracy, "at": loc.timestamp.timeIntervalSince1970 * 1000
        ]
        if loc.speed >= 0 { fix["speed"] = loc.speed }
        if battery >= 0 { fix["battery"] = Double(battery) }
        var queue = defaults.array(forKey: queueKey) as? [[String: Any]] ?? []
        queue.append(fix)
        defaults.set(Array(queue.suffix(50)), forKey: queueKey)
        send()
    }

    private func send() {
        guard !sending, !tokenRefused, isOn, let token = readToken(), let address = defaults.string(forKey: urlKey), let url = URL(string: address) else { return }
        let queue = defaults.array(forKey: queueKey) as? [[String: Any]] ?? []
        guard !queue.isEmpty, let body = try? JSONSerialization.data(withJSONObject: ["fixes": queue]) else { return }
        sending = true
        var task = UIBackgroundTaskIdentifier.invalid
        task = UIApplication.shared.beginBackgroundTask(withName: "Family Safety location") { UIApplication.shared.endBackgroundTask(task); task = .invalid }
        var request = URLRequest(url: url, timeoutInterval: 20)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.httpBody = body
        URLSession.shared.dataTask(with: request) { [weak self] data, response, _ in
            DispatchQueue.main.async {
                guard let self = self else { return }
                self.sending = false
                defer { if task != .invalid { UIApplication.shared.endBackgroundTask(task) } }
                let status = (response as? HTTPURLResponse)?.statusCode ?? 0
                if status == 401 || status == 403 { self.tokenRefused = true; return } // waits for the app to hand a new token
                guard status == 200 else { return } // kept for the next try
                let sent = queue.count
                let now = self.defaults.array(forKey: self.queueKey) as? [[String: Any]] ?? []
                self.defaults.set(Array(now.dropFirst(min(sent, now.count))), forKey: self.queueKey)
                let reply = (data.flatMap { try? JSONSerialization.jsonObject(with: $0) }) as? [String: Any]
                if reply?["sharing"] as? Bool == false { self.turnOff(); return }
                if let places = reply?["places"] as? [[String: Any]] { self.watch(places: places) }
            }
        }.resume()
    }

    // MARK: Keychain (readable after the first unlock, so it works in the background)

    private func saveToken(_ token: String) {
        deleteToken()
        let item: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService, kSecAttrAccount as String: "token",
                                   kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly, kSecValueData as String: Data(token.utf8)]
        SecItemAdd(item as CFDictionary, nil)
    }

    private func readToken() -> String? {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService, kSecAttrAccount as String: "token",
                                    kSecReturnData as String: true, kSecMatchLimit as String: kSecMatchLimitOne]
        var out: AnyObject?
        guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private func deleteToken() {
        let query: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: keychainService, kSecAttrAccount as String: "token"]
        SecItemDelete(query as CFDictionary)
    }
}
