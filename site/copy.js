document.querySelectorAll('[data-copy]').forEach(b=>b.addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Tersalin ✓';document.getElementById('copied').textContent='Perintah disalin.';}
  catch{document.getElementById('copied').textContent='Salin manual: '+b.dataset.copy;}
  setTimeout(()=>{b.textContent='Salin'},2000);
}));
