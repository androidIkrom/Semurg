"""Entity resolution: source records -> ontology objects, links and events.

Persons are anchored on the population register (aholi). Records from other sources are matched by, in order:
PINFL, passport number, then normalized name tokens (order-free, patronymic dropped, any alphabet or Cyrillic)
plus birth date, then name tokens plus birth year. A name match must be unique; ambiguous or unmatched records
become their own person objects, so a wrong merge is never forced.
"""

from __future__ import annotations

from collections import defaultdict

from .activity import CRIME_LABEL
from .generate import aholi, avto, bank, chegara, ishlar, kamera, mahalla, mobil, murojaat
from .normalize import normalize
from .ontology import Ontology, mask_card, mask_phone, mask_pinfl, prov
from .world import World

SOURCES = [aholi, avto, mobil, ishlar, murojaat, kamera, bank, chegara, mahalla]
STATUS_UZ = {"open": "Tergovda", "suspended": "Töxtatilgan", "closed": "Yopilgan", "court": "Sudda"}
CAP_EVENTS = {"vehicle": 120, "camera": 40, "phone": 80, "card": 80}
CAP_ORDINARY = 5  # objects not tied to a case, complaint or scenario keep only their latest events


def name_key(name: str | None) -> str | None:
    if not name:
        return None
    words = name.replace(",", " ").split()
    toks = [normalize(x) for x in words]
    out = []
    skip = False
    for i in range(len(toks) - 1, -1, -1):
        if skip:
            skip = False
            continue
        if toks[i] in ("ogli", "qizi", "ugli"):
            skip = True
            continue
        out.append(toks[i])
    out = [t for t in out if t]
    if len(out) < 2:
        return None
    return "|".join(sorted(out[-2:]))


def dmy_to_iso(s: str) -> str:
    d, m, y = s.split(".")
    return f"{y}-{m}-{d}"


class PersonIndex:
    def __init__(self) -> None:
        self.pinfl: dict[str, str] = {}
        self.passport: dict[str, str] = {}
        self.name_date: dict[tuple[str, str], list[str]] = defaultdict(list)
        self.name_year: dict[tuple[str, int], list[str]] = defaultdict(list)

    def add(self, oid: str, pinfl: str, passport: str, name: str, birth_iso: str) -> None:
        self.pinfl[pinfl] = oid
        self.passport[passport] = oid
        k = name_key(name)
        self.name_date[(k, birth_iso)].append(oid)
        self.name_year[(k, int(birth_iso[:4]))].append(oid)

    def find(self, name=None, pinfl=None, passport=None, birth_iso=None, birth_year=None) -> tuple[str | None, str]:
        if pinfl and pinfl in self.pinfl:
            return self.pinfl[pinfl], "pinfl"
        if passport and passport in self.passport:
            return self.passport[passport], "passport"
        k = name_key(name)
        if k and birth_iso:
            c = self.name_date.get((k, birth_iso), [])
            if len(c) == 1:
                return c[0], "name+birthDate"
            if len(c) > 1:
                return None, "ambiguous"
        if k and birth_year:
            c = self.name_year.get((k, int(birth_year)), [])
            if len(c) == 1:
                return c[0], "name+birthYear"
            if len(c) > 1:
                return None, "ambiguous"
        return None, "none"


