// Hanya key publik di browser: Supabase publishable, Firebase apiKey (Analytics), Stripe publishable.
const SUPABASE_URL = "https://catatanbelajarref000.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "{{SB_PUBLISHABLE}}";
const firebaseConfig = { apiKey: "AIzaSyD-publik-lab-000000000", authDomain: "catatan-belajar.firebaseapp.com", appId: "1:000000000000:web:lab" };
const STRIPE_PUBLISHABLE_KEY = "pk_test_LabPublishableCatatanBelajar000000";

document.getElementById("login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("email").value;
  await fetch(`${SUPABASE_URL}/auth/v1/otp`, {
    method: "POST",
    headers: { apikey: SUPABASE_PUBLISHABLE_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email }),
  });
  document.body.dataset.sent = "1";
});
console.debug("config", { firebaseConfig, STRIPE_PUBLISHABLE_KEY });
