// The same browser cart and checkout details yield the same reference, even in two tabs.
export async function checkoutRequestKey(snapshot, body) {
  try {
    const cartKey = 'sl-cart';
    if (
      JSON.stringify(JSON.parse(localStorage.getItem(cartKey) || '[]')) !==
      snapshot
    ) {
      throw new Error(
        'Your bag changed in another tab. Reload checkout to review it.',
      );
    }
    const generationKey = 'sl-cart-generation';
    let generation = localStorage.getItem(generationKey);
    if (!generation) {
      localStorage.setItem(generationKey, crypto.randomUUID());
      generation = localStorage.getItem(generationKey);
    }
    const data = await crypto.subtle.digest(
      'SHA-256',
      new TextEncoder().encode(generation + JSON.stringify(body)),
    );
    const hash = Array.from(new Uint8Array(data), (byte) =>
      byte.toString(16).padStart(2, '0'),
    ).join('');
    return [
      hash.slice(0, 8),
      hash.slice(8, 12),
      hash.slice(12, 16),
      hash.slice(16, 20),
      hash.slice(20, 32),
    ].join('-');
  } catch (error) {
    if (error.message?.startsWith('Your bag changed')) throw error;
    return crypto.randomUUID();
  }
}
