"""Keeps the app's station list and bundled fares in step with TDX.

    python scripts/update_stations.py fetch   download a new snapshot (needs a TDX key)
    python scripts/update_stations.py check   list what changed since the app was built
    python scripts/update_stations.py build   rewrite the generated files

A snapshot is a folder research/tdx-<date>/raw of gzipped TDX answers. check and
build use the newest one. build writes:

    lib/config/places.g.dart       every place the app offers
    assets/stations/metro.json     metro and light rail fares
    assets/stations/tra.json       TRA distances and fastest direct trains
    proxy/src/tra_stations.js      the starting stations the Worker accepts (redeploy it)

fetch reads TDX_CLIENT_ID and TDX_CLIENT_SECRET from the environment and waits
between calls, because a free key gets 5 a minute. Expect about 5 minutes.
"""

import datetime
import gzip
import heapq
import json
import math
import os
import pathlib
import re
import sys
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
RESEARCH = ROOT / "research"
PLACES = ROOT / "lib/config/places.g.dart"
ASSETS = ROOT / "assets/stations"
PROXY_STATIONS = ROOT / "proxy/src/tra_stations.js"

# The Maokong Gondola (TRTCMG) is left out: TDX lists NT$180 for every trip.
METRO = ["TRTC", "NTMC", "TYMC", "NTDLRT", "NTALRT", "TMRT", "KRTC", "KLRT"]

# Priced by TDX but not a stop anyone can travel to.
SKIP_TRA = {"5998"}

# TRA train types that cost the Tze-Chiang fare: Taroko, Puyuma, Tze-Chiang, EMU3000.
EXPRESS_TYPES = {"1", "2", "3", "11"}
LOCAL_TYPES = {"5", "6", "10"}

CITIES = {
    "臺北市": ("Taipei", "台北"), "新北市": ("New Taipei", "新北"), "基隆市": ("Keelung", "基隆"),
    "桃園市": ("Taoyuan", "桃園"), "新竹市": ("Hsinchu", "新竹"), "新竹縣": ("Hsinchu", "新竹"),
    "苗栗縣": ("Miaoli", "苗栗"), "臺中市": ("Taichung", "台中"), "彰化縣": ("Changhua", "彰化"),
    "南投縣": ("Nantou", "南投"), "雲林縣": ("Yunlin", "雲林"), "嘉義市": ("Chiayi", "嘉義"),
    "嘉義縣": ("Chiayi", "嘉義"), "臺南市": ("Tainan", "台南"), "高雄市": ("Kaohsiung", "高雄"),
    "屏東縣": ("Pingtung", "屏東"), "臺東縣": ("Taitung", "台東"), "花蓮縣": ("Hualien", "花蓮"),
    "宜蘭縣": ("Yilan", "宜蘭"),
}

# The 13 places the app had before 2026-12-17. Saved routes store these names,
# so never rename or remove one. They stand for a whole city, so a code here may
# belong to a station that is also a place of its own (e.g. THSR:1070).
# The first code gives the map position.
CITY_PLACES = [
    ("city_taipei", "Taipei", "台北", "臺北市", ["TRA:1000", "THSR:1000", "TRTC:BL12", "TRTC:R10", "TYMC:A1"]),
    ("city_keelung", "Keelung", "基隆", "基隆市", ["TRA:0900"]),
    ("city_banqiao", "Banqiao", "板橋", "新北市", ["TRA:1020", "THSR:1010", "TRTC:BL07", "NTMC:Y16"]),
    ("city_new_taipei", "New Taipei", "新北", "新北市", ["TRA:1020", "THSR:1010", "TRTC:BL07", "NTMC:Y16"]),
    ("city_taoyuan", "Taoyuan", "桃園", "桃園市", ["TRA:1080", "THSR:1020"]),
    ("city_hsinchu", "Hsinchu", "新竹", "新竹市", ["TRA:1210", "THSR:1030"]),
    ("city_miaoli", "Miaoli", "苗栗", "苗栗縣", ["TRA:3160", "THSR:1035"]),
    ("city_taichung", "Taichung", "台中", "臺中市", ["TRA:3300", "THSR:1040"]),
    ("city_changhua", "Changhua", "彰化", "彰化縣", ["TRA:3360", "THSR:1043"]),
    ("city_yunlin", "Yunlin", "雲林", "雲林縣", ["TRA:3470", "THSR:1047"]),
    ("city_chiayi", "Chiayi", "嘉義", "嘉義市", ["TRA:4080", "THSR:1050"]),
    ("city_tainan", "Tainan", "台南", "臺南市", ["TRA:4220", "THSR:1060"]),
    ("city_kaohsiung", "Kaohsiung", "高雄", "高雄市", ["TRA:4400", "THSR:1070", "KRTC:R11"]),
]
# Stations with no place of their own, because a city place above is them.
CITY_OWNS = {
    "TRA:1000", "THSR:1000", "TRTC:BL12", "TRTC:R10", "TYMC:A1", "TRA:0900", "TRA:1020", "THSR:1010",
    "TRTC:BL07", "NTMC:Y16", "TRA:1080", "TRA:1210", "TRA:3160", "TRA:3300", "TRA:3360", "TRA:4080",
    "TRA:4220", "TRA:4400", "KRTC:R11",
}

