const e=document.getElementById("root");async function t(){const n=await fetch("/api/jadwal");if(!n.ok){e.textContent="Gagal memuat jadwal";return}const a=await n.json();e.innerHTML=a.map(o=>`<li>${o.tanggal} — ${o.lokasi}</li>`).join("")}t();
//# sourceMappingURL=index-4f2a9c1e.js.map
