"""Checks an app's App Store listing and (MODE=submit) sends its newest processed build to App Review.

Env: BUNDLE (com.arisereader.reader), MODE (check | submit), PLATFORM (IOS, or VISION_OS for the Apple Vision Pro
version of the same listing), VERSION (optional), ATTACH_DIR (optional: every
file in it is attached to the App Review notes, e.g. the screen recording App Review asked for). Uses the App Store Connect
API key the other workflows use (apple_signing.token). Prints a plain list of what's ready and what's missing.
"""
import json
import os
import sys
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from apple_signing import token  # noqa: E402

AUTH = token()
BUNDLE = os.environ.get("BUNDLE", "com.arisereader.reader")
MODE = os.environ.get("MODE", "check")
# IOS (the iPhone and iPad app) or VISION_OS (Arise To Do for Apple Vision Pro, Dec 13, 2026: its own version on the same
# listing, with its own build, Apple Vision Pro screenshots from store/<bundle>/vision/, and the iPhone version's text
# and App Review contact copied over when it has none).
PLATFORM = (os.environ.get("PLATFORM") or "IOS").strip().upper()
VISION = PLATFORM == "VISION_OS"
# Apple TV (TV_OS) and Mac (MAC_OS), Dec 15, 2026: like Apple Vision Pro, each is its own version on the same listing,
# with its own build and screenshots (store/<bundle>/tv/ at 3840x2160 or 1920x1080, store/<bundle>/mac/ at
# 2880x1800, 2560x1600, 1440x900 or 1280x800), and the iPhone version's text and App Review contact copied over.
COMPANION = PLATFORM in ("VISION_OS", "TV_OS", "MAC_OS")
SHOTS = {"VISION_OS": ("vision", "APP_APPLE_VISION_PRO", "Apple Vision Pro", "3840x2160"),
         "TV_OS": ("tv", "APP_APPLE_TV", "Apple TV", "3840x2160 or 1920x1080"),
         "MAC_OS": ("mac", "APP_DESKTOP", "Mac", "2880x1800, 2560x1600, 1440x900 or 1280x800")}.get(PLATFORM)
DEVICE = {"VISION_OS": "Apple Vision Pro", "TV_OS": "Apple TV", "MAC_OS": "Mac"}.get(PLATFORM, "iPhone")
WANT_VERSION = os.environ.get("VERSION", "").strip()
# "What's New in This Version": every update after the first needs it. Read from store/<bundle>/whats-new.txt
# (or the WHATS_NEW input) and put on each language of the version before submitting.
WHATS_NEW = os.environ.get("WHATS_NEW", "").strip()
if not WHATS_NEW and os.path.isfile(f"store/{BUNDLE}/whats-new.txt"):
    WHATS_NEW = open(f"store/{BUNDLE}/whats-new.txt", encoding="utf-8").read().strip()
# The App Store description and promotional text (Dec 24, 2026): store/<bundle>/description.txt and promotional.txt,
# when there, are put on each language of the version before submitting, so the listing says what the app does now.
def _store_text(name, limit):
    path = f"store/{BUNDLE}/{name}"
    return open(path, encoding="utf-8").read().strip()[:limit] if os.path.isfile(path) else ""
DESCRIPTION = _store_text("description.txt", 4000)
PROMO = _store_text("promotional.txt", 170)
ATTACH_DIR = os.environ.get("ATTACH_DIR", "").strip()
# A folder named for the app (app-review/<bundle>/) holds that app's own recording; it wins over the shared folder.
if ATTACH_DIR and os.path.isdir(os.path.join(ATTACH_DIR, os.environ.get("BUNDLE", "com.arisereader.reader"))):
    ATTACH_DIR = os.path.join(ATTACH_DIR, os.environ.get("BUNDLE", "com.arisereader.reader"))
review_detail_id = None
problems, notes = [], []


def api(path, body=None, method=None):
    url = path if path.startswith("https://") else "https://api.appstoreconnect.apple.com/v1/" + path
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method or ("POST" if body is not None else "GET"),
                                 headers={"Authorization": "Bearer " + AUTH, "Content-Type": "application/json"})
    try:
        # Apple's API sometimes doesn't answer in time: a read (never a change) is tried again, up to 3 times.
        for attempt in range(3):
            try:
                with urllib.request.urlopen(req, timeout=60) as r:
                    raw = r.read()
                    return json.loads(raw) if raw else {}
            except (TimeoutError, urllib.error.URLError) as e:
                if isinstance(e, urllib.error.HTTPError) or req.get_method() != "GET" or attempt == 2:
                    raise
                import time
                time.sleep(10)
    except urllib.error.HTTPError as e:
        text = e.read().decode(errors="replace")
        try:
            errs = json.loads(text).get("errors", [])
            msg = "; ".join(f"{x.get('title')}: {x.get('detail')}" for x in errs) or text[:400]
            # "Check associated errors": App Store Connect says what's actually missing in meta.associatedErrors.
            for x in errs:
                for where, more in ((x.get("meta") or {}).get("associatedErrors") or {}).items():
                    for m in more:
                        msg += f"\n    - {m.get('code')}: {m.get('detail') or m.get('title')}"
        except Exception:
            msg = text[:400]
        raise RuntimeError(f"{e.code} {path.split('?')[0]}: {msg}")


