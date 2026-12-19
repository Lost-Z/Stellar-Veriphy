#!/usr/bin/env node
/**
 * Contract event decoding example
 *
 * Decodes supported registry events using the documented event names and
 * supported interfaces (see docs/INTEGRATION_GUIDE.md).
 *
 * Usage:
 *   node scripts/contract-event-decode-example.mjs                 # bundled fixture
 *   node scripts/contract-event-decode-example.mjs events.json     # JSON array of raw events
 *   node scripts/contract-event-decode-example.mjs --json events.json
 *
 * Input format: a JSON array of raw registry events, each shaped like:
 *   {
 *     "contractId": "C...",            // optional
 *     "ledger": 1234,                  // optional
 *     "topic": ["AAAADwAAAAdyZWdpc3Rlcg==", "..."],  // base64 XDR topics
 *     "value": "AAAA..."               // base64 XDR value
 *   }
 *
 * Exits non-zero on malformed input or unknown event names so it can be run
 * as part of repository checks.
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

/**
 * Supported registry events, keyed by the documented event name.
 * Each entry describes the topic layout and the payload fields.
 */
const SUPPORTED_EVENTS = {
  register: {
    description: 'A new registry entry was registered.',
    topics: ['register', 'owner'],
    fields: ['owner', 'name', 'metadata'],
  },
  update: {
    description: 'An existing registry entry was updated.',
    topics: ['update', 'owner'],
    fields: ['owner', 'name', 'metadata'],
  },
  transfer: {
    description: 'Ownership of a registry entry was transferred.',
    topics: ['transfer', 'from', 'to'],
    fields: ['from', 'to', 'name'],
  },
  revoke: {
    description: 'A registry entry was revoked.',
    topics: ['revoke', 'owner'],
    fields: ['owner', 'name'],
  },
  renew: {
    description: 'A registry entry was renewed.',
    topics: ['renew', 'owner'],
    fields: ['owner', 'name', 'expiresAt'],
  },
};

const EVENT_NAMES = Object.keys(SUPPORTED_EVENTS);

/**
 * Minimal ScVal (XDR) decoder for the subset of types used by registry events.
 * Supports: symbol, string, address, u32/u64/i32/i64, bool, bytes, vec, map.
 */
class ScValDecoder {
  constructor(buffer) {
    this.buffer = buffer;
    this.offset = 0;
  }

  remaining() {
    return this.buffer.length - this.offset;
  }

  readUInt32() {
    if (this.remaining() < 4) throw new Error('Unexpected end of XDR data (u32)');
    const value = this.buffer.readUInt32BE(this.offset);
    this.offset += 4;
    return value;
  }

  readInt32() {
    if (this.remaining() < 4) throw new Error('Unexpected end of XDR data (i32)');
    const value = this.buffer.readInt32BE(this.offset);
    this.offset += 4;
    return value;
  }

  readUInt64() {
    if (this.remaining() < 8) throw new Error('Unexpected end of XDR data (u64)');
    const value = this.buffer.readBigUInt64BE(this.offset);
    this.offset += 8;
    return value;
  }

  readInt64() {
    if (this.remaining() < 8) throw new Error('Unexpected end of XDR data (i64)');
    const value = this.buffer.readBigInt64BE(this.offset);
    this.offset += 8;
    return value;
  }

  readBytes(length) {
    if (this.remaining() < length) throw new Error('Unexpected end of XDR data (bytes)');
    const value = this.buffer.subarray(this.offset, this.offset + length);
    this.offset += length;
    return value;
  }

  readOpaque() {
    const length = this.readUInt32();
    const data = this.readBytes(length);
    // XDR pads opaque data to a 4-byte boundary.
    const padding = (4 - (length % 4)) % 4;
    if (padding > 0) this.readBytes(padding);
    return data;
  }

  readString() {
    return this.readOpaque().toString('utf8');
  }

  readAddress() {
    const type = this.readUInt32();
    switch (type) {
      case 0: // SC_ADDRESS_TYPE_ACCOUNT
        return `G${this.readBytes(32).toString('hex').toUpperCase()}`;
      case 1: // SC_ADDRESS_TYPE_CONTRACT
        return `C${this.readBytes(32).toString('hex').toUpperCase()}`;
      default:
        throw new Error(`Unsupported address type: ${type}`);
    }
  }

  readScVal() {
    const type = this.readUInt32();
    switch (type) {
      case 0: // SCV_BOOL
        return this.readUInt32() !== 0;
      case 1: // SCV_VOID
        return null;
      case 2: // SCV_ERROR
        return { error: this.readUInt32() };
      case 3: // SCV_U32
        return this.readUInt32();
      case 4: // SCV_I32
        return this.readInt32();
      case 5: // SCV_U64
        return this.readUInt64();
      case 6: // SCV_I64
        return this.readInt64();
      case 7: // SCV_TIMEPOINT
        return this.readUInt64();
      case 8: // SCV_DURATION
        return this.readUInt64();
      case 9: // SCV_U128
        return this.readUInt64() * 2n ** 64n + this.readUInt64();
      case 10: // SCV_I128
        return this.readInt64() * 2n ** 64n + this.readUInt64();
      case 11: // SCV_U256
        return this.readBytes(32);
      case 12: // SCV_I256
        return this.readBytes(32);
      case 13: // SCV_BYTES
        return this.readOpaque();
      case 14: // SCV_STRING
        return this.readString();
      case 15: // SCV_SYMBOL
        return this.readString();
      case 16: // SCV_VEC
        return this.readVec();
      case 17: // SCV_MAP
        return this.readMap();
      case 18: // SCV_ADDRESS
        return this.readAddress();
      default:
        throw new Error(`Unsupported ScVal type: ${type}`);
    }
  }

