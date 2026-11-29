// Dashboard interaktif: klik grafik mana saja, semua panel dan daftar ikut tersaring
const WARNA = {
  "Perlu Cek": "#6b7689", "Salah": "#c62a2f", "Penipuan": "#d9730d",
  "Keliru": "#7a4fb5", "Benar": "#1f7a4d", "Sebagian Benar": "#2b7fb8",
};
const BULAN = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
const NAMA_FILTER = { kategori: "Topik", label: "Putusan", kata: "Kata", tanggal: "Waktu", q: "Cari" };

// f = filter yang sedang aktif. Nilai null berarti tidak difilter
const state = { data: [], f: { kategori: null, label: null, kata: null, tanggal: null, q: "" }, banyak: 8, tren: null };
const $ = (id) => document.getElementById(id);

// Buat elemen dengan teks. textContent dipakai agar isi data tidak dibaca sebagai HTML (aman dari XSS)
function el(tag, kelas, teks) {
  const e = document.createElement(tag);
  if (kelas) e.className = kelas;
  if (teks !== undefined) e.textContent = teks;
  return e;
}
function tombol(kelas, teks, aksi, aktif) {
  const b = el("button", kelas, teks);
  b.type = "button";
  b.addEventListener("click", aksi);
  if (aktif !== undefined) b.setAttribute("aria-pressed", aktif);
  return b;
}

// ---------- Penyaringan ----------
// Satu data lolos jika cocok dengan semua filter, kecuali filter "abaikan".
// Tiap panel mengabaikan filternya sendiri supaya pilihan lain tetap kelihatan
function lolos(d, abaikan) {
  const f = state.f;
  return (abaikan === "kategori" || !f.kategori || d.kategori === f.kategori)
    && (abaikan === "label" || !f.label || d.label === f.label)
    && (abaikan === "kata" || !f.kata || d.kata.includes(f.kata))
    && (abaikan === "tanggal" || !f.tanggal || (d.tanggal >= f.tanggal[0] && d.tanggal <= f.tanggal[1] && d.tanggal !== ""))
    && (!f.q || (d.judul + " " + d.kata.join(" ") + " " + d.ringkasan).toLowerCase().includes(f.q));
}
const saring = (abaikan) => state.data.filter((d) => lolos(d, abaikan));

// Hitung kemunculan, hasilnya diurutkan dari yang terbanyak
function hitung(daftar, ambil) {
  const m = new Map();
  daftar.forEach((d) => [].concat(ambil(d)).forEach((k) => m.set(k, (m.get(k) || 0) + 1)));
  return [...m].sort((a, b) => b[1] - a[1]);
}

function pilih(kunci, nilai) {
  const sama = JSON.stringify(state.f[kunci]) === JSON.stringify(nilai);
  state.f[kunci] = sama ? null : nilai;
  state.banyak = 8;
  render();
}

// ---------- Waktu: bucket hari, minggu, atau bulan mengikuti rentang data ----------
const tgl = (iso) => new Date(iso + "T00:00:00Z");
const iso = (d) => d.toISOString().slice(0, 10);
const tambahHari = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x; };

function siapkanTren() {
  const ada = state.data.map((d) => d.tanggal).filter(Boolean).sort();
  if (ada.length < 3 || ada[0] === ada[ada.length - 1]) return null;
  const hari = (tgl(ada[ada.length - 1]) - tgl(ada[0])) / 864e5;
  const mode = hari <= 31 ? "hari" : hari <= 120 ? "minggu" : "bulan";
  const kunci = (s) => {
    if (mode === "hari") return s;
    if (mode === "bulan") return s.slice(0, 7);
    const d = tgl(s);
    return iso(tambahHari(d, -((d.getUTCDay() + 6) % 7)));     // awal minggu = Senin
  };
  const rentang = (k) => {
    if (mode === "hari") return [k, k];
    if (mode === "minggu") return [k, iso(tambahHari(tgl(k), 6))];
    const d = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 0));
    return [k + "-01", iso(d)];
  };
  const berikut = (k) => {
    if (mode === "hari") return iso(tambahHari(tgl(k), 1));
    if (mode === "minggu") return iso(tambahHari(tgl(k), 7));
    const d = new Date(Date.UTC(+k.slice(0, 4), +k.slice(5, 7), 1));
    return iso(d).slice(0, 7);
  };
  const nama = (k) => {
    const d = tgl(mode === "bulan" ? k + "-01" : k);
    return mode === "bulan" ? BULAN[d.getUTCMonth()] + " " + String(d.getUTCFullYear()).slice(2) : d.getUTCDate() + " " + BULAN[d.getUTCMonth()];
  };
  const semua = [];                                                 // semua bucket, termasuk yang kosong
  for (let k = kunci(ada[0]); k <= kunci(ada[ada.length - 1]); k = berikut(k)) semua.push(k);
  return { mode, kunci, rentang, nama, semua };
}

