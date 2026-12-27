#!/usr/bin/env python3
"""The version number a new TestFlight build should carry (Dec 15, 2026).

Apple closes a version to new builds once it's been sent to App Review or approved (error 90186, "The train version
'1.0.8' is closed for new build submissions"). The version used to be written into the workflow by hand and raised
after each App Store submission, so every build in between failed. This asks App Store Connect instead:

  - the newest version known (an App Store version, a TestFlight train, or FLOOR from the workflow, whichever is highest)
  - still open (no App Store version for it yet, or one still being prepared or sent back): use it
  - otherwise (waiting for review, in review, approved, on sale): the next one, 1.0.8 -> 1.0.9

Prints the version only. If App Store Connect can't be asked, prints FLOOR, so the build still runs as it used to.

  python3 next_app_version.py <bundle id> <floor version>
"""
import json
import os
import re
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(__file__))

# An App Store version in one of these states still takes new builds; any other state has closed its train.
OPEN_STATES = {"PREPARE_FOR_SUBMISSION", "DEVELOPER_REJECTED", "REJECTED", "METADATA_REJECTED", "INVALID_BINARY"}


def parse(v):
    """'1.0.8' -> (1, 0, 8); None for anything that isn't a plain dotted version."""
    v = (v or "").strip()
    if not re.fullmatch(r"\d+(\.\d+){0,2}", v):
        return None
    parts = [int(x) for x in v.split(".")]
    return tuple(parts + [0] * (3 - len(parts)))


def show(t):
    return ".".join(str(x) for x in t)


def next_version(floor, store_versions, trains):
    """floor: '1.0.8'; store_versions: [(version, state)]; trains: ['1.0.8', ...]. Returns the version to build."""
    known = [parse(floor)] + [parse(v) for v, _ in store_versions] + [parse(v) for v in trains]
    newest = max(t for t in known if t)
    states = [s for v, s in store_versions if parse(v) == newest]
    if states and not any(s in OPEN_STATES for s in states):
        return show((newest[0], newest[1], newest[2] + 1))
    return show(newest)


def main():
    bundle, floor = sys.argv[1], sys.argv[2]
    if not parse(floor):
        sys.exit(f"Not a version: {floor}")
    try:
        from apple_signing import token
        auth = token()

        def q(path, **params):
            url = "https://api.appstoreconnect.apple.com/v1/" + path + ("?" + urllib.parse.urlencode(params) if params else "")
            req = urllib.request.Request(url, headers={"Authorization": "Bearer " + auth})
            with urllib.request.urlopen(req, timeout=60) as r:
                return json.loads(r.read())

        apps = q("apps", **{"filter[bundleId]": bundle})["data"]
        if not apps:
            raise RuntimeError(f"no app with bundle id {bundle}")
        app = apps[0]["id"]
        store = q(f"apps/{app}/appStoreVersions", **{"filter[platform]": "IOS", "limit": 200})["data"]
        store_versions = [(x["attributes"].get("versionString"), x["attributes"].get("appStoreState") or x["attributes"].get("appVersionState") or "") for x in store]
        # A version sent to review closes the train of the build on it too, and that build can carry a higher number
        # than the version (Dec 27, 2026: App Store 1.0.14 went out with a 1.0.15 build, so 1.0.15 was closed while
        # nothing called 1.0.15 was on the App Store, and every new 1.0.15 build was turned away).
        for x in sorted(store, key=lambda x: parse(x["attributes"].get("versionString")) or (0, 0, 0))[-3:]:
            state = x["attributes"].get("appStoreState") or x["attributes"].get("appVersionState") or ""
            if state in OPEN_STATES:
                continue
            try:
                b = q(f"appStoreVersions/{x['id']}/build")["data"]
                train = b and q(f"builds/{b['id']}/preReleaseVersion")["data"]["attributes"].get("version")
                if train and parse(train) and parse(train) != parse(x["attributes"].get("versionString")):
                    store_versions.append((train, state))
                    print(f"App Store version {x['attributes'].get('versionString')} has a {train} build: {train} is closed too", file=sys.stderr)
            except Exception as e:  # noqa: BLE001
                print(f"(couldn't read the build on {x['attributes'].get('versionString')}: {e})", file=sys.stderr)
        pre = q("preReleaseVersions", **{"filter[app]": app, "filter[platform]": "IOS", "limit": 200})["data"]
        trains = [x["attributes"].get("version") for x in pre]
        chosen = next_version(floor, store_versions, trains)
        for v, s in sorted(store_versions, key=lambda p: parse(p[0]) or (0, 0, 0))[-3:]:
            print(f"App Store version {v}: {s}", file=sys.stderr)
        print(f"Building version {chosen}", file=sys.stderr)
        print(chosen)
    except Exception as e:  # noqa: BLE001 - never stop the build over this lookup
        print(f"::warning title=App version::Couldn't ask App Store Connect which version is open ({e}). Building {floor}.", file=sys.stderr)
        print(floor)


if __name__ == "__main__":
    main()
