export interface ServerConfig {
  productId: string;
  signingKey: JsonWebKey;
  maxDevices: number;
}

export function serverConfig(): ServerConfig | null {
  const productId = process.env.GUMROAD_PRODUCT_ID;
  try {
    const signingKey = JSON.parse(process.env.LICENSE_SIGNING_PRIVATE_KEY ?? '') as JsonWebKey;
    if (!productId || !signingKey.d) throw new Error('missing');
    const max = Number(process.env.MAX_DEVICES);
    return { productId, signingKey, maxDevices: Number.isInteger(max) && max > 0 ? max : 3 };
  } catch {
    console.error('License server is not configured: check GUMROAD_PRODUCT_ID and LICENSE_SIGNING_PRIVATE_KEY.');
    return null;
  }
}
