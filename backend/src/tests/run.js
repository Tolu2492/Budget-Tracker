import assert from 'assert/strict';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {normalizeMerchantKey} from '../lib/categorization.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const taxonomyPath = path.resolve(__dirname, '../db/migrations/002_pfcv2_taxonomy.sql');
const taxonomySql = fs.readFileSync(taxonomyPath, 'utf8');

assert.equal(normalizeMerchantKey('  Wal-Mart #123  '), 'WAL MART 123');
assert.equal(normalizeMerchantKey('Café Rio'), 'CAFE RIO');
assert.equal(normalizeMerchantKey(''), null);

const detailed = [...taxonomySql.matchAll(/VALUES \('v2', 'detailed', '([^']+)', '([^']+)'\)/g)];
const primary = [...taxonomySql.matchAll(/VALUES \('v2', 'primary', '([^']+)', '([^']+)'\)/g)];
assert.equal(detailed.length, 127, 'Expected 127 PFCv2 detailed mappings');
assert.equal(primary.length, 18, 'Expected 18 PFCv2 primary mappings');

const detailedMap = new Map(detailed.map(function (match) { return [match[1], match[2]]; }));
assert.equal(detailedMap.get('TRANSPORTATION_TAXIS_AND_RIDE_SHARES'), 'transportation');
assert.equal(detailedMap.get('FOOD_AND_DRINK_GROCERIES'), 'groceries');
assert.equal(detailedMap.get('RENT_AND_UTILITIES_RENT'), 'housing');
assert.equal(detailedMap.get('GENERAL_SERVICES_INSURANCE'), 'insurance');
assert.equal(detailedMap.get('GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT'), 'taxes');

console.log('All categorization checks passed.');
