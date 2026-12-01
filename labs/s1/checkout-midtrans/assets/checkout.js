// Membuat transaksi Snap langsung dari browser. Kesalahan: server key Midtrans ikut di bundle.
var MIDTRANS_SERVER_KEY = "SB-{{MIDTRANS_SERVER}}";
var MIDTRANS_CLIENT_KEY = "SB-Mid-client-PublikBolehTerlihat";
document.body.dataset.clientKey = MIDTRANS_CLIENT_KEY;

document.getElementById("pay").addEventListener("click", function () {
  var orderId = "KS-" + Date.now();
  fetch("https://app.sandbox.midtrans.com/snap/v1/transactions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: "Basic " + btoa(MIDTRANS_SERVER_KEY + ":"),
    },
    body: JSON.stringify({ transaction_details: { order_id: orderId, gross_amount: 44000 } }),
  })
    .then(function (r) { return r.json(); })
    .then(function (t) { window.location.href = t.redirect_url; });
});
