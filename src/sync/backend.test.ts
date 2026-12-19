import { describe, expect, it } from 'vitest';
import { ConfigError, parseFirebaseConfig } from './backend';

const pasted = `// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyTEST-key_123",
  authDomain: "friend-app-1234.firebaseapp.com",
  projectId: "friend-app-1234",
  storageBucket: "friend-app-1234.firebasestorage.app",
  messagingSenderId: "111",
  appId: "1:111:web:abc",
  measurementId: "G-XYZ"
};`;

describe('parseFirebaseConfig', () => {
  it('reads the block copied from the Firebase console', () => {
    expect(parseFirebaseConfig(pasted)).toEqual({
      apiKey: 'AIzaSyTEST-key_123',
      authDomain: 'friend-app-1234.firebaseapp.com',
      projectId: 'friend-app-1234',
      storageBucket: 'friend-app-1234.firebasestorage.app',
      messagingSenderId: '111',
      appId: '1:111:web:abc',
    });
  });

  it('reads JSON too', () => {
    const json = JSON.stringify({ apiKey: 'k', authDomain: 'a.firebaseapp.com', projectId: 'abcd', appId: 'x' });
    expect(parseFirebaseConfig(json).projectId).toBe('abcd');
  });

  it('explains what is wrong', () => {
    expect(() => parseFirebaseConfig('hello')).toThrow(ConfigError);
    expect(() => parseFirebaseConfig('apiKey: "k", projectId: "abcd"')).toThrow('missing: authDomain, appId');
    expect(() => parseFirebaseConfig('apiKey:"k",authDomain:"a",projectId:"NO SPACES",appId:"x"')).toThrow(
      'projectId',
    );
  });
});