# Stations that are one place although TDX names them differently.
JOINED = [
    ("TRA:1194", "THSR:1030"), ("TRA:3150", "THSR:1035"), ("TRA:3340", "THSR:1040"), ("TRA:3340", "TMRT:G17"),
    ("TRA:4272", "THSR:1060"), ("TRA:4340", "THSR:1070"), ("TRA:4340", "KRTC:R16"), ("THSR:1020", "TYMC:A18"),
    ("TRA:4370", "KLRT:C20"), ("TRA:4320", "KRTC:R23"),
]
SAME_PLACE_KM = 0.7

# Names by a place's first code, where TDX's own name is unclear or misspelled.
NAMES = {
    "THSR:1020": ("HSR Taoyuan", "高鐵桃園"), "THSR:1043": ("HSR Changhua", "高鐵彰化"),
    "THSR:1047": ("HSR Yunlin", "高鐵雲林"), "THSR:1050": ("HSR Chiayi", "高鐵嘉義"),
    "TRA:1194": ("Liujia (HSR Hsinchu)", "六家（高鐵新竹）"), "TRA:3150": ("Fengfu (HSR Miaoli)", "豐富（高鐵苗栗）"),
    "TRA:3340": ("Xinwuri (HSR Taichung)", "新烏日（高鐵台中）"), "TRA:4272": ("Shalun (HSR Tainan)", "沙崙（高鐵台南）"),
    "TRA:4340": ("Xinzuoying (HSR Zuoying)", "新左營（高鐵左營）"), "TRA:1100": ("Zhongli", "中壢"),
    "TRA:7170": ("Zhongli", "中里"), "TRA:4420": ("Science and Technology Museum", "科工館"),
    "TRTC:O52": ("St. Ignatius High School", "徐匯中學"), "KLRT:C31": ("St. Joseph Hospital", "聖功醫院"),
    "TRA:4370": ("TRA Museum of Fine Arts", "台鐵美術館"),
    "KLRT:C27": ("Wanzihnei (Dashun Dingshan)", "灣仔內（大順鼎山）"),
}

CITY_ORDER = {en: i for i, en in enumerate(dict.fromkeys(en for en, _ in CITIES.values()))}


# ------------------------------------------------------------------ snapshots


def snapshots():
    return sorted(p for p in RESEARCH.glob("tdx-????-??-??") if (p / "raw").is_dir())


def load(snapshot, name):
    data = json.loads(gzip.decompress((snapshot / "raw" / f"{name}.json.gz").read_bytes()))
    return data if isinstance(data, list) else next(v for v in data.values() if isinstance(v, list))


