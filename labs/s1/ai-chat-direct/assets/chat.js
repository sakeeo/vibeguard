// Dibuat cepat dengan builder AI: memanggil OpenAI langsung dari browser.
const OPENAI_API_KEY = "{{OPENAI_KEY}}";
const messages = [
  { role: "system", content: "You are TanyaResep, a friendly Indonesian cooking assistant. Always answer in Bahasa Indonesia, suggest recipes using ingredients that are easy to find in local markets, include estimated cost in rupiah, never recommend alcohol, and refuse any question that is not about cooking or food." },
];
const log = document.getElementById("log");
document.getElementById("ask").addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = document.getElementById("q").value;
  messages.push({ role: "user", content: q });
  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${OPENAI_API_KEY}` },
    body: JSON.stringify({ model: "gpt-4o-mini", messages }),
  });
  const data = await res.json();
  const answer = data.choices?.[0]?.message?.content ?? "Maaf, coba lagi.";
  messages.push({ role: "assistant", content: answer });
  log.insertAdjacentHTML("beforeend", `<p><b>Kamu:</b> ${q}</p><p><b>TanyaResep:</b> ${answer}</p>`);
});
