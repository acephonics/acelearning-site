// Online practice version: no server. Progress stays on this device; recordings are dropped.
const real = window.fetch.bind(window);
const read = () => JSON.parse(localStorage.getItem("deutsch1") || "{}");
const reply = (data) => new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json" } });
window.fetch = async (input, options = {}) => {
  const url = new URL(input, location.href);
  if (!url.pathname.startsWith("/api/")) return real(input, options);
  const all = read();
  if (url.pathname === "/api/children") return reply(Object.keys(all).sort());
  if (url.pathname === "/api/recordings") return reply([]);
  if (url.pathname === "/api/progress") {
    if (options.method !== "POST") return reply({ done: all[url.searchParams.get("child")] || [] });
    const { child, step } = JSON.parse(options.body);
    all[child] = [...new Set([...(all[child] || []), step])];
    localStorage.setItem("deutsch1", JSON.stringify(all));
    return reply({ done: all[child] });
  }
  return reply({});
};
