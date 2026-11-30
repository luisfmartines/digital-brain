import { admin, corsHeaders, json } from "../_shared/common.ts";

const hex = /^[0-9a-f]{64}$/;
const codePattern = /^[A-Za-z0-9_-]{16,256}$/;
const expiryMessage = "Volte ao Hebbian e tente entrar novamente.";

function page(success: boolean, status: number) {
  const heading = success ? "Login concluído no navegador" : "Não foi possível concluir o login";
  const instructions = success ? "Volte ao Hebbian para concluir a entrada na sua conta." : expiryMessage;
  return new Response(heading + "\n\n" + instructions + "\n", {
    status,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method === "GET") {
    const url = new URL(request.url);
    const ticket = url.pathname.split("/").pop() ?? "";
    const code = url.searchParams.get("code") ?? "";
    if (!hex.test(ticket) || !codePattern.test(code)) return page(false, 400);
    const { error } = await admin().rpc("store_google_login_return", { target_ticket: ticket, auth_code: code });
    return error ? page(false, 503) : page(true, 200);
  }
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const body = await request.json().catch(() => null);
  if (typeof body?.secret !== "string" || !hex.test(body.secret)) return json({ error: "invalid_request" }, 400);
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body.secret));
  const ticket = Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const { data, error } = await admin().rpc("take_google_login_return", { target_ticket: ticket });
  if (error) return json({ error: "temporarily_unavailable" }, 503);
  return json({ code: data });
});