def q(path, **params):
    return api(path + ("?" + urllib.parse.urlencode(params) if params else ""))


apps = q("apps", **{"filter[bundleId]": BUNDLE})["data"]
if not apps:
    sys.exit(f"No app with bundle id {BUNDLE} in App Store Connect.")
app = apps[0]
print(f"App: {app['attributes']['name']} ({BUNDLE}), id {app['id']}")

# The newest processed build.
builds = q("builds", **{"filter[app]": app["id"], "sort": "-uploadedDate", "limit": 10, "filter[processingState]": "VALID",
                        "include": "preReleaseVersion", "filter[preReleaseVersion.platform]": PLATFORM})
# BUILD picks one build by its number (Dec 23, 2026: two builds of the same change, one from each kind of Mac).
want = (os.environ.get("BUILD") or "").strip()
# "768" finds build 768.1 too (Dec 26, 2026: "768" matched nothing, so the version fell back to 1.0).
build = next((b for b in builds["data"] if b["attributes"]["version"] in (want, f"{want}.1") or b["attributes"]["version"].split(".")[0] == want), None) if want else (builds["data"][0] if builds["data"] else None)
if want and not build:
    sys.exit(f"No processed build {want} among the newest ten: {', '.join(b['attributes']['version'] for b in builds['data'])}")
if want and not build:
    problems.append(f"Build {want} isn't processed in TestFlight yet.")
pre = {x["id"]: x["attributes"] for x in builds.get("included", []) if x["type"] == "preReleaseVersions"}
if not build:
    problems.append(f"No processed {DEVICE} build in TestFlight.")
else:
    bv = pre.get(build["relationships"]["preReleaseVersion"]["data"]["id"], {}).get("version", "?")
    print(f"Newest build: {bv} ({build['attributes']['version']}), uploaded {build['attributes']['uploadedDate']}")
    if build["attributes"].get("usesNonExemptEncryption") is None:
        notes.append("Export compliance (encryption) isn't answered on the build; it's set to 'no non-exempt encryption' when submitting.")

# App info: category, age rating, privacy policy.
infos = q(f"apps/{app['id']}/appInfos")["data"]
info = next((i for i in infos if i["attributes"].get("appStoreState") not in ("READY_FOR_SALE",)), infos[0] if infos else None)
if info:
    a = info["attributes"]
    print(f"App info state: {a.get('appStoreState') or a.get('state')}, age rating: {a.get('appStoreAgeRating')}")
    rel = q(f"appInfos/{info['id']}", include="primaryCategory")
    if not rel["data"]["relationships"].get("primaryCategory", {}).get("data"):
        problems.append("No primary category (App Information).")
    locs = q(f"appInfos/{info['id']}/appInfoLocalizations")["data"]
    # A new App Store name (APP_NAME, the owner, Dec 14, 2026: "To Do: Super App"). Apple takes it only while the app
    # info is editable (a new version being prepared), and only if no other app already uses it.
    new_name = (os.environ.get("APP_NAME") or "").strip()
    if new_name and MODE in ("submit", "rename"):
        for l in locs:
            if l["attributes"].get("name") == new_name:
                continue
            try:
                api(f"appInfoLocalizations/{l['id']}", {"data": {"type": "appInfoLocalizations", "id": l["id"], "attributes": {"name": new_name[:30]}}}, method="PATCH")
                print(f"  [{l['attributes']['locale']}] name is now {new_name[:30]!r} (was {l['attributes'].get('name')!r}).")
                l["attributes"]["name"] = new_name[:30]
            except RuntimeError as e:
                print(f"::warning title=App name::[{l['attributes']['locale']}] {new_name!r} wasn't taken: {e}")
        if MODE == "rename":
            sys.exit(0)
    for l in locs:
        la = l["attributes"]
        print(f"  [{la['locale']}] name={la.get('name')!r} subtitle={la.get('subtitle')!r} privacyPolicyUrl={la.get('privacyPolicyUrl')!r}")
        if not la.get("privacyPolicyUrl"):
            problems.append(f"No privacy policy URL ({la['locale']}).")
    try:
        age = q(f"appInfos/{info['id']}/ageRatingDeclaration")["data"]
        optional = ("kidsAgeBand", "gracRatingClassificationNumber", "developerAgeRatingInfoUrl", "ageRatingOverride", "ageRatingOverrideV2", "koreaAgeRatingOverride")
        unanswered = [k for k, v in age["attributes"].items() if v is None and k not in optional]
        # AGE_ANSWERS answers questions Apple added, as the owner gave them: "datingAndRelationships=false,sharedLocation=false"
        # (Dec 27, 2026: two new questions held up Arise Reader). Only questions not answered yet are sent.
        given = dict(x.split("=", 1) for x in (os.environ.get("AGE_ANSWERS") or "").replace(" ", "").split(",") if "=" in x)
        fill = {k: (given[k] == "true" if given[k] in ("true", "false") else given[k]) for k in unanswered if k in given}
        if fill and MODE in ("submit", "replace"):
            api(f"ageRatingDeclarations/{age['id']}", {"data": {"type": "ageRatingDeclarations", "id": age["id"], "attributes": fill}}, method="PATCH")
            print("  age rating answered: " + ", ".join(f"{k}={v}" for k, v in fill.items()))
            unanswered = [k for k in unanswered if k not in fill]
        if unanswered:
            problems.append(f"Age rating questions not answered: {', '.join(unanswered[:8])}{'...' if len(unanswered) > 8 else ''}")
    except RuntimeError as e:
        notes.append(f"Age rating: {e}")

