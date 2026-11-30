"""Sets up the Arise Credits packs as consumable in-app purchases in App Store Connect (shared/creatorStore.ts
CREDIT_PACKS): <bundle>.credits.500 at $4.99, <bundle>.credits.1000 at $9.99 and <bundle>.credits.2500 at
$24.99 in the US (Apple's matching price everywhere else), with English names, descriptions and availability in
every country. Credits buy plugins people make and sell in the Plugin Gallery. Safe to run again: it only adds
what's missing.

Left for the App Store Connect website (the API can't): the review screenshot for the first submission, and
adding the packs to the next app version for review. Run by credit-packs-iap.yml.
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
APPS = [b for b in os.environ.get("APPS", "com.arisereader.arisetodo").split() if b]
PACKS = [("500", "4.99"), ("1000", "9.99"), ("2500", "24.99")]
REVIEW_NOTE = ("Arise Credits buy plugins that other people made and sell in the Plugin Gallery (a checklist, a "
               "tracker, a list of ideas). Sign in with the review account, open the Plugin Gallery, tap Credits, buy "
               "a pack, then open any plugin From creators and tap Get.")


def api(path, body=None, method=None):
    url = path if path.startswith("https://") else "https://api.appstoreconnect.apple.com/" + (path if path.startswith("v") else "v1/" + path)
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, method=method or ("POST" if body is not None else "GET"),
                                 headers={"Authorization": "Bearer " + AUTH, "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            raw = r.read()
            return json.loads(raw) if raw else {}
    except urllib.error.HTTPError as e:
        text = e.read().decode(errors="replace")
        raise RuntimeError(f"{e.code} {method or ('POST' if body is not None else 'GET')} {path.split('?')[0]}: {text[:700]}")


def q(path, **params):
    return api(path + ("?" + urllib.parse.urlencode(params) if params else ""))


def every(path, **params):
    out, page = [], q(path, **params)
    while True:
        out += page.get("data", [])
        nxt = page.get("links", {}).get("next")
        if not nxt:
            return out
        page = api(nxt)


def rel(kind, id_):
    return {"data": {"type": kind, "id": id_}}


def pack(bundle, app_id, have, credits, price):
    product_id = f"{bundle}.credits.{credits}"
    name = f"{credits} Arise Credits"
    iap = next((p for p in have if p["attributes"].get("productId") == product_id), None)
    if not iap:
        iap = api("v2/inAppPurchases", {"data": {"type": "inAppPurchases", "attributes": {
            "name": name, "productId": product_id, "inAppPurchaseType": "CONSUMABLE", "reviewNote": REVIEW_NOTE, "familySharable": False,
        }, "relationships": {"app": rel("apps", app_id)}}})["data"]
        print(f"ok   {bundle}: made {product_id}")
    iid = iap["id"]

    if not every(f"v2/inAppPurchases/{iid}/inAppPurchaseLocalizations"):
        api("inAppPurchaseLocalizations", {"data": {"type": "inAppPurchaseLocalizations", "attributes": {
            "locale": "en-US", "name": name, "description": "Buy plugins people make in the Plugin Gallery."}, "relationships": {"inAppPurchaseV2": rel("inAppPurchases", iid)}}})
        print(f"ok   {bundle}: {product_id} name and description")

    try:
        q(f"v2/inAppPurchases/{iid}/iapPriceSchedule")
        have_price = True
    except RuntimeError:
        have_price = False
    if not have_price:
        points = every(f"v2/inAppPurchases/{iid}/pricePoints", **{"filter[territory]": "USA", "limit": 200})
        us = next((p for p in points if p["attributes"].get("customerPrice") == price), None)
        if not us:
            print(f"FAIL {bundle}: no US price point of ${price}"); return False
        api("inAppPurchasePriceSchedules", {"data": {"type": "inAppPurchasePriceSchedules", "relationships": {
            "inAppPurchase": rel("inAppPurchases", iid), "baseTerritory": rel("territories", "USA"),
            "manualPrices": {"data": [{"type": "inAppPurchasePrices", "id": "${base}"}]}}},
            "included": [{"type": "inAppPurchasePrices", "id": "${base}", "attributes": {"startDate": None}, "relationships": {
                "inAppPurchaseV2": rel("inAppPurchases", iid), "inAppPurchasePricePoint": rel("inAppPurchasePricePoints", us["id"])}}]})
        print(f"ok   {bundle}: {product_id} is ${price} in the US (Apple matches it elsewhere)")

    try:
        q(f"v2/inAppPurchases/{iid}/inAppPurchaseAvailability")
        have_avail = True
    except RuntimeError:
        have_avail = False
    if not have_avail:
        territories = [t["id"] for t in every("territories", limit=200)]
        api("inAppPurchaseAvailabilities", {"data": {"type": "inAppPurchaseAvailabilities", "attributes": {"availableInNewTerritories": True}, "relationships": {
            "inAppPurchase": rel("inAppPurchases", iid), "availableTerritories": {"data": [{"type": "territories", "id": t} for t in territories]}}}})
        print(f"ok   {bundle}: {product_id} available in {len(territories)} countries")

    state = q(f"v2/inAppPurchases/{iid}")["data"]["attributes"].get("state")
    print(f"ok   {bundle}: {product_id} is {state}")
    return True


def setup(bundle):
    apps = q("apps", **{"filter[bundleId]": bundle}).get("data", [])
    if not apps:
        print(f"FAIL {bundle}: no app with this bundle id in App Store Connect"); return False
    app_id = apps[0]["id"]
    have = every(f"apps/{app_id}/inAppPurchasesV2", limit=200)
    ok = True
    for credits, price in PACKS:
        try:
            ok = pack(bundle, app_id, have, credits, price) and ok
        except Exception as e:  # report each pack
            print(f"FAIL {bundle} {credits}: {e}"); ok = False
    return ok


ok = True
for b in APPS:
    try:
        ok = setup(b) and ok
    except Exception as e:  # report each app
        print(f"FAIL {b}: {e}"); ok = False
sys.exit(0 if ok else 1)
