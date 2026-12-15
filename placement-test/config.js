// Addresses of the private test server (the same server; the second is used if the first does not answer).
// On this computer the test server also serves these pages.
window.PT_HOSTS = ['localhost', '127.0.0.1'].includes(location.hostname) ? [''] : ['https://ace-placement-test-1027643463460.us-central1.run.app', 'https://ace-placement-test-4mpw3etvjq-uc.a.run.app'];
// Repeats a request when the connection drops. Every repeated request is safe to send twice.
window.ptFetch = async (path, options = {}, tries = 5) => {
  for (let i = 0; ; i++) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 12000);
    try {
      const r = await fetch(window.PT_HOSTS[i % window.PT_HOSTS.length] + path, { ...options, signal: stop.signal });
      const body = await r.blob();
      if (r.status >= 500 && i < tries - 1) throw new Error('server');
      return { ok: r.ok, status: r.status, blob: body, json: async () => JSON.parse(await body.text()) };
    } catch (e) { if (i >= tries - 1) throw e; } finally { clearTimeout(timer); }
    await new Promise((ok) => setTimeout(ok, 400 * (i + 1)));
  }
};
