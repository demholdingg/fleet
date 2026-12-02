#!/usr/bin/env python3
"""Ubah 5 file Excel armada menjadi public/data/armada.json untuk aplikasi.

Pemakaian:  python3 scripts/convert_excel.py <folder-xlsx> [output.json]
Butuh: pip install openpyxl
File dicari berdasarkan potongan nama (huruf besar/kecil diabaikan):
  DATA_KENDARAAN_DAN_PAJAK, MAINTENANCE_SERVICE, MONITORING_KENDARAAN,
  Monitoring_Project_Sewa, PENCATATAN_SEMUA_SEGMENT
"""
import datetime as dt, glob, json, os, re, sys
from collections import Counter
import openpyxl

SRC = sys.argv[1] if len(sys.argv) > 1 else "."
OUT = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "..", "public", "data", "armada.json")
TODAY = dt.date.today()

PLATE = re.compile(r"^[A-Z]{1,2} \d{1,4} [A-Z]{1,3}$")
MONTHS = {"januari": 1, "februari": 2, "maret": 3, "april": 4, "mei": 5, "juni": 6, "juli": 7, "agustus": 8,
          "september": 9, "sept": 9, "oktober": 10, "november": 11, "desember": 12}
PAPUA = ["Jayapura", "Merauke", "Sorong", "Timika", "Manokwari", "Biak", "Nabire", "Wamena"]
quality = {"tanggal_tidak_terbaca": []}


def find(part):
    for f in glob.glob(os.path.join(SRC, "*.xlsx")):
        if part.lower() in os.path.basename(f).lower():
            return f
    sys.exit(f"File '{part}' tidak ditemukan di {SRC}")


def plate(x):
    s = re.sub(r"\s+", " ", str(x or "")).strip().upper()
    return s if PLATE.match(s) else None


def iso(d):
    return d.strftime("%Y-%m-%d")


def parse_date(x, ctx=""):
    """Tanggal Excel atau teks Indonesia ('25 Maret 2025') -> yyyy-mm-dd, atau None."""
    if x is None or (isinstance(x, str) and x.strip() in ("", "-")):
        return None
    if isinstance(x, dt.datetime):
        return iso(x)
    if isinstance(x, dt.date):
        return iso(x)
    s = re.sub(r"\s+", " ", str(x)).strip().lower()
    s = re.sub(r"^(\d{1,2})-\d{1,2} ", r"\1 ", s)  # "11-12 September 2025" -> tanggal pertama
    m = re.match(r"^(\d{1,2}) ([a-z]+) (\d{4,5})$", s)
    if m and m.group(2) in MONTHS:
        y = m.group(3)
        if len(y) == 5:  # salah ketik, mis. 20925 -> 2025
            y = y[:2] + y[3:]
        try:
            return iso(dt.date(int(y), MONTHS[m.group(2)], int(m.group(1))))
        except ValueError:
            pass
    quality["tanggal_tidak_terbaca"].append(f"{ctx}: {x}")
    return None


def month_year(x):
    m = re.match(r"^([A-Za-z]+) (\d{4})$", str(x or "").strip())
    return f"{m.group(2)}-{MONTHS[m.group(1).lower()]:02d}" if m and m.group(1).lower() in MONTHS else None


def num(x):
    return float(x) if isinstance(x, (int, float)) and not isinstance(x, bool) else None


def rows(path, sheet, key):
    ws = openpyxl.load_workbook(path, data_only=True)[sheet]
    it = ws.iter_rows(values_only=True)
    for row in it:
        if key in [str(c).strip() for c in row if c is not None]:
            head = [str(c).strip() if c is not None else "" for c in row]
            break
    else:
        sys.exit(f"Header '{key}' tidak ada di {sheet}")
    for row in it:
        yield {h: v for h, v in zip(head, row) if h}


