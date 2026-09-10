#!/usr/bin/env node
require('../dist/cli.js').main().catch(error => {
 console.error(error instanceof Error && error.message.startsWith('Invalid manual field:') ? error.message : 'Command failed. Check arguments, local data and build; no input text or URLs logged.');
 process.exitCode=1;
});