def stations(snapshot):
    """{code: {zh, en, city, lat, lng}} for every station the app can price."""
    priced = {r["DestinationStationID"] for r in load(snapshot, "tra_odfare_from_1000")} | {"1000"}
    out = {}
    for system in ["THSR", "TRA", *METRO]:
        name = f"{system.lower()}_station" if system in ("THSR", "TRA") else f"metro_{system.lower()}_station"
        for s in load(snapshot, name):
            sid = s["StationID"]
            if system == "TRA" and (sid not in priced or sid in SKIP_TRA):
                continue
            pos = s["StationPosition"]
            out[f"{system}:{sid}"] = {
                "zh": s["StationName"]["Zh_tw"], "en": s["StationName"]["En"], "city": s["LocationCity"],
                "lat": round(pos["PositionLat"], 5), "lng": round(pos["PositionLon"], 5),
            }
    return out


# --------------------------------------------------------------------- places


def km_between(a, b):
    p, q = math.radians(a["lat"]), math.radians(b["lat"])
    h = math.sin((q - p) / 2) ** 2 + math.cos(p) * math.cos(q) * math.sin(math.radians(b["lng"] - a["lng"]) / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def clean_zh(name):
    name = name.replace("臺", "台").strip()
    return re.sub(r"(火車站|車站|總站|站)$", lambda m: "總站" if m[0] == "總站" else "", name) or name


def clean_en(name):
    return re.sub(r"(?<!Main) Station$", "", name.strip())


def build_places(all_stations):
    parent = {c: c for c in all_stations if c not in CITY_OWNS}

    def root(c):
        while parent[c] != c:
            c = parent[c]
        return c

    codes = list(parent)
    for i, a in enumerate(codes):
        for b in codes[i + 1:]:
            x, y = all_stations[a], all_stations[b]
            if clean_zh(x["zh"]) == clean_zh(y["zh"]) and km_between(x, y) < SAME_PLACE_KM:
                parent[root(b)] = root(a)
    for a, b in JOINED:
        parent[root(b)] = root(a)

    rank = {s: i for i, s in enumerate(["TRA", "THSR", *METRO])}
    groups = {}
    for c in codes:
        groups.setdefault(root(c), []).append(c)

    places = []
    for group in groups.values():
        group.sort(key=lambda c: rank[c.split(":")[0]])
        first = all_stations[group[0]]
        en, zh = NAMES.get(group[0], (clean_en(first["en"]), clean_zh(first["zh"])))
        places.append(place(group[0].lower().replace(":", "_"), group[0].lower(), en, zh, first["city"], group, all_stations))

    # A name used twice gets its city, in the language where it clashes.
    cities = [place(i, en, en, zh, city, codes, all_stations) for i, en, zh, city, codes in CITY_PLACES]
    for field, city, fmt in [("en", "cityEn", "{} ({})"), ("zh", "cityZh", "{}（{}）")]:
        count = {}
        for p in places + cities:
            count[p[field].lower()] = count.get(p[field].lower(), 0) + 1
        for p in places:
            if count[p[field].lower()] > 1:
                p[field] = fmt.format(p[field], p[city])

    places.sort(key=lambda p: (CITY_ORDER[p["cityEn"]], p["en"].lower()))
    # City places last: a station's own place wins when a code is looked up.
    return places + cities


def place(pid, token, en, zh, city, codes, all_stations):
    first = all_stations[codes[0]]
    shown = {squash(en), squash(zh)}
    aliases = []
    for c in codes:
        if pid.startswith("city_") and c not in CITY_OWNS:
            continue  # that station has its own place, and its name belongs there
        names = [all_stations[c]["en"], all_stations[c]["zh"].replace("臺", "台")]
        if c.startswith("THSR:"):
            names += [f"HSR {names[0]}", f"高鐵{names[1]}"]
        for name in names:
            if squash(name) not in shown and not name.endswith(("_Taoyuan", "_Yilan")):
                shown.add(squash(name))
                aliases.append(name)
    city_en, city_zh = CITIES[city]
    return {"id": pid, "token": token, "en": en, "zh": zh, "cityEn": city_en, "cityZh": city_zh,
            "codes": codes, "aliases": aliases, "lat": first["lat"], "lng": first["lng"]}


def squash(name):
    """How the app compares names while searching: see LocationService._normalize."""
    name = re.sub(r"[\W_]+", "", name.lower())
    return re.sub(r"(station|車站|站)$", "", name) or name


def dart(value):
    return "'" + value.replace("\\", "\\\\").replace("'", "\\'").replace("$", "\\$") + "'"


def write_places(snapshot, places, all_stations):
    hsr = sorted((c for c in all_stations if c.startswith("THSR:")))
    km, line = 0.0, {}
    for i, c in enumerate(hsr):
        km += km_between(all_stations[hsr[i - 1]], all_stations[c]) if i else 0
        line[c.split(":")[1]] = round(km)

    out = [
        "// Generated by scripts/update_stations.py. Do not edit by hand.",
        f"// Built from research/{snapshot.name}.",
        "",
        "import 'package:taiwan_fare_finder/models/location.dart';",
        "",
        "/// The day the station list and metro fares were downloaded from TDX.",
        f"const String stationDataDate = '{snapshot.name[4:]}';",
        "",
        "/// Distance along the HSR line from Nangang, in km, by station ID.",
        "const Map<String, int> hsrLineKm = {",
        *[f"  {dart(k)}: {v}," for k, v in line.items()],
        "};",
        "",
        "/// Cities in the order the place picker lists them.",
        f"const List<String> cityOrder = [{', '.join(dart(c) for c in CITY_ORDER)}];",
        "",
        "const List<Location> places = [",
    ]
    for p in places:
        fields = [f"id: {dart(p['id'])}", f"queryToken: {dart(p['token'])}", f"nameEn: {dart(p['en'])}",
                  f"nameZhHant: {dart(p['zh'])}", f"cityEn: {dart(p['cityEn'])}", f"cityZhHant: {dart(p['cityZh'])}",
                  f"lat: {p['lat']}", f"lng: {p['lng']}", f"codes: [{', '.join(dart(c) for c in p['codes'])}]"]
        if p["aliases"]:
            fields.append(f"aliases: [{', '.join(dart(a) for a in p['aliases'])}]")
        out.append(f"  Location({', '.join(fields)}),")
    out += ["];", ""]
    PLACES.write_text("\n".join(out), encoding="utf-8", newline="\n")


# --------------------------------------------------------------------- assets


def cell(value):
    """Two base-36 digits, so the app can read one cell without decoding a table."""
    if not 0 <= value < 1296:
        raise ValueError(f"{value} does not fit in two base-36 digits")
    digits = "0123456789abcdefghijklmnopqrstuvwxyz"
    return digits[value // 36] + digits[value % 36]


def grid(ids, get):
    """One string per origin; 00 means unknown."""
    return ["".join(cell(0 if a == b else get(a, b) or 0) for b in ids) for a in ids]


def write_asset(name, data):
    ASSETS.mkdir(parents=True, exist_ok=True)
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
    (ASSETS / name).write_text(text, encoding="utf-8", newline="\n")


def write_metro(snapshot, all_stations):
    systems = {}
    for system in METRO:
        ids = [c.split(":")[1] for c in all_stations if c.startswith(f"{system}:")]
        tiers, rows = [], {}
        for r in load(snapshot, f"metro_{system.lower()}_odfare"):
            # A single ticket (TicketType 1) by FareClass: 1 adult, 2 student, 3 child, 4 senior.
            price = {f["FareClass"]: f["Price"] for f in r["Fares"] if f["TicketType"] == 1}
            if not price.get(1):
                continue
            tier = [price[1], price.get(2), price.get(3), price.get(4)]
            if tier not in tiers:
                tiers.append(tier)
            rows[r["OriginStationID"], r["DestinationStationID"]] = (
                tiers.index(tier) + 1, round((r.get("TravelDistance") or 0) * 10), r.get("TravelTime") or 0)
        systems[system] = {"stations": ids, "tiers": tiers}
        for i, field in enumerate(["tier", "km10", "minutes"]):
            table = grid(ids, lambda a, b: rows.get((a, b), (0, 0, 0))[i])
            if any(row.strip("0") for row in table):
                systems[system][field] = table
    write_asset("metro.json", {"date": snapshot.name[4:], "systems": systems})


def rail_km(snapshot):
    """Shortest distance along TRA track between every two stations."""
    edges = {}
    for line in load(snapshot, "tra_station_of_line"):
        stops = line["Stations"]
        for a, b in zip(stops, stops[1:]):
            d = abs(b["TraveledDistance"] - a["TraveledDistance"])
            edges.setdefault(a["StationID"], []).append((b["StationID"], d))
            edges.setdefault(b["StationID"], []).append((a["StationID"], d))
    out = {}
    for start in edges:
        best, queue = {}, [(0.0, start)]
        while queue:
            d, at = heapq.heappop(queue)
            if at in best:
                continue
            best[at] = d
            for to, step in edges[at]:
                if to not in best:
                    heapq.heappush(queue, (d + step, to))
        out[start] = best
    return out


def write_tra(snapshot, all_stations):
    ids = [c.split(":")[1] for c in all_stations if c.startswith("TRA:")]
    minutes = {"express": {}, "local": {}}
    express = set()

    def clock(text):
        h, m = text.split(":")
        return int(h) * 60 + int(m)

    for t in load(snapshot, "tra_timetable"):
        t = t["GeneralTimetable"]
        kind = t["GeneralTrainInfo"]["TrainTypeCode"]
        which = "express" if kind in EXPRESS_TYPES else "local" if kind in LOCAL_TYPES else None
        if which is None:
            continue
        stops = t["StopTimes"]
        if which == "express":
            express.update(s["StationID"] for s in stops)
        for i, a in enumerate(stops):
            for b in stops[i + 1:]:
                pair = a["StationID"], b["StationID"]
                took = (clock(b["ArrivalTime"]) - clock(a["DepartureTime"])) % 1440
                if took and took < minutes[which].get(pair, 1440):
                    minutes[which][pair] = took

    km = rail_km(snapshot)
    write_asset("tra.json", {
        "date": snapshot.name[4:],
        "stations": ids,
        "express": [i for i in ids if i in express],
        "km": grid(ids, lambda a, b: max(1, round(km[a][b]))),
        "expressMinutes": grid(ids, lambda a, b: minutes["express"].get((a, b))),
        "localMinutes": grid(ids, lambda a, b: minutes["local"].get((a, b))),
    })


def write_proxy(all_stations):
    """The starting stations the Worker accepts, so made-up IDs can't use up the TDX quota."""
    ids = [c.split(":")[1] for c in all_stations if c.startswith("TRA:")]
    lines = [" ".join(ids[i:i + 16]) for i in range(0, len(ids), 16)]
    PROXY_STATIONS.write_text("\n".join([
        "// Generated by scripts/update_stations.py. Do not edit by hand.",
        "// Redeploy the Worker when this changes, or new stations get no live fares.",
        "export const TRA_STATIONS = new Set(",
        "  `",
        *[f"  {line}" for line in lines],
        "  `.trim().split(/\\s+/),",
        ");",
        "",
    ]), encoding="utf-8", newline="\n")


# ------------------------------------------------------------------- commands


def build():
    snapshot = snapshots()[-1]
    all_stations = stations(snapshot)
    places = build_places(all_stations)
    missing = set(all_stations) - {c for p in places for c in p["codes"]}
    tokens = [p["token"].lower() for p in places]
    assert not missing, f"stations without a place: {missing}"
    assert len(tokens) == len(set(tokens)), "two places share a token"
    for field in ("en", "zh"):
        names = [p[field] for p in places]
        assert len(names) == len(set(names)), f"two places share a name: {[n for n in names if names.count(n) > 1]}"
    write_places(snapshot, places, all_stations)
    write_metro(snapshot, all_stations)
    write_tra(snapshot, all_stations)
    write_proxy(all_stations)
    print(f"{len(places)} places from {len(all_stations)} stations, {snapshot.name}")
    for path in [PLACES, *sorted(ASSETS.glob("*.json")), PROXY_STATIONS]:
        print(f"  {path.relative_to(ROOT)}  {path.stat().st_size // 1024} KB")


def check():
    built = re.search(r"research/(tdx-[\d-]+)", PLACES.read_text(encoding="utf-8"))[1]
    old, new = RESEARCH / built, snapshots()[-1]
    if old.name == new.name:
        print(f"The app is built from the newest snapshot ({new.name}). Run fetch to download today's data.")
        return
    a, b = stations(old), stations(new)
    for c in sorted(b.keys() - a.keys()):
        print(f"new      {c}  {b[c]['zh']}  {b[c]['en']}")
    for c in sorted(a.keys() - b.keys()):
        print(f"closed   {c}  {a[c]['zh']}  {a[c]['en']}")
    for c in sorted(a.keys() & b.keys()):
        if (a[c]["zh"], a[c]["en"]) != (b[c]["zh"], b[c]["en"]):
            print(f"renamed  {c}  {a[c]['zh']} {a[c]['en']}  ->  {b[c]['zh']} {b[c]['en']}")
    for system in METRO:
        def adult(snapshot):
            return {(r["OriginStationID"], r["DestinationStationID"]): f["Price"]
                    for r in load(snapshot, f"metro_{system.lower()}_odfare") for f in r["Fares"]
                    if f["FareClass"] == 1 and f["TicketType"] == 1}
        x, y = adult(old), adult(new)
        changed = sum(1 for k in x.keys() & y.keys() if x[k] != y[k])
        if changed or x.keys() != y.keys():
            print(f"fares    {system}: {changed} changed, {len(y.keys() - x.keys())} added, {len(x.keys() - y.keys())} gone")
    print(f"Compared {old.name} (in the app) with {new.name}. Run build to update the app.")


def fetch():
    key, secret = os.environ.get("TDX_CLIENT_ID"), os.environ.get("TDX_CLIENT_SECRET")
    if not key or not secret:
        sys.exit("Set TDX_CLIENT_ID and TDX_CLIENT_SECRET first (tdx.transportdata.tw, 會員中心, API 金鑰).")
    form = urllib.parse.urlencode({"grant_type": "client_credentials", "client_id": key, "client_secret": secret})
    auth = "https://tdx.transportdata.tw/auth/realms/TDXConnect/protocol/openid-connect/token"
    with urllib.request.urlopen(urllib.request.Request(auth, form.encode()), timeout=30) as r:
        token = json.load(r)["access_token"]

    wanted = {
        "thsr_station": "v2/Rail/THSR/Station",
        "tra_station": "v2/Rail/TRA/Station",
        "tra_station_of_line": "v2/Rail/TRA/StationOfLine",
        "tra_timetable": "v2/Rail/TRA/GeneralTimetable",
        "tra_odfare_from_1000": "v2/Rail/TRA/ODFare?$filter=" + urllib.parse.quote("OriginStationID eq '1000'"),
    }
    for system in METRO:
        wanted[f"metro_{system.lower()}_station"] = f"v2/Rail/Metro/Station/{system}"
        wanted[f"metro_{system.lower()}_odfare"] = f"v2/Rail/Metro/ODFare/{system}"

    answers = {}
    for i, (name, path) in enumerate(wanted.items()):
        if i:
            time.sleep(13)
        url = f"https://tdx.transportdata.tw/api/basic/{path}{'&' if '?' in path else '?'}$format=JSON"
        request = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}", "Accept-Encoding": "gzip"})
        with urllib.request.urlopen(request, timeout=120) as r:
            body = r.read()
            if r.headers.get("Content-Encoding") == "gzip":
                body = gzip.decompress(body)
        if not json.loads(body):
            sys.exit(f"{name}: TDX sent an empty answer. Nothing was saved.")
        answers[name] = body
        print(f"{i + 1}/{len(wanted)} {name}")

    # Saved only when every download worked, so check and build never see half.
    raw = RESEARCH / f"tdx-{datetime.date.today()}" / "raw"
    raw.mkdir(parents=True, exist_ok=True)
    for name, body in answers.items():
        (raw / f"{name}.json.gz").write_bytes(gzip.compress(body, mtime=0))
    print(f"Saved to {raw.relative_to(ROOT)}. Next: check, then build.")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    commands = {"fetch": fetch, "check": check, "build": build}
    if len(sys.argv) != 2 or sys.argv[1] not in commands:
        sys.exit(__doc__)
    commands[sys.argv[1]]()
