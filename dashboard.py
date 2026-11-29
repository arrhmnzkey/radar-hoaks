"""Menyiapkan data untuk dashboard: baca database, rapikan judul dan tanggal."""
import json
import re
import sqlite3
from datetime import date

from matcher import DB_PATH

BULAN = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "mei": 5, "jun": 6, "jul": 7,
    "agu": 8, "ags": 8, "sep": 9, "okt": 10, "nov": 11, "des": 12,
}


def parse_tanggal(teks):
    """Ubah teks tanggal jadi 'YYYY-MM-DD'. Kembalikan '' jika formatnya tidak dikenali."""
    t = str(teks or "").lower()
    if m := re.search(r"(\d{4})-(\d{1,2})-(\d{1,2})", t):          # 2025-11-03
        y, b, d = map(int, m.groups())
    elif m := re.search(r"(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})", t):  # 03/11/2025
        d, b, y = map(int, m.groups())
    elif m := re.search(r"(\d{1,2})\s+([a-z]{3})[a-z]*\.?,?\s+(\d{4})", t):  # 3 November 2025
        d, y = int(m.group(1)), int(m.group(3))
        b = BULAN.get(m.group(2), 0)
    else:
        return ""
    try:
        return date(y, b, d).isoformat()
    except ValueError:
        return ""


def ambil_data():
    """Semua klarifikasi dalam bentuk ringan untuk dikirim ke dashboard.js."""
    if not DB_PATH.exists():
        return []
    with sqlite3.connect(DB_PATH) as conn:
        conn.row_factory = sqlite3.Row
        baris = conn.execute("SELECT * FROM klaim_hoaks ORDER BY id DESC").fetchall()
    return [
        {
            "judul": re.sub(r"^\[[^\]]+\]\s*", "", r["judul"]),   # label sudah ada di kolom sendiri
            "label": r["label"],
            "kategori": r["kategori"],
            "tanggal": parse_tanggal(r["tanggal"]),
            "kata": json.loads(r["kata_kunci"] or "[]"),
            "ringkasan": (r["ringkasan"] or "")[:200],
            "tautan": r["tautan"],
        }
        for r in baris
    ]