import { describe, expect, it } from 'vitest';
import { buildMetaBusinessLoginUrl, diagnoseMetaBusinessLogin } from './metaBusinessLogin';

describe('buildMetaBusinessLoginUrl', () => {
  it('uses the Business Login configuration instead of standard OAuth scopes', () => {
    const url = new URL(buildMetaBusinessLoginUrl({
      appId: '123456',
      configurationId: '987654321',
      graphVersion: 'v26.0',
      redirectUri: 'https://www.vindistream.com/meta-oauth-callback.html',
      state: 'random-state',
    }));

    expect(url.hostname).toBe('www.facebook.com');
    expect(url.pathname).toBe('/v26.0/dialog/oauth');
    expect(url.searchParams.get('client_id')).toBe('123456');
    expect(url.searchParams.get('config_id')).toBe('987654321');
    expect(url.searchParams.get('redirect_uri')).toBe('https://www.vindistream.com/meta-oauth-callback.html');
    expect(url.searchParams.get('response_type')).toBe('code');
    expect(url.searchParams.get('override_default_response_type')).toBe('true');
    expect(url.searchParams.has('scope')).toBe(false);
    expect(url.searchParams.get('state')).toBe('random-state');
  });

  it('rejects missing configuration and unsupported versions', () => {
    expect(() => buildMetaBusinessLoginUrl({
      appId: '123456',
      configurationId: '',
      graphVersion: 'v26.0',
      redirectUri: 'https://www.vindistream.com/meta-oauth-callback.html',
      state: 'random-state',
    })).toThrow('configuration ID');

    expect(() => buildMetaBusinessLoginUrl({
      appId: '123456',
      configurationId: '987654321',
      graphVersion: '26.0',
      redirectUri: 'https://www.vindistream.com/meta-oauth-callback.html',
      state: 'random-state',
    })).toThrow('META_GRAPH_API_VERSION');

    expect(() => buildMetaBusinessLoginUrl({
      appId: '123456',
      configurationId: 'business-login-config',
      graphVersion: 'v26.0',
      redirectUri: 'https://www.vindistream.com/meta-oauth-callback.html',
      state: 'random-state',
    })).toThrow('numeric');
  });

  it('returns safe diagnostics without exposing credentials', () => {
    const diagnostics = diagnoseMetaBusinessLogin({
      appId: '123456',
      appSecret: 'do-not-return-this',
      configurationId: '987654321',
      graphVersion: 'v26.0',
      redirectUri: 'https://www.vindistream.com/meta-oauth-callback.html',
    });

    expect(diagnostics.redirect_uri).toBe('https://www.vindistream.com/meta-oauth-callback.html');
    expect(diagnostics.redirect_hostname).toBe('www.vindistream.com');
    expect(diagnostics.authorization_hostname).toBe('www.facebook.com');
    expect(diagnostics.scope_requested).toBe(false);
    expect(diagnostics).not.toHaveProperty('app_secret');
    expect(diagnostics).not.toHaveProperty('appSecret');
  });
});
