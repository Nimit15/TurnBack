import { App } from 'aws-cdk-lib';
import { TurnBackStack } from '../lib/turnback-stack.js';

const app = new App();

const corsOriginContext = app.node.tryGetContext('corsOrigin') as string | undefined;
const corsOrigin = corsOriginContext ?? process.env['CORS_ORIGIN'] ?? 'http://localhost:3000';
const account = process.env['CDK_DEFAULT_ACCOUNT'];

new TurnBackStack(app, 'TurnBackStack', {
  env: {
    region: 'ap-south-1',
    ...(account ? { account } : {}),
  },
  corsOrigin,
  description: 'TurnBack Himalayan Black-Ice Safety Engine serverless stack (ap-south-1)',
});
