const DEFAULT_BACKEND_URL = 'https://pacelog-api.onrender.com';

interface Env {
  BACKEND_URL?: string;
}

type WorkersRequestInit = RequestInit & {
  duplex?: 'half';
};

export async function onRequest({
  request,
  env,
}: {
  request: Request;
  env?: Env;
}) {
  const baseBackendUrl = (env?.BACKEND_URL || DEFAULT_BACKEND_URL).replace(/\/+$/, '');
  const url = new URL(request.url);
  const backendUrl = `${baseBackendUrl}${url.pathname}${url.search}`;

  // Copia headers removendo `host` (para não conflitar com o upstream) e preserva contexto de proxy
  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.delete('host');
  forwardHeaders.set('x-forwarded-host', url.host);
  forwardHeaders.set('x-forwarded-proto', url.protocol.replace(':', ''));

  const init: WorkersRequestInit = {
    method: request.method,
    headers: forwardHeaders,
    redirect: 'manual',
  };

  if (request.method !== 'GET' && request.method !== 'HEAD') {
    init.body = request.body;
    // Necessário para streaming de body no Workers runtime
    init.duplex = 'half';
  }

  let backendRes: Response;
  try {
    backendRes = await fetch(backendUrl, init);
  } catch {
    return new Response(
      JSON.stringify({
        error: {
          code: 'UPSTREAM_UNAVAILABLE',
          message: 'Servidor temporariamente indisponível. Tente novamente em instantes.',
        },
      }),
      {
        status: 502,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  }

  // Reconstrói os headers da resposta, reescrevendo Set-Cookie para remover
  // o atributo Domain do backend e reescrevendo redirects absolutos do upstream.
  const responseHeaders = new Headers(backendRes.headers);
  const location = responseHeaders.get('location');
  if (location && location.startsWith(baseBackendUrl)) {
    responseHeaders.set('location', location.slice(baseBackendUrl.length) || '/');
  }

  const headersWithGetSetCookie = backendRes.headers as Headers & {
    getSetCookie?: () => string[];
  };
  const rawCookies =
    typeof headersWithGetSetCookie.getSetCookie === 'function'
      ? headersWithGetSetCookie.getSetCookie()
      : backendRes.headers.get('set-cookie')
        ? [backendRes.headers.get('set-cookie')!]
        : [];

  if (rawCookies.length > 0) {
    responseHeaders.delete('set-cookie');
    for (const cookie of rawCookies) {
      // Remove "Domain=..." para que o cookie seja válido para o domínio atual
      const sanitized = cookie.replace(/;\s*Domain=[^;]*/gi, '');
      responseHeaders.append('set-cookie', sanitized);
    }
  }

  return new Response(backendRes.body, {
    status: backendRes.status,
    statusText: backendRes.statusText,
    headers: responseHeaders,
  });
}
