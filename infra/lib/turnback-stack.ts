import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { CfnOutput, Duration, RemovalPolicy, Stack, type StackProps } from 'aws-cdk-lib';
import * as apigwv2 from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction, type BundlingOptions } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type { Construct } from 'constructs';

export interface TurnBackStackProps extends StackProps {
  corsOrigin?: string;
}

const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '..', '..');

const SHARED_BUNDLING: BundlingOptions = {
  minify: true,
  sourceMap: true,
  forceDockerBundling: false,
  target: 'node22',
  mainFields: ['module', 'main'],
  externalModules: [],
};

export class TurnBackStack extends Stack {
  public readonly table: dynamodb.Table;
  public readonly ingestorFunction: NodejsFunction;
  public readonly apiFunction: NodejsFunction;
  public readonly advisorFunction: NodejsFunction;
  public readonly httpApi: apigwv2.HttpApi;

  constructor(scope: Construct, id: string, props: TurnBackStackProps = {}) {
    super(scope, id, props);

    const corsOrigin = props.corsOrigin ?? 'http://localhost:3000';
    const corsOrigins = corsOrigin
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean);

    this.table = new dynamodb.Table(this, 'TurnBackTable', {
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      timeToLiveAttribute: 'ttl',
      removalPolicy: RemovalPolicy.DESTROY,
    });

    const createLogGroup = (groupId: string): logs.LogGroup =>
      new logs.LogGroup(this, groupId, {
        retention: logs.RetentionDays.ONE_WEEK,
        removalPolicy: RemovalPolicy.DESTROY,
      });

    this.ingestorFunction = new NodejsFunction(this, 'IngestorFunction', {
      entry: path.join(REPO_ROOT, 'apps/api/src/lambda/ingestorLambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(30),
      logGroup: createLogGroup('IngestorLogGroup'),
      bundling: SHARED_BUNDLING,
      environment: {
        TURNBACK_TABLE_NAME: this.table.tableName,
        NODE_OPTIONS: '--enable-source-maps',
      },
    });
    this.table.grantWriteData(this.ingestorFunction);

    const scheduleRule = new events.Rule(this, 'IngestorScheduleRule', {
      description: 'Refresh Himalayan corridor Open-Meteo snapshots every 30 minutes',
      schedule: events.Schedule.rate(Duration.minutes(30)),
    });
    scheduleRule.addTarget(new targets.LambdaFunction(this.ingestorFunction));

    this.apiFunction = new NodejsFunction(this, 'ApiFunction', {
      entry: path.join(REPO_ROOT, 'apps/api/src/lambda/apiLambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(15),
      logGroup: createLogGroup('ApiLogGroup'),
      bundling: SHARED_BUNDLING,
      environment: {
        TURNBACK_TABLE_NAME: this.table.tableName,
        CORS_ORIGIN: corsOrigin,
        NODE_OPTIONS: '--enable-source-maps',
      },
    });
    this.table.grantReadWriteData(this.apiFunction);

    this.advisorFunction = new NodejsFunction(this, 'AdvisorFunction', {
      entry: path.join(REPO_ROOT, 'apps/api/src/lambda/advisorLambda.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 512,
      timeout: Duration.seconds(20),
      logGroup: createLogGroup('AdvisorLogGroup'),
      bundling: SHARED_BUNDLING,
      environment: {
        TURNBACK_TABLE_NAME: this.table.tableName,
        CORS_ORIGIN: corsOrigin,
        BEDROCK_MODEL_ID: 'apac.amazon.nova-lite-v1:0',
        NODE_OPTIONS: '--enable-source-maps',
      },
    });
    this.table.grantReadData(this.advisorFunction);
    this.advisorFunction.addToRolePolicy(
      new iam.PolicyStatement({
        sid: 'InvokeApacNovaLiteInferenceProfile',
        actions: ['bedrock:InvokeModel', 'bedrock:InvokeModelWithResponseStream'],
        resources: [
          'arn:aws:bedrock:ap-south-1:*:inference-profile/apac.amazon.nova-lite-v1:0',
          'arn:aws:bedrock:*::foundation-model/amazon.nova-lite-v1:0',
        ],
      }),
    );

    this.httpApi = new apigwv2.HttpApi(this, 'TurnBackHttpApi', {
      apiName: 'turnback-http-api',
      corsPreflight: {
        allowOrigins: corsOrigins.length > 0 ? corsOrigins : ['http://localhost:3000'],
        allowMethods: [
          apigwv2.CorsHttpMethod.GET,
          apigwv2.CorsHttpMethod.POST,
          apigwv2.CorsHttpMethod.OPTIONS,
        ],
        allowHeaders: ['Content-Type', 'Idempotency-Key'],
      },
    });

    const apiIntegration = new HttpLambdaIntegration('ApiLambdaIntegration', this.apiFunction);
    const advisorIntegration = new HttpLambdaIntegration(
      'AdvisorLambdaIntegration',
      this.advisorFunction,
    );

    this.httpApi.addRoutes({
      path: '/health',
      methods: [apigwv2.HttpMethod.GET],
      integration: apiIntegration,
    });
    this.httpApi.addRoutes({
      path: '/corridors',
      methods: [apigwv2.HttpMethod.GET],
      integration: apiIntegration,
    });
    this.httpApi.addRoutes({
      path: '/corridors/{id}/evaluate',
      methods: [apigwv2.HttpMethod.GET],
      integration: apiIntegration,
    });
    this.httpApi.addRoutes({
      path: '/corridors/{id}/reports',
      methods: [apigwv2.HttpMethod.GET, apigwv2.HttpMethod.POST],
      integration: apiIntegration,
    });
    this.httpApi.addRoutes({
      path: '/corridors/{id}/advise',
      methods: [apigwv2.HttpMethod.POST],
      integration: advisorIntegration,
    });

    new CfnOutput(this, 'ApiBaseUrl', {
      value: this.httpApi.apiEndpoint,
      description: 'Base URL for TurnBack HTTP API Gateway v2',
    });
    new CfnOutput(this, 'TableName', {
      value: this.table.tableName,
      description: 'Single-table DynamoDB table name',
    });
    new CfnOutput(this, 'IngestorFunctionName', {
      value: this.ingestorFunction.functionName,
      description: 'Scheduled Open-Meteo ingestor Lambda function name',
    });
    new CfnOutput(this, 'Region', {
      value: this.region,
      description: 'Deployed AWS region',
    });
  }
}
