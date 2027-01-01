"""Todo Super App iPhone app: the Info.plist settings App Review checks.

Run after `npx cap add ios && npx cap sync ios` (both GitHub Actions workflows do). Every permission the
app can ask for needs a sentence saying why, or iOS stops the app the moment it asks:
  - Apple Health (read only: steps, active calories, weight for the Food & fitness diary; for Life Score, everything
    client/src/lib/lifeScoreHealth.ts reads: activity, sleep, heart, vitals, body, food and water, mindful minutes, workouts)
  - Calendars (the iPhone Calendar in WorkHub and LifeHub)
  - Camera, photos and microphone (barcode scanner, photos in notes and posts, voice features, talking to Arise Intelligence)
  - Speech recognition (talking to Arise Intelligence)
  - Location (the plugins that ask for it, like weather and mileage; and Family Safety, which shares the person's
    location with their FamilyHub family, also while the app is closed, only after they turn sharing on)
It also says the app only uses the encryption built into iOS (HTTPS), so App Store Connect doesn't
ask about export compliance on every upload, turns on Live Activities (the focus timer on the Lock Screen
and in the Dynamic Island) and adds the arisetodo:// links that timer's Done and Stop buttons open.
"""
import plistlib
import sys

PLIST = sys.argv[1] if len(sys.argv) > 1 else "ios/App/App/Info.plist"
NAME = "Todo Super App"
# The name under the icon on the home screen and in TestFlight (Dec 20, 2026, the owner: "Super App"; part of the
# App Store name "Todo Super app", and short enough to show in full). The permission sentences keep NAME.
DISPLAY = "Super App"
# Kept word for word the same as LOCATION_ALWAYS_REASON in shared/familySafety.ts (tests/family-safety.test.ts checks).
ALWAYS_REASON = "If you turn on location sharing in Family Safety, Todo Super App shares your location with your FamilyHub family and the people you add in Family Safety, even when the app is closed, so they can see where you are, get an alert when you arrive at or leave a place your family saved, like home or school, and see your driving reports if you choose to show them. You can turn sharing off at any time in Family Safety."
KEYS = {
    "CFBundleDisplayName": DISPLAY,
    "NSHealthShareUsageDescription": f"{NAME} reads your activity (steps, distance, floors, exercise and stand time, calories burned), sleep and sleep stages, heart (heart rate, resting heart rate, heart rate variability, VO2 max, blood pressure), breathing rate, blood oxygen, temperature, weight, body fat, blood glucose, calories and water you log, mindful minutes and workouts to fill in your Food & fitness diary and your Life Score.",
    "NSHealthUpdateUsageDescription": f"{NAME} saves your weigh-ins, active calories, workout distance and mindful minutes to Apple Health when you log them in Health & Fitness and allow it.",
    "NSCalendarsFullAccessUsageDescription": f"{NAME} shows the events from your iPhone's calendars on your WorkHub and LifeHub calendar.",
    "NSCalendarsUsageDescription": f"{NAME} shows the events from your iPhone's calendars on your WorkHub and LifeHub calendar.",
    "NSRemindersFullAccessUsageDescription": f"{NAME} brings your reminders from the Reminders app into your LifeHub tasks, and keeps their check-offs in step.",
    "NSRemindersUsageDescription": f"{NAME} brings your reminders from the Reminders app into your LifeHub tasks, and keeps their check-offs in step.",
    "NSCalendarsWriteOnlyAccessUsageDescription": f"{NAME} adds the events you choose to your iPhone's calendar.",
    "NSCameraUsageDescription": f"{NAME} uses the camera for video calls in Arise Chat, to scan barcodes, and to take photos you add to your notes, tasks and posts.",
    "NSPhotoLibraryUsageDescription": f"{NAME} lets you pick photos to add to your notes, tasks and posts.",
    "NSPhotoLibraryAddUsageDescription": f"{NAME} saves pictures you choose to your photo library.",
    "NSMicrophoneUsageDescription": f"{NAME} uses the microphone for voice and video calls in Arise Chat, when you talk to Arise Intelligence, when you answer out loud in the Road trip games in Arise Arcade, or when you choose to record a voice note or a meeting in Notes, or the sound of a video for your trainer.",
    "NSSpeechRecognitionUsageDescription": f"{NAME} turns what you say to Arise Intelligence into text, so you can talk to it instead of typing, and hears your answers in the Road trip games in Arise Arcade.",
    # Siri knows the app by these names too: "Hey Siri, ask Arise Intelligence" (native/arise-intents/AriseShortcuts.swift).
    "INAlternativeAppNames": [{"INAlternativeAppName": "Arise Intelligence"}, {"INAlternativeAppName": "Arise"}],
    "NSLocationWhenInUseUsageDescription": f"{NAME} uses your location in the plugins that need it, like weather, mileage and places near you in Arise Local, to tell stories about the places you drive through in Roadside History, to open the hub you chose for a place, and, if you turn on location sharing in Family Safety, to share where you are with the family members in your FamilyHub.",
    # Family Safety (shared/familySafety.ts LOCATION_ALWAYS_REASON, native/arise-location): only after the person turns
    # sharing on for themselves. The same sentence for both keys (the older key is read by older iOS versions).
    "NSLocationAlwaysAndWhenInUseUsageDescription": ALWAYS_REASON,
    "NSLocationAlwaysUsageDescription": ALWAYS_REASON,
    "ITSAppUsesNonExemptEncryption": False,
    "NSSupportsLiveActivities": True,
}

