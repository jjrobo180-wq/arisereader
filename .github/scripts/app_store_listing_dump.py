"""Reads an app's App Store listing (changes nothing) and saves it to listing-dump/: each version's text (name,
subtitle, description, keywords, promotional text, What's New) and every screenshot as a picture, plus the app icon of
the live build. Run by app-store-listing-dump.yml, which keeps the folder on the store-listing-dump branch.
Env: BUNDLE.
"""
import json
import os
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))
from apple_signing import token  # noqa: E402

AUTH = token()
BUNDLE = os.environ.get("BUNDLE", "com.arisereader.arisetodo")
OUT = "listing-dump"
os.makedirs(OUT, exist_ok=True)


def q(path, **params):
    url = "https://api.appstoreconnect.apple.com/v1/" + path + ("?" + urllib.parse.urlencode(params) if params else "")
    req = urllib.request.Request(url, headers={"Authorization": "Bearer " + AUTH})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def fetch(asset, path, w=None, h=None):
    if not asset or not asset.get("templateUrl"):
        return
    w = w or asset.get("width") or 1000
    h = h or asset.get("height") or 1000
    url = asset["templateUrl"].replace("{w}", str(w)).replace("{h}", str(h)).replace("{f}", "png")
    try:
        with urllib.request.urlopen(url, timeout=60) as r:
            open(path, "wb").write(r.read())
    except Exception as e:  # noqa: BLE001
        print(f"  (could not save {path}: {e})")


app = q("apps", **{"filter[bundleId]": BUNDLE})["data"][0]
lines = [f"App: {app['attributes']['name']} ({BUNDLE}) id {app['id']}"]
for info in q(f"apps/{app['id']}/appInfos")["data"]:
    st = info["attributes"].get("appStoreState") or info["attributes"].get("state")
    for l in q(f"appInfos/{info['id']}/appInfoLocalizations")["data"]:
        a = l["attributes"]
        lines.append(f"\n== App info ({st}) [{a['locale']}]\nname: {a.get('name')}\nsubtitle: {a.get('subtitle')}")
versions = q(f"apps/{app['id']}/appStoreVersions", limit=3, **{"filter[platform]": "IOS"})["data"]
for v in versions[:2]:
    va = v["attributes"]
    tag = f"{va['versionString']}-{va['appStoreState']}"
    lines.append(f"\n\n######## Version {va['versionString']} ({va['appStoreState']}, {va.get('platform')})")
    for l in q(f"appStoreVersions/{v['id']}/appStoreVersionLocalizations")["data"]:
        a = l["attributes"]
        lines.append(f"\n== [{a['locale']}]")
        for k in ("promotionalText", "keywords", "marketingUrl", "supportUrl", "description", "whatsNew"):
            lines.append(f"\n--- {k}:\n{a.get(k)}")
        for s in q(f"appStoreVersionLocalizations/{l['id']}/appScreenshotSets")["data"]:
            kind = s["attributes"]["screenshotDisplayType"]
            shots = q(f"appScreenshotSets/{s['id']}/appScreenshots")["data"]
            lines.append(f"\n--- screenshots {kind}: {len(shots)}")
            for i, sh in enumerate(shots, 1):
                fa = sh["attributes"]
                lines.append(f"   {i}. {fa.get('fileName')}")
                if kind.startswith("APP_IPHONE"):
                    fetch(fa.get("imageAsset"), f"{OUT}/{tag}-{a['locale']}-{kind}-{i:02d}.png")
# The newest build's icon.
b = q("builds", **{"filter[app]": app["id"], "sort": "-uploadedDate", "limit": 1, "filter[preReleaseVersion.platform]": "IOS"})["data"]
if b:
    lines.append(f"\nicon token: {b[0]['attributes'].get('iconAssetToken')}")
    fetch(b[0]["attributes"].get("iconAssetToken"), f"{OUT}/icon.png", 1024, 1024)
open(f"{OUT}/listing.txt", "w", encoding="utf-8").write("\n".join(lines) + "\n")
print("\n".join(lines))
