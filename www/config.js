// Telegrf settings. These are the only two lines you need to fill in.
window.CHER_CONFIG = {
  // Your website address once it's online, for example 'https://cher-share.pages.dev'.
  // The Android app puts this address in its QR code so iPhones and PCs can scan it.
  SITE_URL: 'https://telegrf.com',

  // Your relay address from Cloudflare, for example 'https://cher-relay.yourname.workers.dev'.
  // With it, transfers work between any two networks, including mobile data.
  RELAY_URL: 'https://telegrf-relay.raybrian.workers.dev',

  // Telegrf's own phone book, where devices register their code and find each other.
  PEER_SERVER: { host: 'peer.telegrf.com', port: 443, path: '/', secure: true, key: 'telegrf' }
};