TIPE_FIX = {"CRF150L": "CRF 150L", "CB VERZA 150 SW": "CB150 VERZA SW", "HILUX RANGGA 2.0": "HILUX RANGGA 2.0 HIGH"}
BRAND_FIX = {"TOYOYA": "TOYOTA"}
MOTOR = re.compile(r"KLX|CRF|VERZA|FOX|CB150|NMAX|BEAT|VARIO", re.I)
CAT_FIX = {"Service Rutin": "Servis Rutin"}


def rule(project, cat, city):
    """Aturan servis. P2B: dari rumus sheet Master_Data_Service. MMU: dari Interval Service di Master Unit."""
    if project == "Project P2B":
        if cat == "Motor":
            return dict(intervalKm=1300 if city in ("Jayapura", "Merauke") else 1500, limitKm=2000, intervalMonths=2, limitMonths=4)
        return dict(intervalKm=7500, limitKm=8000, intervalMonths=3, limitMonths=0)
    lim = 2000 if cat == "Motor" else 5000
    return dict(intervalKm=lim - 500, limitKm=lim, intervalMonths=0, limitMonths=0)


# ---------- baca sumber ----------
f_master, f_maint = find("DATA_KENDARAAN_DAN_PAJAK"), find("MAINTENANCE_SERVICE")
f_mmu, f_proj, f_seg = find("MONITORING_KENDARAAN"), find("Monitoring_Project_Sewa"), find("PENCATATAN_SEMUA_SEGMENT")

master = {}
for r in rows(f_master, "Sheet1", "Plat Nomor"):
    p = plate(r.get("Plat Nomor"))
    if p:
        master[p] = r

units = {}
for r in rows(f_proj, "Data Unit", "Nomor Polisi"):
    p = plate(r.get("Nomor Polisi"))
    if p:
        units[p] = r

# sheet segmen P2B
seg = {}
for city in [c.upper() for c in PAPUA]:
    ws = openpyxl.load_workbook(f_seg, data_only=True)[city] if city not in seg else None
    for row in ws.iter_rows(min_row=2, max_col=11, values_only=True):
        p = plate(row[1])
        if p:
            seg[p] = dict(city=city.title(), tipe=row[2], damage=row[3], svc_km=row[4], svc_date=row[5], odo=row[6], ulp=row[9], note=row[10])

# riwayat servis P2B (lebar: 5 kolom per kejadian mulai kolom J)
p2b_services, maint_plates = [], set()
wbm = openpyxl.load_workbook(f_maint, data_only=True)
for ws in wbm.worksheets:
    for row in ws.iter_rows(min_row=5, values_only=True):
        p = plate(row[1])
        if not p:
            continue
        maint_plates.add(p)
        for i in range(9, len(row) - 4, 5):
            if row[i] is None:
                continue
            d = parse_date(row[i], f"Riwayat servis {p}")
            if not d:
                continue
            jenis = re.sub(r"\s+", " ", str(row[i + 1] or "")).strip()
            ket = re.sub(r"\s+", " ", str(row[i + 3] or "")).strip()
            p2b_services.append(dict(plate=p, date=d, km=int(num(row[i + 2]) or 0),
                                     kind=("Servis Rutin" if jenis.lower().startswith("service rutin") else jenis.split(" 1.")[0][:40] or "Perbaikan"),
                                     workshop="-", cost=0, notes=(jenis + (" | " + ket if ket else ""))[:300]))

# riwayat MMU
mmu_services = []
for r in rows(f_mmu, "History", "ID Unit"):
    p = plate(r.get("ID Unit"))
    d = parse_date(r.get("Tanggal Selesai")) or parse_date(r.get("Tanggal Pengajuan"))
    if p and d:
        mmu_services.append(dict(plate=p, date=d, km=int(num(r.get("Kilometer")) or 0), kind=CAT_FIX.get(r.get("Kategori"), r.get("Kategori") or ""),
                                 workshop=str(r.get("Bengkel") or "-"), cost=0,
                                 notes=(f'{r.get("Keluhan") or ""} | {r.get("Detail Pekerjaan") or ""}').replace("\n", " ")[:300]))

