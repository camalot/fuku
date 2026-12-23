import packageJson from '../../package.json' with { type: 'json' }

export const SITE = {
  name: 'fuku.io',
  hostname: 'fuku',
  version: packageJson.version,
  defaultUser: 'guest',
  home: '/home/guest',
} as const
