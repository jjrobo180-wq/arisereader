"""Builds Ari's offline food list from USDA FoodData Central's downloads (public domain): Survey foods (FNDDS, what
people eat, with household servings), SR Legacy (including fast food and restaurant items by chain) and Foundation
foods. One line per food: name|serving|kcal|protein|carbs|fat (per serving). Run by .github/workflows/offline-foods.yml;
the file it makes goes in server/data/offlineFoods.txt."""
import io, json, re, sys, urllib.request, zipfile

PAGE = "https://fdc.nal.usda.gov/download-datasets"
KINDS = {"survey": "SurveyFoods", "sr_legacy": "SRLegacyFoods", "foundation": "FoundationFoods"}
GUESS = {
    "survey": ["FoodData_Central_survey_food_json_2024-10-31.zip", "FoodData_Central_survey_food_json_2022-10-28.zip", "FoodData_Central_survey_food_json_2021-10-28.zip"],
    "sr_legacy": ["FoodData_Central_sr_legacy_food_json_2018-04.zip", "FoodData_Central_sr_legacy_food_json_2021-10-28.zip"],
    "foundation": ["FoodData_Central_foundation_food_json_2025-04-24.zip", "FoodData_Central_foundation_food_json_2024-10-31.zip", "FoodData_Central_foundation_food_json_2024-04-18.zip"],
}


def get(url, t=300):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Arise offline foods builder)"})
    return urllib.request.urlopen(req, timeout=t).read()


def names():
    found = {}
    try:
        html = get(PAGE, 60).decode("utf-8", "ignore")
        for kind in KINDS:
            m = sorted(set(re.findall(r"FoodData_Central_%s_food_json_[0-9-]+\.zip" % kind, html)), reverse=True)
            if m:
                found[kind] = m
    except Exception as e:
        print("page:", e)
    return {k: found.get(k, []) + GUESS[k] for k in KINDS}


def tidy(s):
    s = re.sub(r"\s+", " ", s).strip()
    out = []
    for p in (x.strip() for x in s.split(",")):
        letters = re.sub(r"[^A-Za-z]", "", p)
        if letters and sum(c.isupper() for c in letters) / len(letters) > 0.6:  # "McDONALD'S", "BURGER KING"
            p = " ".join(w.capitalize() for w in p.lower().split(" "))
            p = re.sub(r"\bMc([a-z])", lambda m: "Mc" + m.group(1).upper(), p)
        out.append(p)
    s = ", ".join(x for x in out if x)
    return s[:1].upper() + s[1:]


def num(x):
    try:
        return float(x)
    except Exception:
        return None


def per100(food):
    v = {}
    for n in food.get("foodNutrients", []):
        nu = n.get("nutrient") or {}
        k, a = str(nu.get("number", "")), num(n.get("amount"))
        if a is None:
            continue
        if k in ("208", "957", "958") and str(nu.get("unitName", "")).lower() not in ("kcal", ""):
            continue
        v.setdefault(k, a)
    kcal = next((v[k] for k in ("208", "958", "957") if k in v), None)
    return kcal, v.get("203", 0), v.get("205", 0), v.get("204", 0)


def serving(food):
    ports = [p for p in (food.get("foodPortions", []) or []) if num(p.get("gramWeight"))]
    # A portion with words ("1 cheeseburger") first; one with only USDA's code for it ("1 90000") never.
    # and a normal helping (15 to 450 g) before a whole roast or a pinch.
    worded = lambda p: 0 if (p.get("portionDescription") or "").strip() and not re.search(r"not specified", p.get("portionDescription") or "", re.I) else 1
    normal = lambda p: 0 if 15 <= num(p.get("gramWeight")) <= 450 else 1
    ports = sorted(ports, key=lambda p: (normal(p), worded(p)))
    for p in ports:
        g = num(p.get("gramWeight"))
        if not g or g <= 0:
            continue
        d = (p.get("portionDescription") or "").strip()
        if not d or re.search(r"not specified", d, re.I):
            amt = num(p.get("amount")) or 1
            unit = ((p.get("measureUnit") or {}).get("name") or "").strip()
            mod = (p.get("modifier") or "").strip()
            unit = "" if unit.lower() == "undetermined" else unit
            d = " ".join(x for x in ["%g" % amt, unit, mod] if x)
        d = re.sub(r"\bRACC\b", "serving", d)
        if re.search(r"not specified", d, re.I) or re.fullmatch(r"[\d.]+( [\d.]+)?", d.strip()):
            continue
        return re.sub(r"\s+", " ", d)[:40], g
    return "100 g", 100.0


rows, seen = [], set()
for kind, files in names().items():
    data = None
    for f in files:
        try:
            data = get("https://fdc.nal.usda.gov/fdc-datasets/" + f)
            print("got", f, len(data))
            break
        except Exception as e:
            print("no", f, e)
    if not data:
        print("MISSING", kind)
        continue
    z = zipfile.ZipFile(io.BytesIO(data))
    j = json.loads(z.read([n for n in z.namelist() if n.endswith(".json")][0]))
    foods = j.get(KINDS[kind]) or next(iter(j.values()))
    n0 = len(rows)
    for food in foods:
        name = tidy(str(food.get("description", "")))
        kcal, p, c, fat = per100(food)
        if not name or kcal is None or "|" in name:
            continue
        sv, g = serving(food)
        k = g / 100.0
        if name.lower() in seen:
            continue
        seen.add(name.lower())
        rows.append("%s|%s|%d|%g|%g|%g" % (name, sv.replace("|", " "), round(kcal * k), round(p * k, 1), round(c * k, 1), round(fat * k, 1)))
    print(kind, len(rows) - n0)
if len(rows) < 5000:
    sys.exit("too few foods: %d" % len(rows))
open(sys.argv[1], "w").write("\n".join(rows) + "\n")
print("foods", len(rows))