# biaya MMU
expenses = []
for r in rows(f_proj, "Biaya", "Kategori Biaya"):
    p, amt, d = plate(r.get("Nomor Polisi")), num(r.get("Biaya (Rp)")), parse_date(r.get("Tanggal"))
    if p and amt and d:
        expenses.append(dict(plate=p, date=d, category=CAT_FIX.get(r.get("Kategori Biaya"), r.get("Kategori Biaya")), km=int(num(r.get("Kilometer")) or 0),
                             amount=int(amt), notes=str(r.get("Deskripsi") or "").replace("\n", " ")[:160]))

# ---------- bangun entitas ----------
by_plate_services = {}
for s in p2b_services + mmu_services:
    by_plate_services.setdefault(s["plate"], []).append(s)
by_plate_cost_svc = {}
for e in expenses:
    if e["category"] == "Servis Rutin":
        by_plate_cost_svc.setdefault(e["plate"], []).append(e)
max_km = {}
for e in expenses:
    max_km[e["plate"]] = max(max_km.get(e["plate"], 0), e["km"])

vehicles, contracts, documents, incidents = [], [], [], []
lost = 0
for p, u in units.items():
    m, s = master.get(p, {}), seg.get(p)
    project = u.get("Project") or ("Project P2B" if s else "Project MMU")
    city = str((s or {}).get("city") or u.get("Lokasi") or m.get("Lokasi") or "").title()
    brand = BRAND_FIX.get(str(m.get("Merk") or u.get("Merk / Model") or "").strip().upper(), str(m.get("Merk") or u.get("Merk / Model") or "").strip().upper())
    tipe = re.sub(r"\s+", " ", str(m.get("Tipe") or u.get("Jenis Unit") or "")).strip().upper()
    tipe = TIPE_FIX.get(tipe, tipe)
    cat = "Motor" if MOTOR.search(tipe) else "Mobil"
    status = "Nonaktif" if u.get("Status Unit") == "Tidak Aktif" else "Aktif"
    ulp = re.sub(r"\s+", " ", str((s or {}).get("ulp") or "")).strip()
    # data servis terakhir & odometer
    last_date = last_km = odo = None
    if s and isinstance(s["svc_date"], dt.datetime):
        last_date, last_km, odo = iso(s["svc_date"]), int(num(s["svc_km"]) or 0), int(num(s["odo"]) or 0)
    if not last_date:
        cands = [(x["date"], x["km"]) for x in by_plate_services.get(p, []) if x["kind"] == "Servis Rutin"]
        cands += [(x["date"], x["km"]) for x in by_plate_cost_svc.get(p, [])]
        if cands:
            last_date, last_km = max(cands)
    kms = [x["km"] for x in by_plate_services.get(p, [])] + [max_km.get(p, 0), last_km or 0, odo or 0]
    odo = max(kms)
    if s and "HILANG" in (str(s["svc_km"]) + str(s["damage"] or "")).upper():
        status, lost = "Hilang", lost + 1
    v = dict(id="v" + p.replace(" ", ""), plate=p, model=(brand.title() + " " + tipe).strip(), brand=brand.title(), year=int(num(u.get("Tahun Kendaraan")) or num(m.get("Tahun Pembuatan")) or 0),
             city=city, project=project, category=cat, status=status, odometer=odo,
             pic=ulp or project, vin=str(m.get("No Rangka") or ""), engineNo=str(m.get("No Mesin") or ""), color=str(m.get("Warna") or ""),
             lastServiceDate=last_date or "", lastServiceKm=last_km or 0,
             taxDate=parse_date(m.get("Masa Berlaku Pajak"), f"Pajak {p}") or "", taxCost=int(num(m.get("Biaya Pajak Pertahun")) or 0),
             installment=int(num(m.get("Angsuran Per Bulan")) or 0), installmentEnd=month_year(m.get("Masa Akhir Angsuran")) or "")
    v.update(rule(project, cat, city))
    vehicles.append(v)
    ks, ke, rate = parse_date(u.get("Tgl Mulai Kontrak")), parse_date(u.get("Tgl Akhir Kontrak")), num(u.get("Tarif Sewa / Bulan (Rp)"))
    if ks and ke:
        contracts.append(dict(plate=p, contractNo=f"{'P2B' if project.endswith('P2B') else 'MMU'}/{p}", client=ulp or project, start=ks, end=ke, monthlyRate=int(rate or 0), kmLimit=0))
    stnk, kir = parse_date(m.get("Masa Berlaku Plat Nomor"), f"Plat {p}"), parse_date(m.get("Masa Berlaku KIR"), f"KIR {p}")
    if stnk:
        documents.append(dict(plate=p, type="STNK 5 Tahunan", number="", holder="", expiry=stnk, link=""))
    if kir:
        documents.append(dict(plate=p, type="KIR", number="", holder="", expiry=kir, link=""))
    dmg = re.sub(r"\s+", " ", str((s or {}).get("damage") or "")).strip()
    if dmg and "HILANG" not in dmg.upper():
        incidents.append(dict(plate=p, date=iso(TODAY), type="Kecelakaan" if re.search(r"kecelakaan|tabrak", dmg, re.I) else "Kerusakan",
                              description=dmg[:200], cost=0, insuranceClaim=bool(re.search(r"klaim", dmg, re.I))))
    elif status == "Hilang":
        incidents.append(dict(plate=p, date=iso(TODAY), type="Kehilangan", description="Unit tercatat hilang di file pencatatan", cost=0, insuranceClaim=False))

