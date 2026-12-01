// Panel admin: memakai service_role supaya "tidak kena RLS". Ini kesalahan: key ini ikut terkirim ke browser.
const SUPABASE_URL = "https://kuebundaadminref0000.supabase.co";
const SUPABASE_SERVICE_ROLE_KEY = "{{SERVICE_ROLE_JWT:kuebundaadminref0000}}";

function createClient(url, key) {
  const headers = { apikey: key, authorization: `Bearer ${key}` };
  return {
    from(table) {
      return {
        select: async (cols = "*") => {
          const r = await fetch(`${url}/rest/v1/${table}?select=${cols}&order=created_at.desc`, { headers });
          return { data: r.ok ? await r.json() : [], error: r.ok ? null : await r.text() };
        },
        update: async (patch, id) =>
          fetch(`${url}/rest/v1/${table}?id=eq.${id}`, { method: "PATCH", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(patch) }),
      };
    },
  };
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
const { data } = await supabase.from("orders").select();
document.querySelector("#orders tbody").innerHTML = (data ?? [])
  .map((o) => `<tr><td>${o.id}</td><td>${o.customer_name}</td><td>${o.total}</td><td>${o.status}</td></tr>`)
  .join("");
