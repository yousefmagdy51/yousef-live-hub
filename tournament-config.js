// Tournament registration configuration.
//
// The Discord webhook URL is NOT stored in the public repository:
//   - GitHub Pages deploys inject it from the DISCORD_TOURNAMENT_WEBHOOK
//     repository secret (see .github/workflows/deploy-pages.yml).
//   - Native builds inject it from the DISCORD_TOURNAMENT_WEBHOOK env var or a
//     local .tournament-webhook file (see scripts/build-native.mjs).
// Leave webhookUrl empty to keep tournament registration temporarily closed.
//
// The webhook URL ends up in the browser bundle, so treat it as public: anyone
// who extracts it could post to that Discord channel. Regenerate it from
// Discord if it is ever abused.

export const tournamentConfig = Object.freeze({
  discordInviteUrl: 'https://discord.gg/KwyqKfuC6M',
  discordServerName: 'JOE',
  discordChannelName: 'بطولات',
  webhookUrl: '',
});
