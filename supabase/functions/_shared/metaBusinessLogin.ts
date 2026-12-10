export type MetaBusinessLoginRequest = {
  appId: string;
  configurationId: string;
  graphVersion: string;
  redirectUri: string;
  state: string;
};

export type MetaBusinessLoginDiagnostics = {
  implementation: 'facebook_login_for_business';
  authorization_hostname: 'www.facebook.com';
  redirect_hostname: string;
  redirect_uri: string;
  graph_version: string;
  app_id_configured: boolean;
  app_secret_configured: boolean;
  configuration_id_configured: boolean;
  scope_requested: false;
  config_id_present: true;
};

export const diagnoseMetaBusinessLogin = ({
  appId,
  appSecret,
  configurationId,
  graphVersion,
  redirectUri,
}: {
  appId: string;
  appSecret: string;
  configurationId: string;
  graphVersion: string;
  redirectUri: string;
}): MetaBusinessLoginDiagnostics => ({
  implementation: 'facebook_login_for_business',
  authorization_hostname: 'www.facebook.com',
  redirect_hostname: new URL(redirectUri).hostname,
  redirect_uri: redirectUri,
  graph_version: graphVersion,
  app_id_configured: Boolean(appId),
  app_secret_configured: Boolean(appSecret),
  configuration_id_configured: Boolean(configurationId),
  scope_requested: false,
  config_id_present: true,
});

export const buildMetaBusinessLoginUrl = ({
  appId,
  configurationId,
  graphVersion,
  redirectUri,
  state,
}: MetaBusinessLoginRequest) => {
  if (!appId || !configurationId || !state) {
    throw new Error('Facebook Login for Business requires an App ID, configuration ID, and state.');
  }
  if (!/^\d+$/.test(configurationId)) {
    throw new Error('META_FACEBOOK_PAGE_CONFIG_ID and META_MARKETING_SOCIAL_CONFIG_ID must be numeric Meta configuration IDs.');
  }
  if (!/^v\d+\.\d+$/.test(graphVersion)) {
    throw new Error('Set META_GRAPH_API_VERSION to a supported Graph API version.');
  }

  const authorizationUrl = new URL(`https://www.facebook.com/${graphVersion}/dialog/oauth`);
  authorizationUrl.search = new URLSearchParams({
    client_id: appId,
    config_id: configurationId,
    redirect_uri: redirectUri,
    response_type: 'code',
    override_default_response_type: 'true',
    state,
  }).toString();
  return authorizationUrl.toString();
};