with open(PLIST, "rb") as f:
    plist = plistlib.load(f)
plist.update(KEYS)
# No "location" background mode (App Review, guideline 2.5.4, Dec 24, 2026): Family Safety's sharing while the app
# is closed uses only the significant-change service and the family's places (region monitoring), which iOS wakes the
# app for without it (native/arise-location). Other background modes the app already has stay.
modes = [m for m in plist.get("UIBackgroundModes", []) if m != "location"]
# Background audio (Dec 30, 2026, Now Playing): podcasts, audiobooks, music and radio in Podcasts and its plugins, and
# Meditate, Sleep and Bible audio, keep playing with the phone locked or in another app, as in the Podster app
# (podscroll/ios-app/configure-ios.py). Without it iOS pauses the sound when the phone locks.
if "audio" not in modes:
    modes.append("audio")
if modes:
    plist["UIBackgroundModes"] = modes
else:
    plist.pop("UIBackgroundModes", None)
types = [t for t in plist.get("CFBundleURLTypes", []) if "arisetodo" not in t.get("CFBundleURLSchemes", [])]
types.append({"CFBundleURLName": "com.arisereader.arisetodo", "CFBundleURLSchemes": ["arisetodo"]})
plist["CFBundleURLTypes"] = types
with open(PLIST, "wb") as f:
    plistlib.dump(plist, f)
print(f"Info.plist ready for {NAME}: {', '.join(sorted(KEYS))}")

# Other apps' music and podcasts keep playing when Todo Super App opens: the app starts with an
# audio session that mixes with others (ambient), so it takes over the sound only when it really
# plays something (a voice line, a story), which WebKit sets up by itself at that moment.
import os
import re

DELEGATE = os.path.join(os.path.dirname(PLIST), "AppDelegate.swift")
if os.path.exists(DELEGATE):
    src = open(DELEGATE, encoding="utf-8").read()
    if "AVAudioSession" not in src:
        src = src.replace("import UIKit", "import UIKit\nimport AVFoundation", 1)
        src, n = re.subn(r"(didFinishLaunchingWithOptions launchOptions: \[UIApplication\.LaunchOptionsKey: Any\]\?\) -> Bool \{\n)",
                         r"\1        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default, options: [.mixWithOthers])\n", src, count=1)
        open(DELEGATE, "w", encoding="utf-8").write(src)
        print("AppDelegate: audio mixes with other apps" if n else "AppDelegate: launch method not found; audio session left as is")

# Apple push notifications: hand the device token iOS gives the app to the push plugin.
if os.path.exists(DELEGATE):
    src = open(DELEGATE, encoding="utf-8").read()
    if "didRegisterForRemoteNotificationsWithDeviceToken" not in src:
        end = src.rfind("}")
        hook = """
    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications, object: deviceToken)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications, object: error)
    }
"""
        if end > 0 and "import Capacitor" in src:
            src = src[:end] + hook + src[end:]
            open(DELEGATE, "w", encoding="utf-8").write(src)
            print("AppDelegate: push notification token goes to the app")
        else:
            print("AppDelegate: could not add the push token hook")


# The launch screen: clean alabaster (#f8f8fa) with the Hub Split Mark icon (splash-2732.png), not Capacitor's placeholder "X".
# It is the first frame of the app's own loading screen (client/todo-loading.html), so the two join up.
import glob, os, shutil
HERE = os.path.dirname(os.path.abspath(__file__))
SPLASH_SET = os.path.join(os.path.dirname(PLIST), "Assets.xcassets", "Splash.imageset")
splash_pngs = glob.glob(os.path.join(SPLASH_SET, "*.png"))
for png in splash_pngs:
    shutil.copyfile(os.path.join(HERE, "splash-2732.png"), png)
print(f"Launch screen: Todo Super App splash ({len(splash_pngs)} images)" if splash_pngs else "Launch screen: no Splash.imageset found")

# No scroll bars (the owner, Dec 12, 2026: "get rid of the scroll line bar from mobile & desktop"): the page's own
# scroll indicator is drawn by iOS, not the web page, so the CSS in client/src/index.css can't hide it. The app's web
# view stops showing it once it's up (it still scrolls and bounces as before).
if os.path.exists(DELEGATE):
    src = open(DELEGATE, encoding="utf-8").read()
    if "showsVerticalScrollIndicator" not in src:
        src, n = re.subn(r"(didFinishLaunchingWithOptions launchOptions: \[UIApplication\.LaunchOptionsKey: Any\]\?\) -> Bool \{\n)",
                         r"""\1        for delay in [0.3, 1.0, 3.0] {
            DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [weak self] in
                guard let bridge = self?.window?.rootViewController as? CAPBridgeViewController, let scroll = bridge.webView?.scrollView else { return }
                scroll.showsVerticalScrollIndicator = false
                scroll.showsHorizontalScrollIndicator = false
            }
        }
""", src, count=1)
        if n and "import Capacitor" in src:
            open(DELEGATE, "w", encoding="utf-8").write(src)
            print("AppDelegate: no scroll bar on the page")
        else:
            print("AppDelegate: scroll bar left as is")
