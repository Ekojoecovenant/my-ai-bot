module.exports = {
  apps: [
    {
      name: 'elly-bot',
      script: 'src/bot.ts', // Point directly to your TypeScript file
      interpreter: 'node', // Use normal Node.js
      interpreter_args: '--import tsx', // Pre-load tsx to compile TS on the fly
      watch: false,
      ignore_watch: ['node_modules', 'auth_info_elly'],
      env: {
        NODE_ENV: 'production',
        PATH: process.env.PATH,
      },
      max_memory_restart: '600M',
      restart_delay: 4000,
      exp_backoff_restart_delay: 100,
    },
  ],
};
