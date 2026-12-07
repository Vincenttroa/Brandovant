export type Connected = { accessToken: string };
export type NeedsConnect = { status: 'missing' | 'expired'; connectUrl?: string };

export type IntegrationName = 'openai';

export type IntegrationByName = {
  openai: Connected;
};

export const integrations = {
  async get(name: IntegrationName): Promise<Connected> {
    if (name === 'openai' && process.env.OPENAI_API_KEY) {
      return { accessToken: process.env.OPENAI_API_KEY };
    }
    throw new Error(`Integration "${name}" is not configured.`);
  },
};