# The App Store version (made if missing, when submitting).
versions = q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": PLATFORM, "limit": 5})["data"]
editable = [v for v in versions if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")]
live = [v for v in versions if v["attributes"]["appStoreState"] in ("WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE", "READY_FOR_SALE", "PROCESSING_FOR_APP_STORE")]
for v in versions:
    print(f"Version {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
# mode "replace": take back the version waiting for review and send it again with the newest build (a newer build
# came after it was submitted). App Review starts over.
REPLACE = MODE == "replace"
if REPLACE:
    import time
    # Every submission, page by page (the list comes 20 at a time, oldest first), and each one's state, so the one
    # holding the version in review is found however many came before it (Dec 8, 2026).
    subs, url = [], "reviewSubmissions?" + urllib.parse.urlencode({"filter[app]": app["id"], "filter[platform]": PLATFORM, "limit": 200})
    while url:
        page = api(url)
        subs += page.get("data", [])
        url = (page.get("links") or {}).get("next")
    for x in subs:
        if x["attributes"].get("state") != "COMPLETE":
            print(f"Submission {x['id']}: {x['attributes'].get('state')}, submitted {x['attributes'].get('submittedDate')}")
    waiting = [x for x in subs if x["attributes"].get("state") in ("WAITING_FOR_REVIEW", "IN_REVIEW")]
    if not waiting:
        print(f"No submission waiting for or in review was found to take back (of {len(subs)}).")
    for x in waiting:
        try:
            api(f"reviewSubmissions/{x['id']}", {"data": {"type": "reviewSubmissions", "id": x["id"], "attributes": {"canceled": True}}}, method="PATCH")
            print(f"Took back the submission waiting for review ({x['attributes'].get('state')}).")
        except RuntimeError as e:
            print(f"Couldn't take back submission {x['id']}: {e}")
    for _ in range(30):
        versions = q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": PLATFORM, "limit": 5})["data"]
        if not any(v["attributes"]["appStoreState"] in ("WAITING_FOR_REVIEW", "IN_REVIEW") for v in versions):
            break
        time.sleep(5)
    editable = [v for v in versions if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")]
    live = [v for v in versions if v["attributes"]["appStoreState"] in ("WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE", "READY_FOR_SALE", "PROCESSING_FOR_APP_STORE")]
    for v in versions:
        print(f"Now: version {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
    MODE = "submit"
version = editable[0] if editable else None
if any(v["attributes"]["appStoreState"] in ("WAITING_FOR_REVIEW", "IN_REVIEW") for v in live):
    print("A version is already waiting for or in review. Nothing to do.")
    sys.exit(0)

want = WANT_VERSION or (pre.get(build["relationships"]["preReleaseVersion"]["data"]["id"], {}).get("version") if build else "1.0") or "1.0"
if not version:
    # A version with the build's number may already be there past the newest five (Dec 26, 2026: "The version number
    # has been previously used"): look for it by its number, in any state.
    same = q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": PLATFORM, "filter[versionString]": want, "limit": 5})["data"]
    for v in same:
        print(f"Found version {v['attributes']['versionString']}: {v['attributes']['appStoreState']} (id {v['id']})")
    open_same = [v for v in same if v["attributes"]["appStoreState"] in ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY")]
    if open_same:
        version = open_same[0]
    elif same and MODE == "submit":
        print(f"Version {want} is already used ({same[0]['attributes']['appStoreState']}). Build a newer version number, or submit with version set.")
        sys.exit(1)
if not version and MODE == "submit":
    version = api("appStoreVersions", {"data": {"type": "appStoreVersions", "attributes": {"platform": PLATFORM, "versionString": want},
                                                 "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}}}})["data"]
    print(f"Made version {want} for the App Store.")
# The version's number follows its build (the Apple Vision Pro version was started as 1.0 when the platform was added).
if version and MODE == "submit" and want and version["attributes"]["versionString"] != want and version["attributes"]["appStoreState"] == "PREPARE_FOR_SUBMISSION":
    api(f"appStoreVersions/{version['id']}", {"data": {"type": "appStoreVersions", "id": version["id"], "attributes": {"versionString": want}}}, method="PATCH")
    print(f"Version {version['attributes']['versionString']} is now {want}, the build's.")
    version["attributes"]["versionString"] = want
# App motion information, required for every visionOS app: Arise To Do's windows never move the view on their own
# (no fast movement, spinning or unusual turns), so it's "No, this app doesn't contain high motion".
if VISION and version and MODE == "submit":
    # It's an app information property; where the API keeps it isn't documented, so each likely place is tried.
    places = [("appInfos", info["id"])] if info else []
    try:
        places.append(("ageRatingDeclarations", q(f"appInfos/{info['id']}/ageRatingDeclaration")["data"]["id"]))
    except Exception:
        pass
    places.append(("appStoreVersions", version["id"]))
    for kind, rid in places:
        try:
            api(f"{kind}/{rid}", {"data": {"type": kind, "id": rid, "attributes": {"hasHighMotionLabel": False}}}, method="PATCH")
            print(f"App motion: no high motion (on {kind}).")
            break
        except RuntimeError as e:
            print(f"App motion not on {kind}: {str(e)[:160]}")
    else:
        print("App motion couldn't be set here. Set it in App Store Connect: the visionOS version, App Motion Information.")
# What the iPhone version already says (description, keywords, URLs) and its App Review contact, for a Vision Pro, Apple TV or Mac version that has none.
ios_locs, ios_review = {}, None
if COMPANION and version:
    ios_v = [v for v in q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": "IOS", "limit": 10})["data"]
             if v["attributes"]["appStoreState"] in ("READY_FOR_SALE", "WAITING_FOR_REVIEW", "IN_REVIEW", "PENDING_DEVELOPER_RELEASE")]
    if ios_v:
        ios_locs = {l["attributes"]["locale"]: l["attributes"] for l in q(f"appStoreVersions/{ios_v[0]['id']}/appStoreVersionLocalizations")["data"]}
        # The copyright line (needed to submit; Apple TV's first try stopped without it, Dec 15, 2026) comes over too.
        if MODE == "submit" and not version["attributes"].get("copyright") and ios_v[0]["attributes"].get("copyright"):
            api(f"appStoreVersions/{version['id']}", {"data": {"type": "appStoreVersions", "id": version["id"],
                "attributes": {"copyright": ios_v[0]["attributes"]["copyright"]}}}, method="PATCH")
            version["attributes"]["copyright"] = ios_v[0]["attributes"]["copyright"]
            print(f"Copyright copied from the iPhone version: {ios_v[0]['attributes']['copyright']}")
        try:
            ios_review = q(f"appStoreVersions/{ios_v[0]['id']}/appStoreReviewDetail")["data"]
        except RuntimeError:
            ios_review = None
if not version:
    problems.append(f"No App Store version to submit yet (submit makes version {want}).")
else:
    vid = version["id"]
    vlocs = q(f"appStoreVersions/{vid}/appStoreVersionLocalizations")["data"]
    if COMPANION and MODE == "submit":
        for l in vlocs:
            src = ios_locs.get(l["attributes"]["locale"]) or next(iter(ios_locs.values()), {})
            fill = {k: src[k] for k in ("description", "keywords", "supportUrl", "marketingUrl", "promotionalText") if src.get(k) and not l["attributes"].get(k)}
            if fill:
                api(f"appStoreVersionLocalizations/{l['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": l["id"], "attributes": fill}}, method="PATCH")
                l["attributes"].update(fill)
                print(f"  [{l['attributes']['locale']}] copied {', '.join(fill)} from the iPhone version.")
    if MODE == "submit" and not COMPANION:
        for l in vlocs:
            change = {k: v for k, v in (("description", DESCRIPTION), ("promotionalText", PROMO)) if v and (l["attributes"].get(k) or "").strip() != v}
            if change:
                api(f"appStoreVersionLocalizations/{l['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": l["id"], "attributes": change}}, method="PATCH")
                l["attributes"].update(change)
                print(f"  [{l['attributes']['locale']}] {' and '.join('description' if k == 'description' else 'promotional text' for k in change)} set from store/{BUNDLE}/.")
    is_update = any(v["attributes"]["appStoreState"] == "READY_FOR_SALE" for v in versions)
    for l in vlocs:
        if not is_update:
            break
        if MODE == "submit" and WHATS_NEW and (l["attributes"].get("whatsNew") or "").strip() != WHATS_NEW:
            api(f"appStoreVersionLocalizations/{l['id']}", {"data": {"type": "appStoreVersionLocalizations", "id": l["id"], "attributes": {"whatsNew": WHATS_NEW[:4000]}}}, method="PATCH")
            l["attributes"]["whatsNew"] = WHATS_NEW[:4000]
            print(f"  [{l['attributes']['locale']}] What's New set.")
        if not (l["attributes"].get("whatsNew") or "").strip() and not WHATS_NEW:
            problems.append(f"No \"What's New\" text ({l['attributes']['locale']}): add store/{BUNDLE}/whats-new.txt.")
    if not vlocs:
        problems.append("No App Store text (description, keywords, support URL) for this version.")
    for l in vlocs:
        la = l["attributes"]
        print(f"  [{la['locale']}] description={len(la.get('description') or '')} chars, keywords={la.get('keywords')!r}, supportUrl={la.get('supportUrl')!r}, marketingUrl={la.get('marketingUrl')!r}")
        for f, what in (("description", "description"), ("keywords", "keywords"), ("supportUrl", "support URL")):
            if not la.get(f):
                problems.append(f"No {what} ({la['locale']}).")
        sets = q(f"appStoreVersionLocalizations/{l['id']}/appScreenshotSets")["data"]
        kinds = {s["attributes"]["screenshotDisplayType"]: s["id"] for s in sets}
        shots_dir = f"store/{BUNDLE}/{SHOTS[0]}" if SHOTS else ""
        if SHOTS and MODE == "submit" and SHOTS[1] not in kinds and os.path.isdir(shots_dir):
            import hashlib
            import time
            st = api("appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": SHOTS[1]},
                     "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": l["id"]}}}}})["data"]
            for name in sorted(n for n in os.listdir(shots_dir) if n.lower().endswith((".png", ".jpg")))[:10]:
                blob = open(os.path.join(shots_dir, name), "rb").read()
                shot = api("appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(blob)},
                           "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": st["id"]}}}}})["data"]
                for op in shot["attributes"]["uploadOperations"]:
                    req = urllib.request.Request(op["url"], data=blob[op["offset"]:op["offset"] + op["length"]], method=op["method"],
                                                 headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
                    urllib.request.urlopen(req, timeout=120).read()
                api(f"appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"],
                    "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}, method="PATCH")
                print(f"  [{l['attributes']['locale']}] {SHOTS[2]} screenshot {name} uploaded.")
            time.sleep(20)
            kinds[SHOTS[1]] = st["id"]
        # New iPhone screenshots (Dec 23, 2026): store/<bundle>/iphone/ holds the 6.9" pictures (1320x2868, up to 10).
        # On submit they replace the version's 6.9" set, and the old 6.5" set is removed so App Store Connect scales
        # the 6.9" ones down, so no old picture stays on the listing.
        iphone_dir = f"store/{BUNDLE}/iphone"
        if not COMPANION and MODE == "submit" and os.path.isdir(iphone_dir):
            import hashlib
            import time
            names = sorted(n for n in os.listdir(iphone_dir) if n.lower().endswith((".png", ".jpg")))[:10]
            have = []
            if "APP_IPHONE_67" in kinds:
                have = [x["attributes"].get("fileName") for x in q(f"appScreenshotSets/{kinds['APP_IPHONE_67']}/appScreenshots")["data"]]
                for x in q(f"appScreenshotSets/{kinds['APP_IPHONE_67']}/appScreenshots")["data"]:
                    ds = (x["attributes"].get("assetDeliveryState") or {})
                    print(f"    {x['attributes'].get('fileName')}: {ds.get('state')} {ds.get('errors') or ''}")
            if names and have == names and not any(k.startswith("APP_IPHONE_65") for k in kinds):
                print(f"  [{l['attributes']['locale']}] the 6.9\" screenshots are already the new ones.")
                names = []
            if names:
                for kind in [k for k in kinds if k.startswith("APP_IPHONE_6")]:
                    api(f"appScreenshotSets/{kinds[kind]}", method="DELETE")
                    print(f"  [{l['attributes']['locale']}] removed the old {kind} screenshots.")
                    del kinds[kind]
                st = api("appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_IPHONE_67"},
                         "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": l["id"]}}}}})["data"]
                for name in names:
                    blob = open(os.path.join(iphone_dir, name), "rb").read()
                    shot = api("appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": name, "fileSize": len(blob)},
                               "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": st["id"]}}}}})["data"]
                    for op in shot["attributes"]["uploadOperations"]:
                        req = urllib.request.Request(op["url"], data=blob[op["offset"]:op["offset"] + op["length"]], method=op["method"],
                                                     headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
                        urllib.request.urlopen(req, timeout=120).read()
                    api(f"appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"],
                        "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}, method="PATCH")
                    print(f"  [{l['attributes']['locale']}] iPhone screenshot {name} uploaded.")
                time.sleep(20)
                kinds["APP_IPHONE_67"] = st["id"]
        counts = {}
        for k, sid in kinds.items():
            counts[k] = len(q(f"appScreenshotSets/{sid}/appScreenshots")["data"])
        print(f"  screenshots: {counts or 'none'}")
        phone = sum(n for k, n in counts.items() if k.startswith("APP_IPHONE_67") or k.startswith("APP_IPHONE_69") or k.startswith("APP_IPHONE_65"))
        # An update carries over the screenshots of the version Apple already approved; whatever size those are, they passed
        # review (App Store Connect itself still says no when it really needs another size, and the submit stops there).
        if not phone and is_update:
            phone = sum(n for k, n in counts.items() if k.startswith("APP_IPHONE"))
        pad = sum(n for k, n in counts.items() if k.startswith("APP_IPAD_PRO_3GEN_129") or k.startswith("APP_IPAD_PRO_129") or k.startswith("APP_IPAD_13"))
        if SHOTS:
            if not counts.get(SHOTS[1]):
                problems.append(f"No {SHOTS[2]} screenshots ({la['locale']}): add them to store/{BUNDLE}/{SHOTS[0]}/ ({SHOTS[3]}).")
        elif not phone:
            problems.append(f"No 6.5\"/6.7\"/6.9\" iPhone screenshots ({la['locale']}).")
        if not pad and not COMPANION:
            notes.append(f"No 13\" iPad screenshots ({la['locale']}): needed if the app runs on iPad.")
    try:
        rd = q(f"appStoreVersions/{vid}/appStoreReviewDetail")["data"]
    except RuntimeError:
        rd = None
    if COMPANION and MODE == "submit" and not rd and ios_review:
        keep = ("contactFirstName", "contactLastName", "contactPhone", "contactEmail", "demoAccountName", "demoAccountPassword", "demoAccountRequired", "notes")
        attrs = {k: v for k, v in ios_review["attributes"].items() if k in keep and v is not None}
        # How the reviewer signs the headset in: it shows a code, typed at arisetodo.com/tv on any phone or computer.
        how = {
            "VISION_OS": ("Signing in on Apple Vision Pro: open Arise To Do and it shows a 6-character code (and a QR code). On any phone or "
                          "computer, go to https://arisetodo.com/tv, sign in with the demo account above, and type the code. The headset "
                          "signs in within a few seconds. Look at a to-do, chore or grocery and tap to check it off; Undo shows under the window. "
                          "Tasks, Calendar and Groceries can each open in a window of their own from the button at the top right."),
            "TV_OS": ("Signing in on Apple TV: open Arise To Do and it shows a 6-character code (and a QR code). On any phone or computer, "
                      "go to https://arisetodo.com/tv, sign in with the demo account above, and type the code. The TV signs in within a few "
                      "seconds. Use the tab bar along the bottom (Home, Tasks, Calendar, Apps, You) with the Siri Remote; select a task to "
                      "check it off."),
            "MAC_OS": ("Signing in on Mac: open Arise To Do and sign in with the demo account above. The Mac app has the same "
                       "LifeHub, FamilyHub and WorkHub as the iPhone app, with Mac menus and keyboard shortcuts (Cmd-1, Cmd-2 and Cmd-3 switch hubs)."),
        }[PLATFORM]
        attrs["notes"] = (how + "\n\n" + (attrs.get("notes") or ""))[:4000]
        rd = api("appStoreReviewDetails", {"data": {"type": "appStoreReviewDetails", "attributes": attrs,
                 "relationships": {"appStoreVersion": {"data": {"type": "appStoreVersions", "id": vid}}}}})["data"]
        print(f"  App Review contact copied from the iPhone version (with how to sign in on {DEVICE}).")
    try:
        if rd is None:
            raise RuntimeError("no review detail")
        ra = rd["attributes"] if rd else {}
        review_detail_id = rd["id"] if rd else None
        # A note for App Review about this version (store/<bundle>/review-note.txt), put ahead of the standing notes.
        rn_path = f"store/{BUNDLE}/review-note.txt"
        if MODE == "submit" and rd and os.path.isfile(rn_path) and not COMPANION:
            rn = open(rn_path, encoding="utf-8").read().strip()
            old = ra.get("notes") or ""
            if rn and not old.startswith(rn):
                notes_text = (rn + "\n\n" + old)[:4000]
                api(f"appStoreReviewDetails/{rd['id']}", {"data": {"type": "appStoreReviewDetails", "id": rd["id"], "attributes": {"notes": notes_text}}}, method="PATCH")
                ra["notes"] = notes_text
                print("  App Review note for this version added.")
        print(f"  review contact: {ra.get('contactFirstName')} {ra.get('contactLastName')} {ra.get('contactEmail')} {ra.get('contactPhone')}, sign-in needed: {ra.get('demoAccountRequired')}")
        if not (ra.get("contactEmail") and ra.get("contactPhone")):
            problems.append("No App Review contact (name, phone, email).")
    except RuntimeError:
        problems.append("No App Review contact (name, phone, email), and no demo account for the reviewer.")
    cur = q(f"appStoreVersions/{vid}/build")["data"]
    if cur and (REPLACE or want) and build and cur["id"] != build["id"]:
        cur = None  # replacing, or a build picked by number: that build goes on instead
    if cur:
        build = cur  # keep the build App Review already has
    print(f"  build on the version: {cur['attributes']['version'] if cur else 'none'}")

print()
print("Needs fixing before review:" if problems else "Nothing missing that the API can see.")
for p in problems:
    print(f"  - {p}")
for n in notes:
    print(f"  · {n}")
print("  · App privacy answers and price can only be checked on the App Store Connect website.")

if MODE != "submit":
    sys.exit(0)
if problems:
    sys.exit("Not submitted: fix the items above first.")

# An app whose build carries a Watch app needs one Apple Watch screenshot: store/<app>/watch.png (422x514, Ultra).
SLUGS = {"com.arisereader.notes": "notes", "com.arisereader.podplus": "podster", "com.arisereader.fit": "cooked", "com.arisereader.trainer": "cookedpt"}
watch = f"store/{SLUGS.get(os.environ.get('BUNDLE', ''), '-')}/watch.png"
if version and os.path.isfile(watch):
    import hashlib
    import time
    blob = open(watch, "rb").read()
    for loc in q(f"appStoreVersions/{version['id']}/appStoreVersionLocalizations")["data"]:
        sets = q(f"appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")["data"]
        if any(x["attributes"]["screenshotDisplayType"].startswith("APP_WATCH") for x in sets):
            continue
        st = api("appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": "APP_WATCH_ULTRA"},
                 "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc["id"]}}}}})["data"]
        shot = api("appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": "watch.png", "fileSize": len(blob)},
                   "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": st["id"]}}}}})["data"]
        for op in shot["attributes"]["uploadOperations"]:
            req = urllib.request.Request(op["url"], data=blob[op["offset"]:op["offset"] + op["length"]], method=op["method"],
                                         headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
            urllib.request.urlopen(req, timeout=120).read()
        api(f"appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"],
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}, method="PATCH")
        print(f"Added the Apple Watch screenshot ({loc['attributes']['locale']}).")
        time.sleep(20)

