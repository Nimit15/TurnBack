import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { describe, expect, it } from 'vitest';
import { TurnBackStack } from '../../lib/turnback-stack.js';

describe('TurnBackStack CDK assertions', () => {
  const app = new App();
  const stack = new TurnBackStack(app, 'TurnBackTestStack', {
    env: { region: 'ap-south-1' },
    corsOrigin: 'http://localhost:3000',
  });
  const template = Template.fromStack(stack);

  it('provisions TurnBackTable with PAY_PER_REQUEST, PK/SK, and ttl attribute', () => {
    template.hasResourceProperties('AWS::DynamoDB::Table', {
      BillingMode: 'PAY_PER_REQUEST',
      KeySchema: [
        { AttributeName: 'PK', KeyType: 'HASH' },
        { AttributeName: 'SK', KeyType: 'RANGE' },
      ],
      TimeToLiveSpecification: {
        AttributeName: 'ttl',
        Enabled: true,
      },
    });
  });

  it('never sets ReservedConcurrentExecutions or ProvisionedConcurrencyConfig on any Lambda', () => {
    const lambdas = template.findResources('AWS::Lambda::Function');
    expect(Object.keys(lambdas)).toHaveLength(3);

    for (const resource of Object.values(lambdas)) {
      const props = (resource as { Properties: Record<string, unknown> }).Properties;
      expect(props['ReservedConcurrentExecutions']).toBeUndefined();
      expect(props['Runtime']).toBe('nodejs22.x');
      expect(props['Architectures']).toEqual(['arm64']);
    }

    template.resourceCountIs('AWS::Lambda::Alias', 0);
  });

  it('configures EventBridge schedule on rate(30 minutes) for IngestorFunction', () => {
    template.hasResourceProperties('AWS::Events::Rule', {
      ScheduleExpression: 'rate(30 minutes)',
      State: 'ENABLED',
    });
  });

  it('scopes AdvisorFunction Bedrock IAM policy to apac.amazon.nova-lite-v1:0', () => {
    template.hasResourceProperties('AWS::IAM::Policy', {
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Effect: 'Allow',
            Action: Match.arrayWith(['bedrock:InvokeModel']),
            Resource: [
              'arn:aws:bedrock:ap-south-1:*:inference-profile/apac.amazon.nova-lite-v1:0',
              'arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0',
            ],
          }),
        ]),
      },
    });
  });

  it('provisions HTTP API Gateway v2 routes and required stack outputs', () => {
    template.hasResourceProperties('AWS::ApiGatewayV2::Api', {
      ProtocolType: 'HTTP',
    });

    const expectedRoutes = [
      'GET /health',
      'GET /corridors',
      'GET /corridors/{id}/evaluate',
      'GET /corridors/{id}/reports',
      'POST /corridors/{id}/reports',
      'POST /corridors/{id}/advise',
    ];
    for (const routeKey of expectedRoutes) {
      template.hasResourceProperties('AWS::ApiGatewayV2::Route', { RouteKey: routeKey });
    }

    template.hasOutput('ApiBaseUrl', {});
    template.hasOutput('TableName', {});
    template.hasOutput('IngestorFunctionName', {});
    template.hasOutput('Region', {});
  });
});
