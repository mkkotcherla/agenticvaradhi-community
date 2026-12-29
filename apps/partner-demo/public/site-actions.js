export async function list_partner_quotes() {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://agenticvaradhi-partner.vercel.app";
  return {
    origin,
    synthetic: true,
    supplier: "Origin-C Independent Partner (Beta Alternative)",
    quoteInr: 76200,
    deliveryDays: 4,
    capabilities: ["attestlease:procurement:operations"],
  };
}

export async function verify_partner_lease(args) {
  const origin = typeof window !== "undefined" ? window.location.origin : "https://agenticvaradhi-partner.vercel.app";
  const ok = Boolean(args && args.leaseId && args.nonce);
  return {
    origin,
    verified: ok,
    reason: ok ? "Envelope contains leaseId and nonce." : "Missing leaseId or nonce.",
  };
}
