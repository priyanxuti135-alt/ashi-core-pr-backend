const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const OTP_TTL_MINUTES = 10;

function generateCode() {
  // Cryptographically strong 6-digit code, zero-padded
  const n = crypto.randomInt(0, 1000000);
  return String(n).padStart(6, '0');
}

async function hashCode(code) {
  return bcrypt.hash(code, 10);
}

async function compareCode(code, hash) {
  return bcrypt.compare(code, hash);
}

function expiryDate() {
  return new Date(Date.now() + OTP_TTL_MINUTES * 60 * 1000);
}

module.exports = { generateCode, hashCode, compareCode, expiryDate, OTP_TTL_MINUTES };
