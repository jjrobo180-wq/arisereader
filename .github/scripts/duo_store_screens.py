"""Puts the To Duo App Store screenshots (the duo-store-screens branch: 6.9/*.png and 6.5/*.png) on the version of
Arise To Do that can still be changed. Replaces the iPhone 6.9"/6.7" and 6.5" sets in every language; nothing else.
Doesn't submit. Run by duo-store-screens.yml. Stops, changing nothing, when no version can take new screenshots."""
import glob, hashlib, os, sys, urllib.request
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
sys.exit(1 if failed else 0)