# Files for App Review (a screen recording): reserve, upload each part, then commit with its checksum.
if ATTACH_DIR and os.path.isdir(ATTACH_DIR):
    import hashlib
    if not review_detail_id:
        sys.exit("Not submitted: no App Review details to attach the files to.")
    # App Review takes one attachment: a different file there is replaced.
    names = sorted(n for n in os.listdir(ATTACH_DIR) if os.path.isfile(os.path.join(ATTACH_DIR, n)))
    have = set()
    for a in q(f"appStoreReviewDetails/{review_detail_id}/appStoreReviewAttachments")["data"]:
        if a["attributes"].get("fileName") in names[:1]:
            have.add(a["attributes"]["fileName"])
        else:
            api(f"appStoreReviewAttachments/{a['id']}", method="DELETE")
            print(f"Removed the old attachment {a['attributes'].get('fileName')}.")
    for name in names[:1]:
        path = os.path.join(ATTACH_DIR, name)
        if not os.path.isfile(path) or name in have:
            continue
        blob = open(path, "rb").read()
        att = api("appStoreReviewAttachments", {"data": {"type": "appStoreReviewAttachments",
                  "attributes": {"fileName": name, "fileSize": len(blob)},
                  "relationships": {"appStoreReviewDetail": {"data": {"type": "appStoreReviewDetails", "id": review_detail_id}}}}})["data"]
        for op in att["attributes"]["uploadOperations"]:
            part = blob[op["offset"]:op["offset"] + op["length"]]
            req = urllib.request.Request(op["url"], data=part, method=op["method"],
                                         headers={h["name"]: h["value"] for h in op.get("requestHeaders", [])})
            urllib.request.urlopen(req, timeout=300).read()
        api(f"appStoreReviewAttachments/{att['id']}", {"data": {"type": "appStoreReviewAttachments", "id": att["id"],
            "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(blob).hexdigest()}}}, method="PATCH")
        print(f"Attached {name} ({len(blob) // 1024} KB) to the App Review notes.")

# Attach the build, answer export compliance, and submit.
if build["attributes"].get("usesNonExemptEncryption") is None:
    api(f"builds/{build['id']}", {"data": {"type": "builds", "id": build["id"], "attributes": {"usesNonExemptEncryption": False}}}, method="PATCH")
# The chosen build goes on the version, also in place of an older one (a rejected build is swapped for the fixed one).
if not cur or cur["id"] != build["id"]:
    api(f"appStoreVersions/{version['id']}/relationships/build", {"data": {"type": "builds", "id": build["id"]}}, method="PATCH")
    print(f"  build {build['attributes']['version']} is now on the version" + (f" (was {cur['attributes']['version']})." if cur else "."))


def add_item(sub_id, tries=12):
    """Puts the version on a submission. Right after one is taken back, Apple keeps the version on it until the take-back
    finishes ("ITEM_PART_OF_ANOTHER_SUBMISSION"): wait and try again (the owner, Dec 30, 2026: replace failed this way)."""
    import time
    for attempt in range(tries):
        try:
            return api("reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems",
                                                          "relationships": {"reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub_id}},
                                                                            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": version["id"]}}}}})
        except RuntimeError as e:
            if "ITEM_PART_OF_ANOTHER_SUBMISSION" not in str(e) or attempt == tries - 1:
                raise
            print("  The version is still on the submission that was taken back; trying again in 30 seconds.")
            time.sleep(30)


def send(sub_id, tries=12):
    """Submits, waiting while App Store Connect is still processing new screenshots ("not ready to be submitted yet")."""
    import time
    for attempt in range(tries):
        try:
            return api(f"reviewSubmissions/{sub_id}", {"data": {"type": "reviewSubmissions", "id": sub_id, "attributes": {"submitted": True}}}, method="PATCH")
        except RuntimeError as e:
            if "not ready to be submitted yet" not in str(e) or attempt == tries - 1:
                raise
            print("  App Store Connect is still processing; trying again in 30 seconds.")
            time.sleep(30)
# After a rejection Apple keeps the old submission open (Unresolved issues): answer it by resubmitting that one.
open_subs = [x for x in q("reviewSubmissions", **{"filter[app]": app["id"], "filter[platform]": PLATFORM})["data"]
             if x["attributes"].get("state") in ("UNRESOLVED_ISSUES", "READY_FOR_REVIEW")]
if open_subs:
    sub = open_subs[0]
    # A submission left empty by an earlier try that stopped: put the version on it first.
    if not q(f"reviewSubmissions/{sub['id']}/items")["data"]:
        add_item(sub["id"])
    for it in q(f"reviewSubmissions/{sub['id']}/items")["data"]:
        print(f"  open submission item {it['id']}: {it['attributes']}")
    try:
        send(sub["id"], tries=3)
        print(f"Resubmitted {app['attributes']['name']} {version['attributes']['versionString']} (build {build['attributes']['version']}) for App Review.")
        sys.exit(0)
    except RuntimeError as e:
        print(f"  The old submission won't take it ({e}).")
    # The build was swapped after the rejection: put the version on the old submission afresh.
    try:
        for it in q(f"reviewSubmissions/{sub['id']}/items")["data"]:
            api(f"reviewSubmissionItems/{it['id']}", method="DELETE")
        add_item(sub["id"])
        send(sub["id"], tries=3)
        print(f"Resubmitted {app['attributes']['name']} {version['attributes']['versionString']} (build {build['attributes']['version']}) for App Review (version put on the submission afresh).")
        sys.exit(0)
    except RuntimeError as e:
        print(f"  Putting the version on afresh didn't work either ({e}); starting a new submission.")
    try:
        api(f"reviewSubmissions/{sub['id']}", {"data": {"type": "reviewSubmissions", "id": sub["id"], "attributes": {"canceled": True}}}, method="PATCH")
        import time
        time.sleep(20)
    except RuntimeError as e:
        print(f"  Couldn't close the old submission: {e}")
sub = api("reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": PLATFORM},
                                         "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}}}})["data"]
add_item(sub["id"])
send(sub["id"])
print(f"Submitted {app['attributes']['name']} {version['attributes']['versionString']} (build {build['attributes']['version']}) for App Review.")
