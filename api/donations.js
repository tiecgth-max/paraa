module.exports = async function handler(request, response) {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  response.setHeader('Cache-Control', 'no-store');

  if (request.method === 'OPTIONS') {
    return response.status(204).end();
  }
  if (request.method !== 'GET') {
    return response.status(405).json({ error: 'method_not_allowed' });
  }

  const apiKey = process.env.EASYDONATE_API_KEY;
  const apiBase = (process.env.EASYDONATE_BASE_URL || 'https://easydonate.app').replace(/\/$/, '');
  if (!apiKey) {
    return response.status(503).json({ error: 'missing_server_configuration', message: 'ตั้งค่า EASYDONATE_API_KEY ใน Vercel Environment Variables ก่อนใช้งาน' });
  }

  try {
    const upstream = await fetch(`${apiBase}/api/v1/donations`, {
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' }
    });
    const body = await upstream.json().catch(() => ({ error: 'invalid_upstream_response' }));
    return response.status(upstream.status).json(body);
  } catch (error) {
    return response.status(502).json({ error: 'upstream_unavailable', message: 'ไม่สามารถเชื่อมต่อ EasyDonate ได้ในขณะนี้' });
  }
}
