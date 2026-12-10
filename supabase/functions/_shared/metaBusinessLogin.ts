export type MetaBusinessLoginRequest = {
  appId: string;
  configurationId: string;
  graphVersion: string;
  redirectUri: string;
  state: string;
};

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