class Resolver:
    def __init__(self, w: World) -> None:
        self.w = w
        self.o = Ontology()
        self.idx = PersonIndex()
        self.truth_hits = defaultdict(int)  # method -> correct/incorrect counts (tests only)
        self.unresolved = 0
        self.source_counts: dict[str, int] = defaultdict(int)
        self.dist = {d["id"]: d for d in w.districts}
        self.mah = {m.id: m for m in w.mahallas}
        self.cam_geo: dict[str, tuple[float, float]] = {}
        self.cam_name: dict[str, str] = {}
        self.extra_interest: set[str] = set()

    # person resolution shared by all sources
    def person(self, src: str, rid: str, field: str, raw_name: str | None, truth: str | None = None, **keys) -> str:
        o = self.o
        o.records_in["person"] += 1
        oid, method = self.idx.find(name=raw_name, **keys)
        if truth is not None:
            self.truth_hits[(method, oid == f"person:{truth}" if oid else None)] += 1
        p = prov(src, rid, field, raw_name)
        if oid is None:
            self.unresolved += 1
            oid = f"person:U{src}-{rid}"
            o.obj(oid, "person", raw_name or "Nomaʼlum şaxs", subtitle="Aholi reyestrida topilmadi")
            if raw_name:
                o.prop(oid, "fullName", raw_name, p)
        o.merge(oid, p)
        if raw_name:
            o.prop(oid, "fullName", raw_name, p)
            o.variants[oid].append((src, raw_name))
        return oid

    def run(self) -> Ontology:
        self._mahalla()
        self._aholi()
        self._avto()
        self._mobil()
        self._bank()
        self._kamera()
        self._ishlar()
        self._murojaat()
        self._chegara()
        # high-volume feeds last: by now we know which objects are tied to a case, complaint or watch-list, so
        # timelines of all other objects are capped while they are filled (memory at full scale)
        self.o.set_caps(self._interest(), CAP_EVENTS, CAP_ORDINARY)
        self._cdr()
        self._transfers()
        self._passes()
        return self.o

    def _interest(self) -> set[str]:
        o = self.o
        interest: set[str] = set(self.extra_interest)
        for (a, b, t) in o.links:
            if t in ("suspect_in", "victim_in", "witness_in", "mentioned_in", "co_located") and \
                    (b.startswith("case:") or b.startswith("complaint:")):
                interest.add(a)
        for (a, b, t) in list(o.links):
            if t in ("owns", "uses_phone", "holds_card") and a in interest:
                interest.add(b)
        return interest

    def _geo_attrs(self, mahalla_id: str) -> dict:
        m = self.mah[mahalla_id]
        return {"regionId": m.regionId, "districtId": m.districtId, "mahallaId": m.id}

    def _mahalla(self) -> None:
        o = self.o
        for r in mahalla.records(self.w):
            self.source_counts["mahalla"] += 1
            oid = f"mahalla:{r['mfy_id']}"
            d = self.dist[r["tuman"]]
            o.records_in["mahalla"] += 1
            o.obj(oid, "mahalla", r["nomi"], subtitle=d["name"], geo=r["markaz"], regionId=r["viloyat"],
                  districtId=r["tuman"], mahallaId=r["mfy_id"])
            base = lambda f, v: prov("mahalla", r["_id"], f, v)  # noqa: E731
            o.merge(oid, base(None, None))
            o.prop(oid, "name", r["nomi"], base("nomi", r["nomi"]))
            o.prop(oid, "district", d["name"], base("tuman", r["tuman"]))
            o.prop(oid, "population", r["aholi_soni"], base("aholi_soni", r["aholi_soni"]))
            o.prop(oid, "youthNoWork", f"{r['yoshlar_ishsiz_ulushi'] * 100:.1f} %".replace(".", ","),
                   base("yoshlar_ishsiz_ulushi", r["yoshlar_ishsiz_ulushi"]))
            o.prop(oid, "probation", r["probatsiya"], base("probatsiya", r["probatsiya"]))
            o.prop(oid, "convicted", r["sudlanganlar"], base("sudlanganlar", r["sudlanganlar"]))

    def _aholi(self) -> None:
        o = self.o
        households: dict[str, list[str]] = defaultdict(list)
        for r in aholi.records(self.w):
            self.source_counts["aholi"] += 1
            oid = f"person:{r['JSHSHIR']}"
            full = f"{r['ISM']} {r['FAMILIYA']}"
            birth = dmy_to_iso(r["TUG_SANA"])
            m = self.mah[r["MFY_KOD"]]
            o.records_in["person"] += 1
            o.obj(oid, "person", full, subtitle=f"{birth[:4]} y.t., {self.dist[m.districtId]['name']}, {m.name}",
                  geo=r["GEO"], **self._geo_attrs(m.id))
            P = lambda f, v: prov("aholi", r["_id"], f, v)  # noqa: E731
            o.merge(oid, P(None, None))
            o.prop(oid, "fullName", full, P("FAMILIYA+ISM", f"{r['FAMILIYA']} {r['ISM']}"))
            o.variants[oid].append(("aholi", f"{r['FAMILIYA']} {r['ISM']} {r['OTASINING_ISMI']}"))
            o.prop(oid, "patronymic", r["OTASINING_ISMI"], P("OTASINING_ISMI", r["OTASINING_ISMI"]))
            o.prop(oid, "birthDate", birth, P("TUG_SANA", r["TUG_SANA"]))
            o.prop(oid, "pinfl", r["JSHSHIR"], P("JSHSHIR", r["JSHSHIR"]), sensitive=True,
                   display=mask_pinfl(r["JSHSHIR"]))
            o.prop(oid, "passport", r["PASPORT"], P("PASPORT", r["PASPORT"]), sensitive=True,
                   display=r["PASPORT"][:2] + "*****" + r["PASPORT"][-2:])
            o.prop(oid, "address", r["MANZIL"], P("MANZIL", r["MANZIL"]))
            self.idx.add(oid, r["JSHSHIR"], r["PASPORT"], full, birth)
            aid = r["MANZIL_ID"]
            o.records_in["address"] += 1
            o.obj(aid, "address", r["MANZIL"], subtitle=self.dist[m.districtId]["name"], geo=r["GEO"],
                  **self._geo_attrs(m.id))
            o.merge(aid, P("MANZIL", None))
            o.prop(aid, "address", r["MANZIL"], P("MANZIL", r["MANZIL"]))
            o.link(oid, aid, "lives_at", P("MANZIL", r["MANZIL"]))
            if len(households[aid]) == 0:
                o.link(aid, f"mahalla:{m.id}", "co_located", P("MFY_KOD", m.id))
            households[aid].append(oid)
        for aid, members in households.items():
            for i, a in enumerate(members):
                for b in members[i + 1:]:
                    o.link(a, b, "relative_of", prov("aholi", aid.split(":", 1)[1], "MANZIL_ID"))

    def _avto(self) -> None:
        o = self.o
        for r in avto.records(self.w):
            self.source_counts["avto"] += 1
            plate = r["davlat_raqami"]
            vid = "vehicle:" + plate.replace(" ", "")
            o.records_in["vehicle"] += 1
            o.obj(vid, "vehicle", plate, subtitle=f"{r['marka']} {r['model']}, {r['rang']}, {r['yil']}")
            P = lambda f, v: prov("avto", r["_id"], f, v)  # noqa: E731
            o.merge(vid, P(None, None))
            o.prop(vid, "plate", plate, P("davlat_raqami", plate))
            o.prop(vid, "model", f"{r['marka']} {r['model']}", P("marka+model", f"{r['marka']} {r['model']}"))
            o.prop(vid, "color", r["rang"], P("rang", r["rang"]))
            o.prop(vid, "year", r["yil"], P("yil", r["yil"]))
            pid = self.person("avto", r["_id"], "egasi_fio", r["egasi_fio"], r["_truth"], pinfl=r["egasi_pinfl"],
                              birth_iso=r["egasi_tug_sana"])
            o.link(pid, vid, "owns", P("egasi_pinfl" if r["egasi_pinfl"] else "egasi_fio", r["egasi_fio"]))
            po = o.objects[pid]
            for k in ("geo", "regionId", "districtId", "mahallaId"):
                if k in po:
                    o.objects[vid].setdefault(k, po[k])

    def _mobil(self) -> None:
        o = self.o
        subs, self._cdr_rows = mobil.records(self.w)
        for r in subs:
            self.source_counts["mobil"] += 1
            num = r["msisdn"]
            pid_ = "phone:" + num
            o.records_in["phone"] += 1
            o.obj(pid_, "phone", mask_phone(num), subtitle=r["operator"])
            P = lambda f, v: prov("mobil", r["_id"], f, v)  # noqa: E731
            o.merge(pid_, P(None, None))
            o.prop(pid_, "number", num, P("msisdn", num), sensitive=True, display=mask_phone(num))
            o.prop(pid_, "operator", r["operator"], P("operator", r["operator"]))
            if r["abonent"]:
                per = self.person("mobil", r["_id"], "abonent", r["abonent"], r["_truth"], birth_year=r["tug_yili"])
                o.link(per, pid_, "uses_phone", P("abonent", r["abonent"]))
            else:
                o.objects[pid_]["subtitle"] = f"{r['operator']}, egasi röyxatdan ötmagan"

    def _cdr(self) -> None:
        o = self.o
        cdr, self._cdr_rows = self._cdr_rows, None
        self.w.calls = []
        for r in cdr:
            self.source_counts["mobil"] += 1
            a, b = "phone:" + r["A_nomer"], "phone:" + r["B_nomer"]
            p = prov("mobil", r["_id"], "A_nomer→B_nomer")
            o.link(a, b, "called", p, at=r["vaqt"])
            o.fast_event(a, r["vaqt"], "co", b, r["davomiylik"])
            o.fast_event(b, r["vaqt"], "ci", a, r["davomiylik"])

    def _bank(self) -> None:
        o = self.o
        cards, self._tr_rows = bank.records(self.w)
        for r in cards:
            self.source_counts["bank"] += 1
            num = r["pan"]
            cid = "card:" + num
            o.records_in["card"] += 1
            o.obj(cid, "card", mask_card(num), subtitle=r["bank"])
            P = lambda f, v: prov("bank", r["_id"], f, v)  # noqa: E731
            o.merge(cid, P(None, None))
            o.prop(cid, "number", num, P("pan", num), sensitive=True, display=mask_card(num))
            o.prop(cid, "bank", r["bank"], P("bank", r["bank"]))
            per = self.person("bank", r["_id"], "holder", r["holder"], r["_truth"], pinfl=r["client_pinfl"])
            o.link(per, cid, "holds_card", P("client_pinfl", r["holder"]))

    def _transfers(self) -> None:
        o = self.o
        tr, self._tr_rows = self._tr_rows, None
        self.w.transfers = []
        for r in tr:
            self.source_counts["bank"] += 1
            a, b = "card:" + r["sender_pan"], "card:" + r["receiver_pan"]
            o.link(a, b, "transferred", prov("bank", r["_id"], "sender_pan→receiver_pan"), at=r["ts"])
            o.fast_event(a, r["ts"], "to", b, r["amount"])
            o.fast_event(b, r["ts"], "ti", a, r["amount"])

    def _kamera(self) -> None:
        o = self.o
        cams, self._pass_rows = kamera.records(self.w)
        for r in cams:
            self.source_counts["kamera"] += 1
            cid = "camera:" + r["kamera_id"]
            d = self.dist[r["tuman"]]
            o.records_in["camera"] += 1
            o.obj(cid, "camera", r["joylashuv"], subtitle=d["name"], geo=[r["lat"], r["lon"]],
                  regionId=d["regionId"], districtId=d["id"])
            P = lambda f, v: prov("kamera", r["_id"], f, v)  # noqa: E731
            o.merge(cid, P(None, None))
            o.prop(cid, "name", r["joylashuv"], P("joylashuv", r["joylashuv"]))
            o.prop(cid, "location", f"{r['lat']:.5f}, {r['lon']:.5f}", P("lat/lon", f"{r['lat']},{r['lon']}"))
            self.cam_geo[cid] = (r["lat"], r["lon"])
            self.cam_name[cid] = r["joylashuv"]

    def _passes(self) -> None:
        o = self.o
        passes, self._pass_rows = self._pass_rows, None
        self.w.passes = []
        plates = {k.split(":", 1)[1] for k, v in o.objects.items() if v["type"] == "vehicle"}
        self.cam_passes: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
        for r in passes:
            self.source_counts["kamera"] += 1
            cid = "camera:" + r["kamera_id"]
            raw = r["raqam"]
            if raw not in plates:
                continue
            vid = "vehicle:" + raw
            self.cam_passes[cid].append((r["vaqt"], vid, r["_id"]))
            o.link(vid, cid, "seen_by", prov("kamera", r["_id"], "raqam", raw), at=r["vaqt"])
            o.fast_event(vid, r["vaqt"], "pv", cid)
            o.fast_event(cid, r["vaqt"], "pc", vid)

    def _ishlar(self) -> None:
        o = self.o
        role_link = {"gumonlanuvçi": "suspect_in", "jabrlanuvçi": "victim_in", "guvoh": "witness_in"}
        self.case_rows = []
        for r in ishlar.records(self.w):
            self.source_counts["ishlar"] += 1
            c = r["_case"]
            cid = c.id
            d = self.dist[r["tuman"]]
            o.records_in["case"] += 1
            o.obj(cid, "case", f"Jinoyat işi № {r['ish_raqami']}",
                  subtitle=f"{CRIME_LABEL[r['jinoyat_turi']]}, {d['name']}", geo=r["voqea_joyi"],
                  **self._geo_attrs(r["mfy"]))
            P = lambda f, v: prov("ishlar", r["_id"], f, v)  # noqa: E731
            o.merge(cid, P(None, None))
            o.prop(cid, "number", r["ish_raqami"], P("ish_raqami", r["ish_raqami"]))
            o.prop(cid, "crimeType", CRIME_LABEL[r["jinoyat_turi"]], P("jinoyat_turi", r["jinoyat_turi"]))
            o.prop(cid, "article", r["modda"], P("modda", r["modda"]))
            o.prop(cid, "openedAt", r["qozgatilgan"][:16].replace("T", " "), P("qozgatilgan", r["qozgatilgan"]))
            o.prop(cid, "status", STATUS_UZ[r["holati"]], P("holati", r["holati"]))
            o.prop(cid, "investigator", r["tergovchi"], P("tergovchi", r["tergovchi"]))
            o.prop(cid, "district", d["name"], P("tuman", r["tuman"]))
            if r["zarar_som"]:
                o.prop(cid, "damage", f"{r['zarar_som']:,}".replace(",", " "), P("zarar_som", r["zarar_som"]))
            if r["fabula"]:
                o.prop(cid, "summary", r["fabula"], P("fabula", r["fabula"]))
            o.event(cid, r["qozgatilgan"], "case_opened", f"Jinoyat işi qözğatildi: {r['modda']}", "ishlar", [],
                    geo=r["voqea_joyi"], detail=CRIME_LABEL[r["jinoyat_turi"]])
            persons = []
            for k, sp in enumerate(r["shaxslar"]):
                pid = self.person("ishlar", f"{r['_id']}#{k + 1}", "shaxslar[].fio", sp["fio"], sp["_truth"],
                                  pinfl=sp["jshshir"], birth_iso=dmy_to_iso(sp["tug_sana"]))
                lt = role_link[sp["rol"]]
                o.link(pid, cid, lt, P("shaxslar[].rol", sp["rol"]), at=r["qozgatilgan"])
                o.event(pid, r["qozgatilgan"], "case_role", f"{sp['rol'].capitalize()}: işi № {r['ish_raqami']}",
                        "ishlar", [cid])
                persons.append((pid, lt))
            for num in r["telefonlar"]:
                o.link("phone:" + num, cid, "mentioned_in", P("telefonlar[]", num), at=r["qozgatilgan"])
            for plate in r["transport"]:
                o.link("vehicle:" + plate.replace(" ", ""), cid, "mentioned_in", P("transport[]", plate),
                       at=r["qozgatilgan"])
            self.case_rows.append({"id": cid, "number": r["ish_raqami"], "crimeType": r["jinoyat_turi"],
                                   "article": r["modda"], "openedAt": r["qozgatilgan"], "status": r["holati"],
                                   "regionId": d["regionId"], "districtId": d["id"], "mahallaId": r["mfy"],
                                   "investigator": r["tergovchi"], "persons": len(r["shaxslar"]),
                                   "damageSoum": r["zarar_som"], "geo": r["voqea_joyi"], "personIds": persons,
                                   "phones": ["phone:" + n for n in r["telefonlar"]],
                                   "vehicles": ["vehicle:" + v.replace(" ", "") for v in r["transport"]]})

    def _murojaat(self) -> None:
        o = self.o
        phone_owner = {}
        for (a, b, t) in o.links:
            if t == "uses_phone":
                phone_owner[b] = a
        self.extract_stats = {"phones": 0, "cards": 0}
        for r in murojaat.records(self.w):
            self.source_counts["murojaat"] += 1
            mid = f"complaint:{r['_complaint']['id'].split(':', 1)[1]}"
            d = self.dist[r["hudud"]]
            o.records_in["complaint"] += 1
            o.obj(mid, "complaint", f"Murojaat № {r['murojaat_raqami']}", subtitle=f"{r['sana'][:10]}, {r['kanal']}",
                  regionId=d["regionId"], districtId=d["id"])
            P = lambda f, v: prov("murojaat", r["_id"], f, v)  # noqa: E731
            o.merge(mid, P(None, None))
            o.prop(mid, "number", r["murojaat_raqami"], P("murojaat_raqami", r["murojaat_raqami"]))
            o.prop(mid, "at", r["sana"][:16].replace("T", " "), P("sana", r["sana"]))
            o.prop(mid, "channel", r["kanal"], P("kanal", r["kanal"]))
            o.prop(mid, "text", r["matn"], P("matn", r["matn"]))
            o.prop(mid, "district", d["name"], P("hudud", r["hudud"]))
            if r["zarar"]:
                o.prop(mid, "damage", f"{r['zarar']:,}".replace(",", " "), P("zarar", r["zarar"]))
            # complainant: phone owner from the operator if the name agrees, else name only
            owner = phone_owner.get("phone:" + r["ariz_tel"]) if r["ariz_tel"] else None
            if owner and name_key(o.objects[owner]["label"]) == name_key(r["arizachi"]):
                o.records_in["person"] += 1
                self.truth_hits[("phone+name", owner == f"person:{r['_truth']}")] += 1
                p = prov("murojaat", r["_id"], "arizachi", r["arizachi"])
                o.merge(owner, p)
                o.prop(owner, "fullName", r["arizachi"], p)
                o.variants[owner].append(("murojaat", r["arizachi"]))
                pid = owner
            else:
                pid = self.person("murojaat", r["_id"], "arizachi", r["arizachi"], r["_truth"])
            o.link(pid, mid, "victim_in", P("arizachi", r["arizachi"]), at=r["sana"])
            o.event(pid, r["sana"], "complaint", f"Murojaat berdi № {r['murojaat_raqami']}", "murojaat", [mid])
            o.event(mid, r["sana"], "complaint", "Murojaat qabul qilindi", "murojaat", [pid], detail=r["matn"][:140])
            phones, cards = murojaat.extract(r["matn"])
            for num in phones:
                if num == r["ariz_tel"]:
                    continue
                if "phone:" + num in o.objects:
                    self.extract_stats["phones"] += 1
                    o.link("phone:" + num, mid, "mentioned_in", P("matn→telefon", num), at=r["sana"])
            for num in cards:
                if "card:" + num in o.objects:
                    self.extract_stats["cards"] += 1
                    o.link("card:" + num, mid, "mentioned_in", P("matn→karta", num), at=r["sana"])

    def _chegara(self) -> None:
        o = self.o
        for code, name, _ in sorted({(c["post"][0], c["post"][1], c["post"][2]) for c in self.w.crossings}):
            o.obj(code, "organization", name, subtitle="Çegara posti")
            o.records_in["organization"] += 1
            o.prop(code, "name", name, prov("chegara", code.split(":", 1)[1], "checkpoint_name", name))
        for r in chegara.records(self.w):
            self.source_counts["chegara"] += 1
            pid = self.person("chegara", r["_id"], "surname+given_name", f"{r['surname']} {r['given_name']}",
                              r["_truth"], pinfl=r["pinfl"], passport=r["passport_no"], birth_iso=r["dob"])
            o.link(pid, r["checkpoint"], "crossed_border", prov("chegara", r["_id"], "checkpoint", r["checkpoint"]),
                   at=r["crossed_at"])
            o.event(pid, r["crossed_at"], "border", f"Çegara: {r['checkpoint_name']} ({r['direction']})", "chegara",
                    [r["checkpoint"]])

    def finish(self) -> None:
        """Cap timelines and settle link weights; call after link analysis added its links."""
        o = self.o
        for oid in list(o.events):
            evs = o.events[oid]
            evs = sorted(evs, key=lambda e: (e[0], e[1], e[2]))
            cap = o.cap_of(oid)
            if cap and len(evs) > cap:
                del evs[: len(evs) - cap]
            o.events[oid] = evs

        # aggregate link labels
        for lk in o.links.values():
            tw = lk[0]
            lk[0] = int(tw) if float(tw).is_integer() else round(tw, 3)


def resolve(w: World) -> Resolver:
    r = Resolver(w)
    r.run()
    r.finish()
    return r


def source_info(res: Resolver, at: str) -> list[dict]:
    return [{"id": s.ID, "name": s.NAME, "agency": s.AGENCY, "records": res.source_counts[s.ID], "lastSync": at,
             "fields": [{"source": a, "ontology": b} for a, b in s.FIELDS]} for s in SOURCES]
