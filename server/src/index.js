
import { createApp } from './app.js';
import { env } from './config/env.js';
import { provisionOrganization } from './modules/provisioning/provisioning.service.js';

const app = createApp({
  provisionOrganization,
});

app.listen(env.port, () => {
  console.log(
    `FixLoop AI server listening on http://localhost:${env.port} (${env.nodeEnv})`
  );
});
