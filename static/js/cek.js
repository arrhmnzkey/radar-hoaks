// Kirim klaim ke /api/cek lalu tampilkan hasilnya sebagai kartu bercap
const form = document.getElementById("cek-form");
const input = document.getElementById("klaim");
const hasil = document.getElementById("hasil");

// Buat elemen dengan teks. textContent dipakai agar isi data tidak dibaca sebagai HTML (aman dari XSS)
function el(tag, kelas, teks) {
  const e = document.createElement(tag);
  if (kelas) e.className = kelas;
  if (teks) e.textContent = teks;
  return e;
}

// Satu kartu = satu klarifikasi yang mirip. Cap di kiri memuat label dari TurnBackHoax
function kartu(h) {
  const persen = Math.round(h.skor * 100);
  const isi = el("div", "isi");
  isi.append(el("h3", "", h.judul.replace(/^\[[^\]]+\]\s*/, "")));   // label sudah ada di cap, jadi dibuang dari judul

  const meta = el("p", "meta");
  meta.append(el("span", "", h.kategori));
  if (h.tanggal) meta.append(el("span", "", h.tanggal));
  isi.append(meta);

  if (h.ringkasan) {
    const r = h.ringkasan.length > 220 ? h.ringkasan.slice(0, 220) + "..." : h.ringkasan;
    isi.append(el("p", "", r));
  }

  const skor = el("div", "skor");
  const jalur = el("span", "jalur");
  const isian = document.createElement("i");
  isian.style.width = persen + "%";
  jalur.append(isian);
  skor.append(el("span", "", "Kemiripan " + persen + "%"), jalur);
  isi.append(skor);

  if (/^https?:\/\//.test(h.tautan)) {           // hanya tautan http(s) yang dipakai
    const a = el("a", "", "Baca klarifikasi lengkap");
    a.href = h.tautan;
    a.target = "_blank";
    a.rel = "noopener";
    isi.append(a);
  }

  const k = el("article", "kartu");
  k.append(el("div", "cap " + h.label.toLowerCase().replace(/\s+/g, "-"), h.label), isi);
  return k;
}

// Tampilan saat tidak ada klarifikasi yang cocok
function kosong() {
  const k = el("div", "kosong");
  k.append(
    el("h3", "", "Belum ada klarifikasi yang cocok"),
    el("p", "", "Itu belum tentu berarti pesannya benar. Coba tulis lebih singkat dengan kata kunci utamanya, " +
      "atau cari langsung di TurnBackHoax.")
  );
  const a = el("a", "", "Buka turnbackhoax.id");
  a.href = "https://turnbackhoax.id";
  a.target = "_blank";
  a.rel = "noopener";
  k.append(a);
  return k;
}

function tampil(...elemen) {
  hasil.replaceChildren(...elemen);
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  tampil(el("p", "ringkas-hasil", "Mencari klarifikasi..."));
  try {
    const res = await fetch("/api/cek", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ klaim: input.value }),
    });
    const data = await res.json();
    if (!res.ok) return tampil(el("p", "galat", data.error || "Terjadi kesalahan"));
    if (!data.hasil.length) return tampil(kosong());
    tampil(
      el("p", "ringkas-hasil", "Ditemukan " + data.hasil.length + " klarifikasi yang mirip"),
      ...data.hasil.map(kartu)
    );
  } catch (err) {
    tampil(el("p", "galat", "Server tidak bisa dihubungi. Pastikan python app.py masih berjalan."));
  }
});

// Enter mengirim, Shift+Enter pindah baris
input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey) {
    e.preventDefault();
    form.requestSubmit();
  }
});

// Tombol contoh mengisi kolom lalu langsung mengecek
document.querySelectorAll(".chip").forEach((c) =>
  c.addEventListener("click", () => {
    input.value = c.dataset.klaim;
    form.requestSubmit();
  })
);