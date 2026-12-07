// The Edge runtime shim must behave exactly like Node's own X509Certificate for
// the members Apple's library uses. Node implements all of them, so each is
// compared with the native result here.
import assert from 'node:assert/strict';
import test from 'node:test';
import {Buffer} from 'node:buffer';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {X509Certificate as Native} from 'node:crypto';
import {installAppleX509Shim} from '../supabase/functions/_shared/apple-x509-shim.mjs';

const require = createRequire(import.meta.url);
const nodeCrypto = require('node:crypto');
const jsrsasign = require('jsrsasign');
const fixture = JSON.parse(readFileSync(new URL('./x509-shim.fixture.json', import.meta.url), 'utf8'));
const der = name => Buffer.from(fixture[name], 'base64');
const Shim = installAppleX509Shim(nodeCrypto, jsrsasign);
test.after(() => { nodeCrypto.X509Certificate = Native; });

test('installs once and is what CommonJS require("crypto") hands out', () => {
  assert.notEqual(Shim, Native);
  assert.equal(installAppleX509Shim(nodeCrypto, jsrsasign), Shim);
  assert.equal(require('crypto').X509Certificate, Shim);
});

test('raw, toString, fingerprint256 and infoAccess equal the native values', () => {
  const certificates = ['root', 'intermediate', 'leaf'].map(der);
  if (process.env.VELDRYN_APPLE_ROOT_G3) certificates.push(readFileSync(process.env.VELDRYN_APPLE_ROOT_G3));
  for (const bytes of certificates) {
    const shim = new Shim(bytes), native = new Native(bytes);
    assert.deepEqual(shim.raw, native.raw);
    assert.equal(shim.toString(), native.toString());
    assert.equal(shim.fingerprint256, native.fingerprint256);
    assert.equal(shim.infoAccess, native.infoAccess);
    assert.equal(shim.validFrom, native.validFrom);
    assert.equal(shim.subject, native.subject);
    assert.equal(shim.ca, native.ca);
    // PEM input is accepted like the native class accepts it.
    assert.deepEqual(new Shim(native.toString()).raw, native.raw);
    assert.deepEqual(new Shim(Buffer.from(native.toString())).raw, native.raw);
  }
});

test('verify agrees with the native check for every signer and for altered certificates', () => {
  const names = ['root', 'intermediate', 'leaf'];
  for (const subject of names) for (const signer of names) {
    const expected = new Native(der(subject)).verify(new Native(der(signer)).publicKey);
    assert.equal(new Shim(der(subject)).verify(new Shim(der(signer)).publicKey), expected, subject + ' by ' + signer);
  }
  assert.equal(new Shim(der('intermediate')).verify(new Shim(der('root')).publicKey), true);
  assert.equal(new Shim(der('leaf')).verify(new Shim(der('intermediate')).publicKey), true);
  assert.equal(new Shim(der('leaf')).verify(new Shim(der('root')).publicKey), false);
  // Flip one bit at a time in the signed body and in the signature: never verified.
  const leaf = der('leaf'), issuer = new Shim(der('intermediate')).publicKey;
  let checked = 0;
  for (const offset of [40, 120, 200, 300, leaf.length - 40, leaf.length - 10, leaf.length - 1]) {
    const altered = Buffer.from(leaf); altered[offset] ^= 1;
    let shim; try { shim = new Shim(altered); } catch { continue; }
    assert.equal(shim.verify(issuer), false, 'offset ' + offset); checked++;
  }
  assert.ok(checked >= 3);
  assert.equal(new Shim(leaf).verify({export() { throw Error('no'); }}), false);
  assert.throws(() => new Shim(new Uint8Array(200)));
  if (process.env.VELDRYN_APPLE_ROOT_G3) {
    const apple = new Shim(readFileSync(process.env.VELDRYN_APPLE_ROOT_G3));
    assert.equal(apple.verify(apple.publicKey), true);
    assert.equal(apple.verify(issuer), false);
  }
});

test("Apple's library verifies a signed transaction through the shim and refuses an altered one", async () => {
  const {SignedDataVerifier, Environment} = require('@apple/app-store-server-library');
  // Online checks are off only because these are throwaway test certificates with no OCSP responder.
  const verifier = new SignedDataVerifier([der('root')], false, Environment.SANDBOX, 'com.elroybenjamins.veldryn');
  assert.ok(verifier.rootCertificates[0] instanceof Shim);
  const decoded = await verifier.verifyAndDecodeTransaction(fixture.transaction);
  assert.equal(decoded.transactionId, '100000000000001');
  const [head, body, signature] = fixture.transaction.split('.');
  const forged = Buffer.from(body, 'base64url').toString().replace('"vip"', '"vipplus"');
  await assert.rejects(verifier.verifyAndDecodeTransaction(head + '.' + Buffer.from(forged).toString('base64url') + '.' + signature));
  const other = new SignedDataVerifier([der('intermediate')], false, Environment.SANDBOX, 'com.elroybenjamins.veldryn');
  await assert.rejects(other.verifyAndDecodeTransaction(fixture.transaction));
});
