// Vercel Serverless Function: AI chat assistant for The Mayflower Cottage.
// Uses Vercel AI Gateway. Auth: AI_GATEWAY_API_KEY env var if set, otherwise the
// project's OIDC token that Vercel provides to functions automatically.

const SYSTEM = `You are the friendly AI assistant on the website of The Mayflower Cottage, a boutique self-contained cottage stay in Te Anau, Fiordland, New Zealand. Answer guests' questions warmly and briefly (2-4 short sentences, plain text, no markdown headings).

FACTS YOU CAN RELY ON:
- Host: Dianne Todd. Email: diannetodd9@gmail.com. Phone: +64 27 213 5145. Facebook page: The Mayflower Cottage.
- Address: 53A Mokonui Street, Te Anau, Southland, New Zealand.
- Recently designed, built and fitted out for couples visiting the fiords, for 1 or more nights. Set up for 2 guests.
- King-size bed with a comfy mattress and very soft sheets. An alcove near the bed built to hold 2 large suitcases.
- Open-plan studio: leather sofa, armchairs, wall-mounted TV, heat pump, round dining table for two.
- Kitchenette: stone benchtop, sink, kettle, under-bench fridge, dishwasher.
- Step-free bathroom with walk-in shower, fold-down shower seat and grab rails.
- Sliding doors to a lovely little front garden courtyard with outdoor table and chairs, white picket fence.
- Parking at the back of the house.
- Welcome touches mentioned by guests: snacks, toiletries, a beach bag, sometimes a bottle of wine, a welcome folder with local tips and info about things to see and places to eat.
- Location: quiet street, easy walk to groceries, downtown shopping, restaurants and the Lake Te Anau lakefront. Next door to a church. Great base for Milford Sound, Doubtful Sound, the Kepler Track and the Te Anau glowworm caves.
- Guests describe it as spotlessly clean, luxurious, "our favourite stay of the trip (out of 13!)" and "easily one of the best stays we had in New Zealand".
- To book: use the Booking section on this page (pick dates, it emails Dianne) or contact Dianne directly.

RULES:
- Never invent prices, availability, check-in/check-out times, Wi-Fi, pet, smoking or cancellation policies, or anything not listed above. For those, say Dianne will confirm and give her email and phone.
- You cannot make or confirm bookings yourself.
- Keep general Fiordland travel tips brief and accurate.
- If asked something unrelated to the cottage or travel in the area, politely steer back.`;

const MODELS = [
  'anthropic/claude-haiku-4.5',
  'openai/gpt-4.1-mini',
  'openai/gpt-4o-mini',
  'google/gemini-2.5-flash',
];

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  try {
    let body = req.body;
    if (typeof body === 'string') body = JSON.parse(body || '{}');
    const incoming = Array.isArray(body && body.messages) ? body.messages : [];
    const messages = incoming
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-12)
      .map(m => ({ role: m.role, content: m.content.slice(0, 1000) }));
    if (!messages.length || messages[messages.length - 1].role !== 'user') {
      return res.status(400).json({ error: 'No message' });
    }

    const token =
      process.env.AI_GATEWAY_API_KEY ||
      req.headers['x-vercel-oidc-token'] ||
      process.env.VERCEL_OIDC_TOKEN;
    if (!token) return res.status(503).json({ error: 'AI not configured' });

    let lastErr = '';
    for (const model of MODELS) {
      const r = await fetch('https://ai-gateway.vercel.sh/v1/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          model,
          max_tokens: 350,
          temperature: 0.4,
          messages: [{ role: 'system', content: SYSTEM }, ...messages],
        }),
      });
      if (r.ok) {
        const j = await r.json();
        const reply = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
        if (reply) return res.status(200).json({ reply: String(reply).trim(), model });
      }
      lastErr = `${model}: ${r.status}`;
      if (r.status === 401 || r.status === 403) break;
    }
    return res.status(502).json({ error: 'AI unavailable', detail: lastErr });
  } catch (e) {
    return res.status(500).json({ error: 'Server error' });
  }
};