// ---------- Tooltip: satu elemen untuk semua grafik ----------
const tip = $("tip");
function tampilTip(e) {
  const t = e.target.closest("[data-tip]");
  if (!t) return (tip.hidden = true);
  tip.textContent = t.dataset.tip;
  tip.hidden = false;
  const k = t.getBoundingClientRect();
  tip.style.left = Math.min(Math.max(k.left + k.width / 2 - tip.offsetWidth / 2, 8), innerWidth - tip.offsetWidth - 8) + "px";
  tip.style.top = k.top + scrollY - tip.offsetHeight - 8 + "px";
}
document.addEventListener("mouseover", tampilTip);
document.addEventListener("focusin", tampilTip);
document.addEventListener("mouseout", () => (tip.hidden = true));
document.addEventListener("focusout", () => (tip.hidden = true));

// ---------- Panel-panel ----------
let tampilJumlah = 0;
function renderRingkasan() {
  const n = saring().length, awal = tampilJumlah, mulai = performance.now();
  tampilJumlah = n;
  const gerak = (t) => {                                            // angka berjalan naik atau turun
    const k = Math.min((t - mulai) / 450, 1);
    $("jumlah").textContent = Math.round(awal + (n - awal) * (1 - Math.pow(1 - k, 3)));
    if (k < 1) requestAnimationFrame(gerak);
  };
  requestAnimationFrame(gerak);
  $("dari").textContent = "dari " + state.data.length + " klarifikasi";

  const aktif = Object.entries(state.f).filter(([, v]) => v && v.length);
  $("aktif").replaceChildren(...aktif.map(([k, v]) => {
    const teks = k === "tanggal" ? (v[0] === v[1] ? v[0] : v[0] + " s/d " + v[1]) : v;
    return tombol("filter-aktif", NAMA_FILTER[k] + ": " + teks + "  \u00d7", () => {
      state.f[k] = k === "q" ? "" : null;
      if (k === "q") $("cari").value = "";
      render();
    });
  }));
  $("reset").hidden = !aktif.length;
}

function renderLabel() {
  const hitungan = hitung(saring("label"), (d) => d.label);
  const total = hitungan.reduce((a, [, n]) => a + n, 0);
  const urut = Object.keys(WARNA).map((l) => [l, (hitungan.find(([x]) => x === l) || [l, 0])[1]]);
  const batang = el("div", "segmen");
  const legenda = el("ul", "legenda");
  urut.forEach(([l, n]) => {
    const pilihan = state.f.label;
    const redup = pilihan && pilihan !== l;
    const warna = WARNA[l] || WARNA["Perlu Cek"];
    if (n) {
      const s = tombol("potong" + (redup ? " redup" : ""), "", () => pilih("label", l), pilihan === l);
      s.style.flexGrow = n;
      s.style.background = warna;
      s.dataset.tip = l + ": " + n + " (" + Math.round((n / total) * 100) + "%)";
      s.setAttribute("aria-label", l + " " + n);
      batang.append(s);
    }
    const li = el("li");
    const b = tombol("leg" + (redup ? " redup" : ""), "", () => pilih("label", l), pilihan === l);
    const kotak = el("i"); kotak.style.background = warna;
    b.append(kotak, el("span", "", l), el("b", "", n));
    li.append(b);
    legenda.append(li);
  });
  $("label").replaceChildren(total ? batang : el("p", "kecil", "Tidak ada data"), legenda);
}

function renderKategori() {
  const hitungan = hitung(saring("kategori"), (d) => d.kategori);
  const maks = hitungan.length ? hitungan[0][1] : 1;
  const ada = new Set(hitungan.map(([k]) => k));
  if (state.f.kategori && !ada.has(state.f.kategori)) hitungan.push([state.f.kategori, 0]);   // pilihan aktif tetap tampil
  $("kategori").replaceChildren(...hitungan.map(([k, n]) => {
    const redup = state.f.kategori && state.f.kategori !== k;
    const b = tombol("baris" + (redup ? " redup" : ""), "", () => pilih("kategori", k), state.f.kategori === k);
    const jalur = el("span", "jalur"), isi = el("i");
    isi.style.width = (n / maks) * 100 + "%";
    jalur.append(isi);
    b.append(el("span", "", k), jalur, el("b", "", n));
    b.dataset.tip = k + ": " + n + " klarifikasi";
    return b;
  }));
}