  readVec() {
    const hasValue = this.readUInt32() !== 0;
    if (!hasValue) return [];
    const length = this.readUInt32();
    const items = [];
    for (let i = 0; i < length; i += 1) {
      items.push(this.readScVal());
    }
    return items;
  }

  readMap() {
    const hasValue = this.readUInt32() !== 0;
    if (!hasValue) return {};
    const length = this.readUInt32();
    const map = {};
    for (let i = 0; i < length; i += 1) {
      const key = this.readScVal();
      const value = this.readScVal();
      map[String(key)] = value;
    }
    return map;
  }
}

function decodeBase64Xdr(base64, label) {
  if (typeof base64 !== 'string' || base64.length === 0) {
    throw new Error(`Missing or invalid base64 XDR for ${label}`);
  }
  const buffer = Buffer.from(base64, 'base64');
  if (buffer.length === 0) {
    throw new Error(`Empty XDR payload for ${label}`);
  }
  return buffer;
}

function decodeScVal(base64, label) {
  const buffer = decodeBase64Xdr(base64, label);
  const decoder = new ScValDecoder(buffer);
  const value = decoder.readScVal();
  if (decoder.remaining() !== 0) {
    throw new Error(`Trailing bytes after decoding ${label}`);
  }
  return value;
}

function normalizeValue(value) {
  if (typeof value === 'bigint') return value.toString();
  if (Buffer.isBuffer(value)) return value.toString('base64');
  if (Array.isArray(value)) return value.map(normalizeValue);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, entry] of Object.entries(value)) {
      out[key] = normalizeValue(entry);
    }
    return out;
  }
  return value;
}

function decodeEvent(rawEvent, index) {
  if (!rawEvent || typeof rawEvent !== 'object' || Array.isArray(rawEvent)) {
    throw new Error(`Event at index ${index} must be an object`);
  }

  const { topic, value } = rawEvent;
  if (!Array.isArray(topic) || topic.length === 0) {
    throw new Error(`Event at index ${index} is missing a non-empty "topic" array`);
  }

  const decodedTopics = topic.map((entry, topicIndex) =>
    decodeScVal(entry, `event[${index}].topic[${topicIndex}]`),
  );

  const eventName = String(decodedTopics[0]);
  if (!EVENT_NAMES.includes(eventName)) {
    throw new Error(
      `Event at index ${index} has unknown event name "${eventName}". ` +
        `Supported events: ${EVENT_NAMES.join(', ')}`,
    );
  }

  const spec = SUPPORTED_EVENTS[eventName];
  const decodedValue = decodeScVal(value, `event[${index}].value`);

  const payload = {};
  if (decodedValue && typeof decodedValue === 'object' && !Array.isArray(decodedValue)) {
    for (const field of spec.fields) {
      if (field in decodedValue) {
        payload[field] = normalizeValue(decodedValue[field]);
      }
    }
    for (const [key, entry] of Object.entries(decodedValue)) {
      if (!(key in payload)) {
        payload[key] = normalizeValue(entry);
      }
    }
  } else {
    payload.value = normalizeValue(decodedValue);
  }

  return {
    index,
    contractId: rawEvent.contractId ?? null,
    ledger: rawEvent.ledger ?? null,
    name: eventName,
    description: spec.description,
    topics: decodedTopics.map(normalizeValue),
    payload,
  };
}

function loadFixture() {
  const fixturePath = resolve(__dirname, 'fixtures', 'registry-events.json');
  return JSON.parse(readFileSync(fixturePath, 'utf8'));
}

function main() {
  const args = process.argv.slice(2);
  let jsonOutput = false;
  let inputPath = null;

  for (const arg of args) {
    if (arg === '--json') {
      jsonOutput = true;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: node scripts/contract-event-decode-example.mjs [--json] [events.json]',
      );
      return;
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (inputPath === null) {
      inputPath = arg;
    } else {
      throw new Error(`Unexpected argument: ${arg}`);
    }
  }

  const rawEvents = inputPath
    ? JSON.parse(readFileSync(resolve(process.cwd(), inputPath), 'utf8'))
    : loadFixture();

  if (!Array.isArray(rawEvents)) {
    throw new Error('Input must be a JSON array of raw registry events');
  }

  const decoded = rawEvents.map((event, index) => decodeEvent(event, index));

  if (jsonOutput) {
    console.log(JSON.stringify(decoded, null, 2));
  } else {
    for (const event of decoded) {
      console.log(`#${event.index} ${event.name} — ${event.description}`);
      if (event.contractId) console.log(`  contract: ${event.contractId}`);
      if (event.ledger !== null) console.log(`  ledger:   ${event.ledger}`);
      console.log(`  topics:   ${JSON.stringify(event.topics)}`);
      console.log(`  payload:  ${JSON.stringify(event.payload)}`);
    }
    console.log(`\nDecoded ${decoded.length} event(s) successfully.`);
  }
}

try {
  main();
} catch (error) {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}