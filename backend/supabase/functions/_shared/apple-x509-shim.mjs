// Supabase's Edge runtime does not implement every part of node:crypto's
// X509Certificate: `raw`, `toString()`, `verify()`, `infoAccess` and
// `fingerprint256` throw "Not implemented" or return nothing (measured on
// supabase-edge-runtime 1.79.1, Deno 2.1.4 compatible, 2026-12-06). Apple's
// server library needs the first four to check a certificate chain and its
// revocation status.
//
// This fills in exactly those five members and nothing else. Parsing, validity
// dates, subject, issuer and public keys stay with the runtime. The signature
// itself is checked by the runtime's own crypto.verify; jsrsasign, which
// Apple's library already depends on, only reads fields out of the certificate.
// backend/apple-signed-data/x509-shim.test.mjs compares every member with
// Node's own implementation.
//
// One more difference: the runtime names elliptic curves "p256", "p384",
// "p521" where Node says "prime256v1", "secp384r1", "secp521r1". The
// jsonwebtoken package inside Apple's library compares that name with Node's
// before it checks or makes an ES256 signature, so the names are translated.
// Only the label changes; the key and the signature check are untouched.
import {Buffer} from 'node:buffer';

const PEM = /-----BEGIN CERTIFICATE-----([A-Za-z0-9+/=\s]+)-----END CERTIFICATE-----/;
// Signature algorithm name -> digest and the only key type allowed to have made it.
const SIGNATURES = Object.freeze({
  SHA256withECDSA: ['sha256', 'ec'], SHA384withECDSA: ['sha384', 'ec'], SHA512withECDSA: ['sha512', 'ec'],
  SHA256withRSA: ['sha256', 'rsa'], SHA384withRSA: ['sha384', 'rsa'], SHA512withRSA: ['sha512', 'rsa'],
});
const ACCESS = Object.freeze({ocsp: 'OCSP', caissuer: 'CA Issuers'});

const CURVES = Object.freeze({p256: 'prime256v1', p384: 'secp384r1', p521: 'secp521r1'});
export const nodeCurveName = name => (Object.hasOwn(CURVES, name) ? CURVES[name] : name);

// Returns true when the runtime needed the translation and it was installed.
function alignCurveNames(nodeCrypto) {
  const probe = nodeCrypto.generateKeyPairSync('ec', {namedCurve: 'prime256v1'}).publicKey;
  if (probe.asymmetricKeyDetails?.namedCurve === 'prime256v1') return false;
  for (let proto = Object.getPrototypeOf(probe); proto; proto = Object.getPrototypeOf(proto)) {
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'asymmetricKeyDetails');
    if (typeof descriptor?.get !== 'function') continue;
    const read = descriptor.get;
    Object.defineProperty(proto, 'asymmetricKeyDetails', {...descriptor, get() {
      const details = read.call(this);
      return details && typeof details.namedCurve === 'string' ? {...details, namedCurve: nodeCurveName(details.namedCurve)} : details;
    }});
    return true;
  }
  return false;
}

function toDer(input) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'latin1') : Buffer.from(input);
  if (bytes.length > 10 && bytes[0] === 0x2d) {
    const match = PEM.exec(bytes.toString('latin1'));
    if (!match) throw new TypeError('Invalid certificate');
    return Buffer.from(match[1].replace(/\s+/g, ''), 'base64');
  }
  return bytes;
}

/**
 * Replace `nodeCrypto.X509Certificate` (the object CommonJS `require('crypto')`
 * returns) with a subclass that implements the missing members, and align curve names. Returns the
 * subclass. Safe to call more than once.
 */
export function installAppleX509Shim(nodeCrypto, jsrsasign) {
  const Native = nodeCrypto.X509Certificate;
  if (Native.veldrynX509Shim === true) return Native;
  alignCurveNames(nodeCrypto);
  const ders = new WeakMap();
  const parsed = certificate => {
    const reader = new jsrsasign.X509();
    reader.readCertHex(ders.get(certificate).toString('hex'));
    return reader;
  };
  class X509Certificate extends Native {
    constructor(input) {
      const der = toDer(input);
      super(der);
      ders.set(this, der);
    }
    get raw() { return Buffer.from(ders.get(this)); }
    toString() {
      const lines = ders.get(this).toString('base64').match(/.{1,64}/g) ?? [];
      return '-----BEGIN CERTIFICATE-----\n' + lines.join('\n') + '\n-----END CERTIFICATE-----\n';
    }
    get fingerprint256() {
      const hex = nodeCrypto.createHash('sha256').update(ders.get(this)).digest('hex').toUpperCase();
      return hex.match(/../g).join(':');
    }
    // "OCSP - URI:<url>\nCA Issuers - URI:<url>", in certificate order, or
    // undefined when the certificate has no such extension.
    get infoAccess() {
      const extension = parsed(this).getExtAuthorityInfoAccess();
      if (!extension || !Array.isArray(extension.array)) return undefined;
      const lines = [];
      for (const entry of extension.array) {
        for (const [kind, label] of Object.entries(ACCESS)) {
          if (typeof entry[kind] === 'string') lines.push(label + ' - URI:' + entry[kind]);
        }
      }
      return lines.length ? lines.join('\n') : undefined;
    }
    // True only when this certificate's signature was made by `publicKey`.
    // Anything unexpected is "not verified".
    verify(publicKey) {
      try {
        const reader = parsed(this);
        const rule = SIGNATURES[reader.getSignatureAlgorithmField()];
        if (!rule || publicKey.asymmetricKeyType !== rule[1]) return false;
        // Element 0 of the certificate is the signed body, exactly as encoded.
        const body = Buffer.from(jsrsasign.ASN1HEX.getTLVbyList(reader.hex, 0, [0]), 'hex');
        const signature = Buffer.from(reader.getSignatureValueHex(), 'hex');
        if (body.length < 50 || signature.length < 8) return false;
        return nodeCrypto.verify(rule[0], body, publicKey, signature) === true;
      } catch { return false; }
    }
  }
  Object.defineProperty(X509Certificate, 'veldrynX509Shim', {value: true});
  nodeCrypto.X509Certificate = X509Certificate;
  return X509Certificate;
}
