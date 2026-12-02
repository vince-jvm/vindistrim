import Fastify from 'fastify';
import registerSocialRoutes from './socialRoutes';
import sensible from '@fastify/sensible';
import helmet from 'fastify-helmet';

const fastify = Fastify({ logger: true });

async function build() {
  await fastify.register(sensible);
  await fastify.register(helmet as any);

  // Register our social routes
  await registerSocialRoutes(fastify);

  return fastify;
}

if (require.main === module) {
  build().then((app) => {
    const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 4001;
    app.listen({ port, host: '0.0.0.0' }).then(() => app.log.info(`Fastify server listening on ${port}`));
  }).catch((err) => {
    console.error('Failed to start Fastify server', err);
    process.exit(1);
  });
}

export default build;