services = [s for s in p2b_services + mmu_services if s["plate"] in units]
unknown_cost_plates = sorted({e["plate"] for e in expenses if e["plate"] not in units})
expenses = [e for e in expenses if e["plate"] in units]

# ---------- laporan kualitas ----------
def expired(field):
    return sum(1 for v in vehicles if v.get(field) and v[field] < iso(TODAY))
quality.update(
    tanggal_dibuat=iso(TODAY), unit_total=len(vehicles), unit_p2b=sum(v["project"].endswith("P2B") for v in vehicles), unit_mmu=sum(v["project"].endswith("MMU") for v in vehicles),
    unit_tidak_ada_di_master_pajak=sorted(set(units) - set(master)), unit_tidak_ada_di_master_proyek=sorted(set(master) - set(units)),
    unit_p2b_tanpa_riwayat_servis=sorted(set(seg) - maint_plates), unit_tanpa_data_servis=sum(1 for v in vehicles if not v["lastServiceDate"]),
    unit_hilang=lost, pajak_lewat=expired("taxDate"), kir_lewat=sum(1 for d in documents if d["type"] == "KIR" and d["expiry"] < iso(TODAY)),
    stnk_lewat=sum(1 for d in documents if d["type"] == "STNK 5 Tahunan" and d["expiry"] < iso(TODAY)),
    biaya_nopol_tidak_dikenal=unknown_cost_plates, pendapatan_tercatat=0, biaya_p2b_tercatat=0, biaya_mmu_baris=len(expenses), biaya_mmu_total=sum(e["amount"] for e in expenses),
    riwayat_servis=len(services), insiden_dari_catatan_kerusakan=len(incidents), ragam_tipe=dict(Counter(v["model"] for v in vehicles)),
)
os.makedirs(os.path.dirname(os.path.abspath(OUT)), exist_ok=True)
json.dump(dict(vehicles=vehicles, services=services, contracts=contracts, documents=documents, incidents=incidents, expenses=expenses, quality=quality),
          open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("OK ->", OUT, os.path.getsize(OUT) // 1024, "KB")
print({k: (v if not isinstance(v, (list, dict)) else len(v)) for k, v in quality.items()})
