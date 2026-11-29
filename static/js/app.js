// Animasi saat scroll: teks naik per kata, kalimat menyala, pita bergeser, angka naik, garis cara kerja terisi
const atas = document.getElementById("atas");
const alur = document.getElementById("alur");
const sorot = document.getElementById("sorot");
const bubbles = document.querySelectorAll("[data-laju]");
const pita = document.querySelectorAll("[data-pita]");
const kurangiGerak = matchMedia("(prefers-reduced-motion: reduce)").matches;

//mecah judul (.pecah) jadi kata-kata yang naik satu per satu dari balik garis
document.querySelectorAll(".pecah").forEach((e) => {
  const teks = e.textContent.trim();
  e.setAttribute("aria-label", teks);
  e.replaceChildren(...teks.split(/\s+/).flatMap((kata, i) => {
    const luar = document.createElement("span");
    const isi = document.createElement("span");
    luar.className = "kata";
    luar.setAttribute("aria-hidden", "true");
    luar.style.setProperty("--k", i);
    isi.textContent = kata;
    luar.append(isi);
    return [luar, " "];
  }));
});

//  Kalimat sorot: tiap kata dibungkus. Kata berbintang (*hoaks*) menyala merah
const kataSorot = [...sorot.querySelector("p").textContent.trim().split(/\s+/)].map((w) => {
  const s = document.createElement("span");
  s.className = "s" + (w.includes("*") ? " merah" : "");
  s.textContent = w.replaceAll("*", "");
  return s;
});
sorot.querySelector("p").replaceChildren(...kataSorot.flatMap((s) => [s, " "]));

//Elemen .reveal dan .pecah muncul sekali saat masuk layar
const lihat = new IntersectionObserver((daftar) => {
  daftar.forEach((d) => {
    if (!d.isIntersecting) return;
    d.target.classList.add("tampak");
    lihat.unobserve(d.target);
  });
}, { threshold: 0.2 });
document.querySelectorAll(".reveal, .pecah").forEach((e) => lihat.observe(e));

//Angka dihitung naik dari 0 saat terlihat
const hitung = new IntersectionObserver((daftar) => {
  daftar.forEach((d) => {
    if (!d.isIntersecting) return;
    const e = d.target, target = +e.dataset.angka, mulai = performance.now();
    const gerak = (t) => {
      const k = Math.min((t - mulai) / 1200, 1);
      e.textContent = Math.round(target * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(gerak);
    };
    requestAnimationFrame(gerak);
    hitung.unobserve(e);
  });
}, { threshold: 0.6 });
document.querySelectorAll("[data-angka]").forEach((e) => hitung.observe(e));

//Satu fungsi untuk semua efek yang mengikuti posisi scroll
function saatScroll() {
  const y = scrollY, tinggi = innerHeight;
  atas.classList.toggle("bergulir", y > 8);
  if (y < tinggi) bubbles.forEach((b) => b.style.setProperty("--geser", y * b.dataset.laju + "px"));

  const bagian = sorot.getBoundingClientRect();                      // kalimat menyala: 0 sampai 1 selama bagian menempel
  const p = kurangiGerak ? 1 : -bagian.top / (bagian.height - tinggi);
  const nyala = Math.round(Math.min(Math.max(p, 0), 1) * 1.15 * kataSorot.length);
  kataSorot.forEach((s, i) => s.classList.toggle("nyala", i < nyala));

  pita.forEach((e) => {                                              // pita: geser sesuai jarak scroll
    const mulai = e.dataset.pita > 0 ? -e.scrollWidth / 2 : 0;
    e.style.setProperty("--x", mulai + y * e.dataset.pita + "px");
  });

  const kotak = alur.getBoundingClientRect();                        // garis cara kerja terisi
  const q = (tinggi * 0.6 - kotak.top) / kotak.height;
  alur.style.setProperty("--p", Math.min(Math.max(q, 0), 1));
}
let menunggu = false;
addEventListener("scroll", () => {
  if (menunggu) return;
  menunggu = true;
  requestAnimationFrame(() => { saatScroll(); menunggu = false; });
}, { passive: true });
addEventListener("resize", saatScroll);
saatScroll();