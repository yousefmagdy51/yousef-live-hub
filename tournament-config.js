// Tournament registration configuration.
//
// Registration is sent to the Cloudflare Worker (worker/index.js,
// POST /tournament), which verifies the signed-in user's Firebase ID token,
// rate-limits requests and forwards the registration embed to Discord. The
// Discord webhook URL is a Worker secret (DISCORD_TOURNAMENT_WEBHOOK) and is
// never included in the browser bundle or this public repository.
//
// Leave registrationEndpoint empty to keep tournament registration closed.

export const tournamentConfig = Object.freeze({
  discordInviteUrl: 'https://discord.gg/KwyqKfuC6M',
  discordServerName: 'JOE',
  discordChannelName: 'بطولات',
  registrationEndpoint: 'https://ylh-ai.yousefmagdy51.workers.dev/tournament',
});
