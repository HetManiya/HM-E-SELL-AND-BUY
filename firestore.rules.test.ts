import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Firestore Security Rules Structural Invariants', () => {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
  const activePath = fs.existsSync(rulesPath) ? rulesPath : draftPath;
  const rulesText = fs.readFileSync(activePath, 'utf8');

  it('uses rules_version 2 and default-deny catch-all', () => {
    expect(rulesText).toContain("rules_version = '2';");
    expect(rulesText).toContain('match /{document=**}');
    expect(rulesText).toContain('allow read, write: if false;');
  });

  it('enforces verified user and admin email check', () => {
    expect(rulesText).toContain('request.auth.token.email_verified == true');
    expect(rulesText).toContain("request.auth.token.email == 'hetmaniya165@gmail.com'");
  });

  it('isolates PII in private subcollections and enforces validation helpers', () => {
    expect(rulesText).toContain('match /private/{docId}');
    expect(rulesText).toContain('isValidUserPublic');
    expect(rulesText).toContain('isValidSellerKyc');
    expect(rulesText).toContain('isValidOrder');
    expect(rulesText).toContain('isValidProduct');
    expect(rulesText).toContain('affectedKeys().hasOnly');
  });

  it('prevents self-escalation on user and seller creation', () => {
    expect(rulesText).toContain("incoming().role == 'customer'");
    expect(rulesText).toContain("incoming().status == 'pending'");
  });
});