function renderTren() {
  const t = state.tren;
  if (!t) {
    $("tren-info").textContent = "Tanggal pada data belum terbaca sebagai tanggal, jadi grafik waktu belum bisa dibuat.";
    return $("tren").replaceChildren();
  }
  const daftar = saring("tanggal").filter((d) => d.tanggal);
  const per = new Map(t.semua.map((k) => [k, 0]));
  daftar.forEach((d) => per.set(t.kunci(d.tanggal), per.get(t.kunci(d.tanggal)) + 1));
  const maks = Math.max(1, ...per.values());
  const tanpa = saring("tanggal").length - daftar.length;
  $("tren-info").textContent = "Per " + t.mode + ". Klik satu batang untuk melihat periode itu saja."
    + (tanpa ? " " + tanpa + " klarifikasi tanpa tanggal terbaca tidak ikut dihitung." : "");

  const kolom = el("div", "kolom");
  t.semua.forEach((k) => {
    const n = per.get(k), r = t.rentang(k);
    const pilih_ = state.f.tanggal && state.f.tanggal[0] === r[0] && state.f.tanggal[1] === r[1];
    const b = tombol("tiang" + (state.f.tanggal && !pilih_ ? " redup" : ""), "", () => pilih("tanggal", r), !!pilih_);
    const isi = el("i");
    isi.style.height = Math.max((n / maks) * 100, n ? 4 : 1) + "%";
    b.append(isi);
    b.dataset.tip = t.nama(k) + ": " + n + " klarifikasi";
    b.setAttribute("aria-label", t.nama(k) + " " + n);
    kolom.append(b);
  });
  const sumbu = el("div", "sumbu");
  const tengah = Math.floor(t.semua.length / 2);
  [0, tengah, t.semua.length - 1].forEach((i) => sumbu.append(el("span", "", t.nama(t.semua[i]))));
  $("tren").replaceChildren(kolom, sumbu);
}

function renderKata() {
  const hitungan = hitung(saring("kata"), (d) => d.kata).slice(0, 20);
  if (state.f.kata && !hitungan.some(([k]) => k === state.f.kata)) hitungan.unshift([state.f.kata, 0]);
  $("kata").replaceChildren(...hitungan.map(([k, n]) => {
    const redup = state.f.kata && state.f.kata !== k;
    const b = tombol("kata" + (redup ? " redup" : ""), "", () => pilih("kata", k), state.f.kata === k);
    b.append(k + " ", el("small", "", n));
    return b;
  }));
}

function renderDaftar() {
  const daftar = saring();
  const tampil = daftar.slice(0, state.banyak);
  if (!daftar.length) {
    const k = el("div", "kosong");
    k.append(el("h3", "", "Tidak ada klarifikasi yang cocok"), el("p", "", "Coba hapus salah satu filter di atas."));
    $("daftar").replaceChildren(k);
  } else {
    $("daftar").replaceChildren(...tampil.map((d) => {
      const art = el("article", "item");
      const cap = el("span", "cap-mini", d.label);
      cap.style.color = cap.style.borderColor = WARNA[d.label] || WARNA["Perlu Cek"];
      const judul = /^https?:\/\//.test(d.tautan) ? el("a", "", d.judul) : el("span", "", d.judul);
      if (judul.tagName === "A") { judul.href = d.tautan; judul.target = "_blank"; judul.rel = "noopener"; }
      const meta = el("p", "meta");
      meta.append(el("span", "", d.kategori));
      if (d.tanggal) meta.append(el("span", "", d.tanggal));
      art.append(cap, el("h3").appendChild(judul).parentNode, meta);
      return art;
    }));
  }
  const sisa = daftar.length - tampil.length;
  $("lagi").hidden = sisa <= 0;
  $("lagi").textContent = "Tampilkan 8 lagi (sisa " + sisa + ")";
}

function render() {
  renderRingkasan(); renderLabel(); renderKategori(); renderTren(); renderKata(); renderDaftar();
}

// ---------- Mulai ----------
$("reset").addEventListener("click", () => {
  state.f = { kategori: null, label: null, kata: null, tanggal: null, q: "" };
  $("cari").value = "";
  state.banyak = 8;
  render();
});
$("lagi").addEventListener("click", () => { state.banyak += 8; renderDaftar(); });
$("cari").addEventListener("input", (e) => { state.f.q = e.target.value.trim().toLowerCase(); state.banyak = 8; render(); });

fetch("/api/dashboard")
  .then((r) => r.json())
  .then(({ data }) => {
    state.data = data;
    state.tren = siapkanTren();
    render();
  })
  .catch(() => ($("dari").textContent = "Data tidak bisa dimuat. Pastikan python app.py masih berjalan."));