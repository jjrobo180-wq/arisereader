"""Puts the To Duo App Store screenshots (the duo-store-screens branch: 6.9/*.png and 6.5/*.png) on the version of
Arise To Do that can still be changed. Replaces the iPhone 6.9"/6.7" and 6.5" sets in every language and removes the
old sets for smaller iPhones (so those scale the new 6.9" set); nothing else.
Run by duo-store-screens.yml. Stops, changing nothing, when no version can take new screenshots, unless
PULL=1: then the version waiting for review is taken back, gets the screenshots, and is sent again with the
same build (App Review starts over)."""
import glob, hashlib, os, sys, time, urllib.request
sys.path.insert(0, os.path.dirname(__file__))
from app_store_fill_api import api, q  # noqa: E402

BUNDLE = "com.arisereader.arisetodo"
EDITABLE = ("PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED")
SHOTS = os.environ.get("SHOTS_DIR", "shots")

app = q("apps", **{"filter[bundleId]": BUNDLE})["data"][0]
print(f"App: {app['attributes']['name']} ({BUNDLE})")
versions = q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": "IOS"})["data"]
for v in versions:
    print(f"     version {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
if os.environ.get("LIST") == "1":
    # Read only (Dec 10, 2026): every screenshot set on the newest versions, as the App Store holds them. An iPhone
    # shows the set made for its own size when there is one, so an old set for another size keeps old pictures there.
    for v in versions[:2]:
        print(f"\n== version {v['attributes']['versionString']} ({v['attributes']['appStoreState']})")
        for loc in q(f"appStoreVersions/{v['id']}/appStoreVersionLocalizations")["data"]:
            for s in q(f"appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")["data"]:
                shots = q(f"appScreenshotSets/{s['id']}/appScreenshots", limit=50)["data"]
                states = sorted({(x["attributes"].get("assetDeliveryState") or {}).get("state", "?") for x in shots})
                names = ", ".join(x["attributes"].get("fileName") or "?" for x in shots[:3])
                print(f"  {loc['attributes']['locale']} {s['attributes']['screenshotDisplayType']}: {len(shots)} ({'/'.join(states)}) {names}…")
    sys.exit(0)
PULL = os.environ.get("PULL") == "1"
pulled = False
if PULL and not any(v["attributes"]["appStoreState"] in EDITABLE for v in versions):
    for x in q("reviewSubmissions", **{"filter[app]": app["id"], "filter[platform]": "IOS"})["data"]:
        if x["attributes"].get("state") in ("WAITING_FOR_REVIEW", "READY_FOR_REVIEW"):
            api(f"reviewSubmissions/{x['id']}", {"data": {"type": "reviewSubmissions", "id": x["id"], "attributes": {"canceled": True}}}, method="PATCH")
            print(f"Took back the submission waiting for review."); pulled = True
    for _ in range(60):
        versions = q(f"apps/{app['id']}/appStoreVersions", **{"filter[platform]": "IOS"})["data"]
        if any(v["attributes"]["appStoreState"] in EDITABLE for v in versions):
            break
        time.sleep(5)
    for v in versions:
        print(f"Now: version {v['attributes']['versionString']}: {v['attributes']['appStoreState']}")
ver = next((v for v in versions if v["attributes"]["appStoreState"] in EDITABLE), None)
if not ver:
    print("::error::No version of Arise To Do can take new screenshots right now (one in review or live can't be changed). Nothing was changed.")
    sys.exit(1)
print(f"Using version {ver['attributes']['versionString']} ({ver['attributes']['appStoreState']})")

def upload(loc_id, display, files):
    sets = q(f"appStoreVersionLocalizations/{loc_id}/appScreenshotSets")["data"]
    s = next((x for x in sets if x["attributes"]["screenshotDisplayType"] == display), None)
    if s:
        for old in q(f"appScreenshotSets/{s['id']}/appScreenshots", limit=50)["data"]:
            api(f"appScreenshots/{old['id']}", method="DELETE")
    else:
        s = api("appScreenshotSets", {"data": {"type": "appScreenshotSets", "attributes": {"screenshotDisplayType": display},
                                               "relationships": {"appStoreVersionLocalization": {"data": {"type": "appStoreVersionLocalizations", "id": loc_id}}}}})["data"]
    ids = []
    for path in files:
        data = open(path, "rb").read()
        shot = api("appScreenshots", {"data": {"type": "appScreenshots", "attributes": {"fileName": os.path.basename(path), "fileSize": len(data)},
                                               "relationships": {"appScreenshotSet": {"data": {"type": "appScreenshotSets", "id": s["id"]}}}}})["data"]
        for op in shot["attributes"]["uploadOperations"]:
            part = data[op["offset"]:op["offset"] + op["length"]]
            req = urllib.request.Request(op["url"], data=part, method=op["method"], headers={h["name"]: h["value"] for h in op["requestHeaders"]})
            urllib.request.urlopen(req, timeout=120).read()
        api(f"appScreenshots/{shot['id']}", {"data": {"type": "appScreenshots", "id": shot["id"], "attributes": {"uploaded": True, "sourceFileChecksum": hashlib.md5(data).hexdigest()}}}, method="PATCH")
        ids.append(shot["id"])
    # In this order (01 … 10).
    api(f"appScreenshotSets/{s['id']}/relationships/appScreenshots", {"data": [{"type": "appScreenshots", "id": i} for i in ids]}, method="PATCH")

failed = []
for loc in q(f"appStoreVersions/{ver['id']}/appStoreVersionLocalizations")["data"]:
    for display, folder in (("APP_IPHONE_67", "6.9"), ("APP_IPHONE_65", "6.5")):
        files = sorted(glob.glob(f"{SHOTS}/{folder}/*.png"))[:10]
        what = f"{len(files)} {folder}\" screenshots ({loc['attributes']['locale']})"
        try:
            upload(loc["id"], display, files); print(f"ok   {what}")
        except Exception as e:
            failed.append(what); print(f"FAIL {what}: {e}")
# Old sets for smaller iPhones go (Dec 10, 2026): an iPhone shows the set made for its size, so the old 6.1" set kept
# the old pictures on 6.1" and 6.3" iPhones after the new 6.9" and 6.5" sets went up. Without one, Apple scales the
# 6.9" set down for them.
OLD_IPHONE = ("APP_IPHONE_61", "APP_IPHONE_58", "APP_IPHONE_55", "APP_IPHONE_47", "APP_IPHONE_40", "APP_IPHONE_35")
for loc in q(f"appStoreVersions/{ver['id']}/appStoreVersionLocalizations")["data"]:
    for s in q(f"appStoreVersionLocalizations/{loc['id']}/appScreenshotSets")["data"]:
        if s["attributes"]["screenshotDisplayType"] in OLD_IPHONE:
            try:
                api(f"appScreenshotSets/{s['id']}", method="DELETE")
                print(f"gone {s['attributes']['screenshotDisplayType']} old set ({loc['attributes']['locale']})")
            except Exception as e:
                failed.append(s["attributes"]["screenshotDisplayType"]); print(f"FAIL removing {s['attributes']['screenshotDisplayType']}: {e}")
if pulled or os.environ.get("RESUBMIT") == "1":
    # Sent again, the same version and build, whether or not every set went up (so it isn't left out of review).
    for _ in range(20):
        open_subs = [x for x in q("reviewSubmissions", **{"filter[app]": app["id"], "filter[platform]": "IOS"})["data"]
                     if x["attributes"].get("state") in ("READY_FOR_REVIEW", "CANCELING")]
        if not any(x["attributes"].get("state") == "CANCELING" for x in open_subs):
            break
        time.sleep(5)
    sub = next((x for x in open_subs if x["attributes"].get("state") == "READY_FOR_REVIEW"), None)
    if not sub:
        sub = api("reviewSubmissions", {"data": {"type": "reviewSubmissions", "attributes": {"platform": "IOS"},
                                                 "relationships": {"app": {"data": {"type": "apps", "id": app["id"]}}}}})["data"]
    items = q(f"reviewSubmissions/{sub['id']}/items")["data"]
    if not items:
        api("reviewSubmissionItems", {"data": {"type": "reviewSubmissionItems", "relationships": {
            "reviewSubmission": {"data": {"type": "reviewSubmissions", "id": sub["id"]}},
            "appStoreVersion": {"data": {"type": "appStoreVersions", "id": ver["id"]}}}}})
    api(f"reviewSubmissions/{sub['id']}", {"data": {"type": "reviewSubmissions", "id": sub["id"], "attributes": {"submitted": True}}}, method="PATCH")
    print(f"Sent {ver['attributes']['versionString']} back to App Review with the new screenshots.")
sys.exit(1 if failed else 0)
